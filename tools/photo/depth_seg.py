import sys, numpy as np, torch, cv2
from PIL import Image
from transformers import pipeline, SamModel, SamProcessor
import torchvision
from torchvision.models.detection import fasterrcnn_resnet50_fpn, FasterRCNN_ResNet50_FPN_Weights
d = sys.argv[1]
dev = "cuda"
depth_pipe = pipeline("depth-estimation", model="depth-anything/Depth-Anything-V2-Small-hf", device=0)
det = fasterrcnn_resnet50_fpn(weights=FasterRCNN_ResNet50_FPN_Weights.COCO_V1).eval().to(dev)
sam = SamModel.from_pretrained("facebook/sam-vit-base").to(dev).eval(); proc = SamProcessor.from_pretrained("facebook/sam-vit-base")
for name in ("p2_clean", "p1_clean", "p3_clean"):
    im = Image.open(f"{d}/{name}.png").convert("RGB"); W,H = im.size
    if name == "p2_clean":
        r = depth_pipe(im.resize((W, H)))
        pd = r["predicted_depth"]
        pd = torch.nn.functional.interpolate(pd[None] if pd.dim()==3 else pd[None,None], size=(H,W), mode="bicubic", align_corners=False)[0,0].cpu().numpy()
        np.save(f"{d}/{name}_disp.npy", pd.astype(np.float32))
        v = (pd - pd.min())/(pd.max()-pd.min()); cv2.imwrite(f"{d}/{name}_disp.png", (v*255).astype(np.uint8))
    x = torchvision.transforms.functional.to_tensor(im).to(dev)
    with torch.no_grad(): o = det([x])[0]
    boxes = {}
    for b,l,s in zip(o["boxes"].cpu().numpy(), o["labels"].cpu().numpy(), o["scores"].cpu().numpy()):
        if s < 0.6: continue
        cls = {1:"person", 5:"airplane"}.get(int(l))
        if cls and cls not in boxes: boxes[cls] = b.tolist()
        print(name, int(l), round(float(s),3), [int(v) for v in b])
    for cls, b in boxes.items():
        inp = proc(im, input_boxes=[[b]], return_tensors="pt").to(dev)
        with torch.no_grad(): out = sam(**inp, multimask_output=True)
        masks = proc.image_processor.post_process_masks(out.pred_masks.cpu(), inp["original_sizes"].cpu(), inp["reshaped_input_sizes"].cpu())[0][0]
        sc = out.iou_scores.cpu().numpy()[0,0]; k = int(sc.argmax())
        m = masks[k].numpy().astype(np.uint8)*255
        print(name, cls, "iou scores", sc.round(3), "chosen", k, "area", (m>0).mean().round(4))
        cv2.imwrite(f"{d}/{name}_{cls}_mask.png", m)
