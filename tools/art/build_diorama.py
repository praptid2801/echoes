"""
Painting -> diorama for the shared screen (the "3D photo" method).

The painting becomes one dense mesh displaced by depth, seen from the painter's camera.
It tears only where the depth jumps (a fern in front of a path, a trunk in front of the
far forest). Behind each tear, a back layer shows the farther surface continued: colour
and depth are filled in a narrow band, so a camera moving a little off the painter's
viewpoint sees art there, not holes or stretched rubber.

Writes to <out_dir>:
  main.png     the painting; alpha 0 on the thin tear lines along depth edges
  depth.png    disparity of the painting, 16-bit (1 = near); depth.bin is the same as raw uint16
  back.png     the painting with near-side bands filled from what lies behind them
  back_d.png   depth for the back layer, continued from the far side under the bands (+ back_d.bin)
  meta.json

Run with the local depth venv (it has numpy, Pillow, OpenCV, SciPy):
  ~/Developer/echoes-tools/depth/.venv/bin/python -I tools/art/build_diorama.py \
      <painting.png> <depth.npy> <out_dir> [jump=0.06] [band=28]

Outputs are derived from the owner's private art and go under apps/screen/public/realms/,
which is gitignored. Never commit them without approval.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage


def extend(values: np.ndarray, known: np.ndarray) -> np.ndarray:
    """Unknown pixels take the nearest known value (depth must not blur across edges)."""
    if known.all():
        return values
    _, (iy, ix) = ndimage.distance_transform_edt(~known, return_indices=True)
    return values[iy, ix]


def fill_colour(rgb: np.ndarray, hole: np.ndarray) -> np.ndarray:
    """Fill a hole from its surroundings: inpaint, then soften only inside the hole."""
    if not hole.any():
        return rgb
    mask = hole.astype(np.uint8) * 255
    filled = cv2.inpaint(rgb, mask, 7, cv2.INPAINT_TELEA)
    soft = cv2.GaussianBlur(filled, (0, 0), 3.0)
    out = rgb.copy()
    out[hole] = soft[hole]
    return out


def main():
    painting, depth_path, out_dir = sys.argv[1], sys.argv[2], Path(sys.argv[3])
    jump = float(sys.argv[4]) if len(sys.argv) > 4 else 0.06
    band = int(sys.argv[5]) if len(sys.argv) > 5 else 28
    out_dir.mkdir(parents=True, exist_ok=True)

    rgb = np.array(Image.open(painting).convert("RGB"))
    d = np.load(depth_path).astype(np.float32)
    d = cv2.bilateralFilter(d, 7, 0.04, 5)  # keep edges, calm flat areas

    # Tear lines: where disparity changes by more than `jump` within 2 px.
    k5 = np.ones((5, 5), np.uint8)
    spread = cv2.dilate(d, k5) - cv2.erode(d, k5)
    tear = spread > jump
    tear = cv2.dilate(tear.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)

    # Near side of every edge, up to `band` px in: pixels clearly nearer than the
    # farthest surface around them. That is what the back layer must replace.
    kb = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * band + 1, 2 * band + 1))
    local_far = cv2.erode(d, kb)
    near_band = (d - local_far) > jump
    near_band &= cv2.dilate(tear.astype(np.uint8), kb).astype(bool)

    back_rgb = fill_colour(rgb, near_band)
    back_d = extend(d, ~near_band)

    alpha = np.where(tear, 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([rgb, alpha])).save(out_dir / "main.png", optimize=True)
    Image.fromarray((d.clip(0, 1) * 65535).astype(np.uint16)).save(out_dir / "depth.png")
    Image.fromarray(back_rgb).save(out_dir / "back.png", optimize=True)
    Image.fromarray((back_d.clip(0, 1) * 65535).astype(np.uint16)).save(out_dir / "back_d.png")
    # raw little-endian uint16 copies: the screen builds meshes from these without 8-bit banding
    (d.clip(0, 1) * 65535).astype("<u2").tofile(out_dir / "depth.bin")
    (back_d.clip(0, 1) * 65535).astype("<u2").tofile(out_dir / "back_d.bin")
    Image.fromarray(rgb).save(out_dir / "painting.jpg", quality=92)
    meta = {
        "width": int(rgb.shape[1]),
        "height": int(rgb.shape[0]),
        "jump": jump,
        "band": band,
        "tearShare": float(tear.mean()),
        "bandShare": float(near_band.mean()),
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, indent=2))
    # debug sheet: tears red, bands blue
    dbg = rgb.copy()
    dbg[near_band] = (dbg[near_band] * 0.4 + np.array([40, 80, 255]) * 0.6).astype(np.uint8)
    dbg[tear] = (255, 40, 40)
    Image.fromarray(dbg).save(out_dir / "_debug_edges.jpg", quality=85)
    print(json.dumps(meta))


if __name__ == "__main__":
    main()
