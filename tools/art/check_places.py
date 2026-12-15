"""Check every place in every painted zone: is a Drifter standing there hidden by nearer paint?

A place needs open space above it: across the Drifter's height on screen, the painting must not be
nearer than her feet. Prints the hidden share of her body per place and flags > 25 %.
Usage: python -I tools/art/check_places.py   (reads apps/screen/src/zones/*.ts and the built depth)
"""
import glob, math, os, re, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bad = 0
for path in sorted(glob.glob(f"{ROOT}/apps/screen/src/zones/*.ts")):
    src = open(path).read()
    m = re.search(r"id: '([\w-]+)'", src)
    if not m:
        continue
    zone = m.group(1)
    o = re.search(r"optics: \{ fovY: ([\d.]+), d0: ([-\d.]+), scale: ([\d.]+)", src)
    fov, d0, scale = map(float, o.groups())
    height = float(re.search(r"drifterHeight: ([\d.]+)", src).group(1))
    places = re.findall(r"'?([fk]\.\w+|heart)'?: \[(\d+), (\d+)\]", src.split("exits:")[0].split("places:")[1])
    d = np.fromfile(f"{ROOT}/apps/screen/public/realms/{zone}/depth.bin", dtype="<u2").reshape(941, 1672) / 65535.0
    f = (941 / 2) / math.tan(math.radians(fov) / 2)
    for pid, x, y in places:
        x, y = int(x), int(y)
        feet = d[min(y, 940), min(x, 1671)]
        z = 1 / (scale * (feet - d0))
        hpx = max(8, int(height * f / z))
        wpx = max(3, hpx // 6)
        rows = range(max(0, y - hpx), max(1, y - 2))
        cols = [c for c in (x - wpx, x, x + wpx) if 0 <= c < 1672]
        nearer = [d[r, c] > feet + 0.012 for r in rows for c in cols]
        share = sum(nearer) / max(1, len(nearer))
        flag = "  <-- hidden" if share > 0.25 else ""
        bad += share > 0.25
        print(f"{zone:14s} {pid:12s} {z:5.1f} m  {hpx:3d}px tall  hidden {share:4.0%}{flag}")
sys.exit(1 if bad else 0)
