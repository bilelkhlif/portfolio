import sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
d, OUT = sys.argv[1], sys.argv[2]
im = cv2.imread(f"{d}/p2_clean.png"); H, W = im.shape[:2]
disp = np.load(f"{d}/p2_clean_disp.npy")
pm = cv2.imread(f"{d}/p2_clean_person_mask.png", 0) > 127
am = cv2.imread(f"{d}/p2_clean_airplane_mask.png", 0) > 127
# clean airplane mask: drop tiny components and pixels claimed by person
lab, n = ndi.label(am); sizes = ndi.sum(am, lab, range(1, n+1))
keep = [i+1 for i,s in enumerate(sizes) if s > 0.02*sizes.max()]
am = np.isin(lab, keep) & ~pm
am = ndi.binary_fill_holes(am); pm = ndi.binary_fill_holes(pm)
def soft(m, er=1, sig=1.2):
    m = cv2.dilate(m.astype(np.uint8)*255, np.ones((3,3),np.uint8), iterations=2)
    return cv2.GaussianBlur(m, (0,0), sig)
pa, aa = soft(pm), soft(am)
# normalized disparity (1 = near)
lo, hi = np.percentile(disp, 0.5), np.percentile(disp, 99.8)
dn = np.clip((disp - lo) / (hi - lo), 0, 1).astype(np.float32)
# background: inpaint colour + depth under fg
fg = cv2.dilate(((pm|am)).astype(np.uint8)*255, np.ones((15,15),np.uint8))
bg = cv2.inpaint(im, fg, 15, cv2.INPAINT_TELEA)
d8 = (dn*255).astype(np.uint8)
bgd = cv2.inpaint(d8, fg, 25, cv2.INPAINT_TELEA)
bgd = cv2.GaussianBlur(bgd, (0,0), 2)
def extend(m, vals):
    idx = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return vals[idx[0], idx[1]]
# airplane depth: inside values, extended outward
ad = extend(am, dn)
ad = cv2.GaussianBlur(ad, (0,0), 2)
# person depth: smoothed, compressed relief around median, extended
w = cv2.GaussianBlur(pm.astype(np.float32), (0,0), 6) + 1e-4
ps = cv2.GaussianBlur(dn*pm, (0,0), 6) / w
med = np.median(dn[pm]); ps = med + 0.55*(ps - med)
pd = extend(pm, ps); pd = cv2.GaussianBlur(pd, (0,0), 2)
print("median depth person", round(float(med),3), "plane", round(float(np.median(dn[am])),3), "bg sky p5", round(float(np.percentile(dn,5)),3))
dep = np.dstack([bgd.astype(np.float32)/255, ad, pd])  # RGB order
dep8 = (np.clip(dep,0,1)*255).round().astype(np.uint8)
dep_small = cv2.resize(dep8, (W//2, H//2), interpolation=cv2.INTER_AREA)
Image.fromarray(dep_small).save(f"{OUT}/aircraft-depth.png", optimize=True)
mask = np.dstack([pa, aa, np.zeros_like(pa)])
Image.fromarray(mask).save(f"{OUT}/aircraft-mask.png", optimize=True)
rgb = cv2.cvtColor(im, cv2.COLOR_BGR2RGB); Image.fromarray(rgb).save(f"{OUT}/aircraft-color.webp", quality=88, method=6)
Image.fromarray(cv2.cvtColor(bg, cv2.COLOR_BGR2RGB)).save(f"{OUT}/aircraft-bg.webp", quality=82, method=6)
Image.fromarray(rgb).resize((W//2, H//2), Image.LANCZOS).save(f"{OUT}/aircraft-color-sm.webp", quality=82, method=6)
cv2.imwrite(f"{d}/bg_check.jpg", cv2.resize(np.hstack([bg, cv2.cvtColor(dep8, cv2.COLOR_RGB2BGR)]), (W*2//3, H//3)))
# Sup'Com portrait
p3 = Image.open(f"{d}/p3_clean.png").convert("RGB")
p3.save(f"{OUT}/supcom-portrait.webp", quality=86, method=6)
p3.resize((600, round(600*p3.height/p3.width)), Image.LANCZOS).save(f"{OUT}/supcom-portrait-600.webp", quality=84, method=6)
import os
for f in sorted(os.listdir(OUT)): print(f, round(os.path.getsize(f"{OUT}/{f}")/1024,1), "KB")
