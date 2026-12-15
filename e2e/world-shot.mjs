/**
 * Screenshots of the world preview for visual validation.
 *   node e2e/world-shot.mjs <name> [query] [width] [height]
 */
import { chromium } from '@playwright/test';
const [name = 'world', query = '', w = '1672', h = '941'] = process.argv.slice(2);
const BASE = process.env.BASE_URL ?? 'http://localhost:5317';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errs = [];
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${BASE}/world${query}`);
await page.waitForSelector('canvas');
await page.waitForTimeout(5000);
await page.screenshot({ path: `design-validation/world/${name}.png` });
console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
await browser.close();
