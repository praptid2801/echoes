/** Contact sheets of the owner's SVG elements (private: output stays in design-validation/, gitignored). */
import { chromium } from '@playwright/test';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const root = process.argv[2], out = process.argv[3];
const b = await chromium.launch({ channel: 'chrome' });
for (const d of ['game characters', 'forest', 'heart', 'underwater']) {
  const dir = path.join(root, d);
  const files = readdirSync(dir).filter((f) => f.endsWith('.svg')).sort();
  const cells = files.map((f, i) => `<figure><img src="file://${encodeURI(path.join(dir, f))}"><figcaption>${i}: ${f.replace(' [Vectorized]', '').replace('.svg', '')}</figcaption></figure>`).join('');
  const html = `<style>body{margin:0;background:#556;display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding:6px;font:13px sans-serif;color:#fff}figure{margin:0;background:repeating-conic-gradient(#777 0 25%,#999 0 50%) 0/16px 16px;height:230px;display:flex;flex-direction:column}img{flex:1;min-height:0;object-fit:contain;width:100%}figcaption{background:#223;padding:2px 4px}</style>${cells}`;
  const f = path.join(out, `sheet-${d.replace(' ', '-')}.html`);
  writeFileSync(f, html);
  const p = await b.newPage({ viewport: { width: 1500, height: 400 } });
  await p.goto('file://' + f);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: f.replace('.html', '.png'), fullPage: true });
}
await b.close();
