/**
 * The owner's glowing Echo (references/master game environment/glowing echo.svg) is an orb painted
 * on a background. This cuts the orb out with a soft edge, so it can glow in the realms:
 * apps/screen/public/realms/elements/echo.png (gitignored; never committed).
 *   node tools/art/echo_orb.mjs [cx cy r]   (in the SVG's 644×480 units)
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const svg = readFileSync(path.resolve('references/master game environment/glowing echo.svg'));
const [cx, cy, r] = (process.argv.slice(2).length ? process.argv.slice(2) : ['322', '238', '178']).map(Number);
const SIZE = 512;
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
const dataUrl = 'data:image/svg+xml;base64,' + svg.toString('base64');
const png = await p.evaluate(
  async ({ dataUrl, cx, cy, r, SIZE }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const scale = 4;
    const big = document.createElement('canvas');
    big.width = 644 * scale;
    big.height = 480 * scale;
    big.getContext('2d').drawImage(img, 0, 0, big.width, big.height);
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d');
    const half = r * 1.25; // a little room for the wisps around the orb
    g.drawImage(big, (cx - half) * scale, (cy - half) * scale, half * 2 * scale, half * 2 * scale, 0, 0, SIZE, SIZE);
    const d = g.getImageData(0, 0, SIZE, SIZE);
    const R = (SIZE / 2) * (r / half);
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const i = (y * SIZE + x) * 4;
        const dist = Math.hypot(x - SIZE / 2, y - SIZE / 2) / R;
        const lum = (0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2]) / 255;
        // inside the orb: solid; past its rim: only the bright wisps remain, fading out
        const edge = Math.min(1, Math.max(0, (1.06 - dist) / 0.12));
        const wisp = Math.min(1, Math.max(0, (lum - 0.55) / 0.3)) * Math.min(1, Math.max(0, (1.25 - dist) / 0.2));
        d.data[i + 3] = Math.round(255 * Math.max(edge, wisp));
      }
    g.putImageData(d, 0, 0);
    return c.toDataURL('image/png');
  },
  { dataUrl, cx, cy, r, SIZE },
);
const out = path.resolve('apps/screen/public/realms/elements/echo.png');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(png.split(',')[1], 'base64'));
// a preview on dark and light backgrounds
const prev = path.resolve('design-validation/svg/echo-preview.html');
writeFileSync(prev, `<body style="margin:0;display:flex"><div style="background:#0b1630;padding:20px"><img src="file://${out}" width=360></div><div style="background:#5d8a4c;padding:20px"><img src="file://${out}" width=360></div><div style="background:#0b1630;padding:20px"><img src="file://${out}" width=120 style="mix-blend-mode:screen"></div></body>`);
await p.setViewportSize({ width: 1000, height: 420 });
await p.goto('file://' + prev);
await p.waitForTimeout(500);
await p.screenshot({ path: prev.replace('.html', '.png') });
await b.close();
console.log('wrote', out);
