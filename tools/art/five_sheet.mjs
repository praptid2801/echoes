/** The five Drifters and the glowing Echo, side by side (private output in design-validation/). */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
const refs = path.resolve('references'), out = path.resolve('design-validation/svg');
const files = [
  ['game characters', 'image 83 [Vectorized].svg'],
  ['game characters', 'image 84 [Vectorized].svg'],
  ['game characters', 'image 86 [Vectorized].svg'],
  ['game characters', 'image 88 [Vectorized].svg'],
  ['game characters', 'image 89 [Vectorized].svg'],
  ['master game environment', 'glowing echo.svg'],
];
const cells = files.map(([d, f]) => `<figure><img src="file://${encodeURI(path.join(refs, d, f))}"><figcaption>${f}</figcaption></figure>`).join('');
const html = `<style>body{margin:0;background:#556;display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding:6px;font:13px sans-serif;color:#fff}figure{margin:0;background:repeating-conic-gradient(#777 0 25%,#999 0 50%) 0/16px 16px;height:420px;display:flex;flex-direction:column}img{flex:1;min-height:0;object-fit:contain;width:100%}figcaption{background:#223;padding:2px 4px}</style>${cells}`;
const f = path.join(out, 'five.html');
writeFileSync(f, html);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1600, height: 440 } });
await p.goto('file://' + f);
await p.waitForTimeout(2500);
await p.screenshot({ path: f.replace('.html', '.png') });
await b.close();
