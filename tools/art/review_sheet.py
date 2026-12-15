"""
Side-by-side review sheets for a zone (see e2e/realm-review.mjs).
  review_sheet.py <painting.jpg> <shots-dir>
Writes compare.png (reference | painter-raw | painter-fx), places.png (every at-* shot),
and prints how far the painter's view strays from the painting (mean absolute difference).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ref_path, d = sys.argv[1], Path(sys.argv[2])
ref = Image.open(ref_path).convert("RGB")
W, H = 836, 470


def tile(img, label):
    im = img.convert("RGB").resize((W, H), Image.LANCZOS)
    g = ImageDraw.Draw(im)
    g.rectangle([0, 0, 8 + 7 * len(label), 18], fill=(0, 0, 0))
    g.text((4, 3), label, fill=(255, 255, 0))
    return im


raw = Image.open(d / "painter-raw.png").convert("RGB").resize(ref.size, Image.LANCZOS)
diff = np.abs(np.asarray(raw, np.float32) - np.asarray(ref, np.float32))
print(f"painter view vs painting: mean abs diff {diff.mean():.2f}/255, 99th pct {np.percentile(diff.max(2), 99):.0f}")
heat = Image.fromarray(np.clip(diff.max(2) * 3, 0, 255).astype(np.uint8))

cols = [("reference", ref), ("painter view, raw", raw), ("painter view, live", Image.open(d / "painter-fx.png")), ("difference x3", heat)]
sheet = Image.new("RGB", (W * 2, H * 2))
for i, (name, im) in enumerate(cols):
    sheet.paste(tile(im, name), ((i % 2) * W, (i // 2) * H))
sheet.save(d / "compare.png")

shots = sorted(d.glob("at-*.png"))
if shots:
    rows = (len(shots) + 1) // 2
    s2 = Image.new("RGB", (W * 2, H * rows))
    for i, p in enumerate(shots):
        s2.paste(tile(Image.open(p), p.stem), ((i % 2) * W, (i // 2) * H))
    s2.save(d / "places.png")
print(f"sheets in {d}")
