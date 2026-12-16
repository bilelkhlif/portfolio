# Photo → 2.5-D layers (offline)

How `public/media/photo/aircraft-*` were produced from the personal photograph (phone UI removed first):

1. `depth_seg.py <dir>` — Depth Anything V2 (Small) relative disparity; Faster R-CNN (COCO) boxes for
   *person* and *airplane*, used as prompts for SAM ViT-B. The person mask was then re-run with a few
   manual positive/negative point prompts because the first mask leaked into the fuel tank above the head.
2. `export_layers.py <dir> <out>` — soft masks, push–pull background fill behind the subjects, per-layer
   depth (background / aircraft / person, the person's relief smoothed and compressed), WebP/PNG export.
   A separate heavily smoothed background depth (`aircraft-depth-smooth.png`) is used as a backplate behind
   depth discontinuities.

In the browser each layer is re-projected along its camera rays with
`Z = 1 / (d (1/Zn − 1/Zf) + 1/Zf)`, `Zn = 2.2 m`, `Zf = 45 m`, assuming a 58° vertical field of view.
