/**
 * Visual review of a painted zone against its reference painting.
 *   node e2e/realm-review.mjs <zone-id> [out-dir]
 * Captures (1672×941, the painting's own size):
 *   painter-raw  painter's viewpoint, no effects, no labels: should match the painting
 *   painter-fx   painter's viewpoint with light and air: the look
 *   at-<place>   the follow camera with the Drifter standing on each place
 * Then tools/art/review_sheet.py builds the side-by-side sheets and the pixel difference.
 * The screen dev server must be running (npm run dev --workspace apps/screen).
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [zone = 'forest-falls', outDir = `design-validation/realms/${zone}`] = process.argv.slice(2);
const BASE = process.env.BASE_URL ?? 'http://localhost:5320';
mkdirSync(outDir, { recursive: true });

// zone file: 'kingdom-city' → kingdomCity.ts
const src = readFileSync('apps/screen/src/zones/' + zone.replace(/-(\w)/g, (_, c) => c.toUpperCase()) + '.ts', 'utf8');
const placesBlock = src.slice(src.indexOf('places:'), src.indexOf('exits:'));
const places = [...placesBlock.matchAll(/'([a-z]\.[a-z]+|heart)'/g)].map((m) => m[1]);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
const errs = [];
page.on('console', (m) => m.type() === 'error' && !/unmount a root/.test(m.text()) && errs.push(m.text()));
page.on('pageerror', (e) => errs.push(e.message));

async function shot(name, query, wait = 3500) {
  await page.goto(`${BASE}/?zone=${zone}${query}`);
  await page.waitForSelector('canvas');
  await page.waitForFunction(() => !document.querySelector('.loading'), null, { timeout: 30000 });
  await page.waitForTimeout(wait);
  await page.addStyleTag({ content: '.keys{display:none}' });
  await page.screenshot({ path: `${outDir}/${name}.png` });
}

await shot('painter-raw', '&cam=painter&fx=0&raw=1', 2500);
await shot('painter-fx', '&cam=painter&labels=0');
// routes: length and the biggest jump between neighbouring points (a jump = a leap in depth)
const routeReport = await page.evaluate(() =>
  window.__routes.map((r) => {
    let jump = 0;
    for (let i = 1; i < r.points.length; i++) jump = Math.max(jump, r.points[i].distanceTo(r.points[i - 1]));
    return { name: `${r.a} ~ ${r.b}`, length: r.length, jump };
  }),
);
for (const r of routeReport)
  console.log(`route ${r.name.padEnd(30)} ${r.length.toFixed(1).padStart(6)} m  max jump ${r.jump.toFixed(1)} m${r.jump > 3 ? '  <-- leap' : ''}`);
for (const p of places) await shot(`at-${p}`, `&cam=follow&at=${p}`, 4500);
await browser.close();
console.log(errs.length ? 'CONSOLE ERRORS:\n' + [...new Set(errs)].join('\n') : 'no console errors');

execFileSync(
  `${process.env.HOME}/Developer/echoes-tools/depth/.venv/bin/python`,
  ['-I', 'tools/art/review_sheet.py', `apps/screen/public/realms/${zone}/painting.jpg`, outDir],
  { stdio: 'inherit' },
);
