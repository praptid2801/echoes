/**
 * Browser playthrough: one shared screen + three phones in real Chrome.
 * Joins, picks Drifters, checks mission privacy, plays 3 rounds, runs Tide Shift 1
 * (only the Shifter sees cards; the shift resolves after the 30 s bargaining window),
 * then takes screenshots at desktop, tablet and phone sizes and fails on any console error.
 *
 *   npm run dev            (in another terminal)
 *   npm run e2e            or: BASE_URL=https://your-url npm run e2e
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:5317';
const SHOTS = 'test-results/shots';
mkdirSync(SHOTS, { recursive: true });
const T0 = Date.now();
const log = (...a) => console.log(`${((Date.now() - T0) / 1000).toFixed(1)}s`, ...a);
const problems = [];
const fail = (msg) => {
  console.error(`✘ ${msg}`);
  process.exit(1);
};
const check = (cond, msg) => (cond ? log(`✓ ${msg}`) : fail(msg));
setTimeout(() => fail('hard timeout (3 min)'), 180_000).unref();

// The shared screen gets its own browser, like a real TV/laptop; phones share another.
const launch = () => chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const hostBrowser = await launch();
const browser = await launch();
async function open(label, viewport, mobile = false) {
  const b = label === 'host' ? hostBrowser : browser;
  const page = await (await b.newContext({ viewport, isMobile: mobile, hasTouch: mobile })).newPage();
  page.setDefaultTimeout(10_000);
  page.on('console', (m) => m.type() === 'error' && problems.push(`[${label}] ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`[${label}] ${e.message}`));
  page.on('requestfailed', (r) => !r.url().includes('/@vite') && problems.push(`[${label}] request failed ${r.url()}`));
  return page;
}

const host = await open('host', { width: 1440, height: 900 });
await host.goto(BASE);
await host.getByRole('button', { name: /Host on this screen/ }).click();
await host.getByRole('button', { name: 'Skip story' }).click();
const code = (await host.locator('.lobby-code').innerText()).replace(/\s/g, '');
check(/^[A-Z]{4}$/.test(code), `room code shown: ${code}`);

const names = ['Asha', 'Ben', 'Cleo'];
const chars = ['The Keeper', 'The Collector', 'The Trickster'];
const phones = [];
for (const [i, n] of names.entries()) {
  log(`phone ${n}: opening`);
  const p = await open(n, { width: 390, height: 844 }, true);
  log(`phone ${n}: loading`);
  await p.goto(`${BASE}/play`);
  log(`phone ${n}: joining`);
  await p.getByLabel('Room code').fill(code);
  await p.getByLabel('Your name').fill(n);
  await p.getByRole('button', { name: 'Join the game' }).click();
  await p.getByText(`Hello, ${n}`).waitFor();
  await p.getByRole('button', { name: new RegExp(chars[i]) }).click();
  phones.push(p);
}
await host.getByText('Everyone is ready').waitFor();
check(true, '3 phones joined and chose Drifters');
await host.getByRole('button', { name: 'Begin the journey' }).click();
for (const p of phones) await p.locator('.ph-tabs').waitFor();
await host.locator('canvas').waitFor();
check(true, 'game started on every device');

const missions = [];
for (const p of phones) {
  await p.getByRole('button', { name: 'Mission' }).click();
  await p.locator('.mission').click();
  missions.push(await p.locator('.mission h2').innerText());
  await p.getByRole('button', { name: /Turn|World/ }).click();
}
const hostText = await host.locator('body').innerText();
check(missions.every((m) => !hostText.includes(m)), `missions stay private (${missions.join(', ')})`);

let moved = false;
for (let turn = 0; turn < 9; turn++) {
  let me = null;
  for (let k = 0; k < 100 && !me; k++) {
    for (const p of phones) if (await p.getByText('Your turn').isVisible()) me = p;
    if (!me) await host.waitForTimeout(100);
  }
  if (!me) fail(`no phone had the turn (turn ${turn})`);
  if (!moved) {
    await me.locator('.cell.target').first().click();
    moved = true;
  }
  await me.getByRole('button', { name: 'Rest (end turn)' }).click();
  await me.getByText('Your turn').waitFor({ state: 'hidden' });
}
check(true, '3 rounds played (one move, then rests)');

await host.getByRole('heading', { name: 'The tide is shifting' }).waitFor();
const shifters = [];
for (const p of phones) if (await p.getByText('You are the Tide Shifter').isVisible()) shifters.push(p);
check(shifters.length === 1, 'Tide Shift 1: exactly one phone holds the Tide cards');
const cardNames = await shifters[0].locator('.tide-card strong').allInnerTexts();
const hostShift = await host.locator('body').innerText();
check(cardNames.slice(0, 3).every((c) => !hostShift.includes(c)), 'the shared screen does not show the dealt cards');
log('tapping a Tide card');
await shifters[0].locator('.tide-card').first().click();
log('tapped');
await shifters[0].getByText(/You chose:/).waitFor();
log('choice confirmed on the phone');
const t = Date.now();
// poll instead of a long waitFor (long Playwright waits proved unreliable here)
while (await host.evaluate(() => !!document.querySelector('div.shift'))) {
  if (Date.now() - t > 45_000) fail('the Tide Shift never ended');
  await new Promise((r) => setTimeout(r, 500));
}
const waited = (Date.now() - t) / 1000;
check(waited > 20 && waited < 35, `shift resolved after the bargaining window (${waited.toFixed(1)}s)`);
check((await host.locator('.rounds').getAttribute('aria-label')) === 'Round 4 of 8', 'round 4 begins');

await host.waitForTimeout(3500); // let the "tide has shifted" moment fade
await host.screenshot({ path: `${SHOTS}/host-desktop.png` });
await host.setViewportSize({ width: 1024, height: 768 });
await host.waitForTimeout(600);
await host.screenshot({ path: `${SHOTS}/host-tablet.png` });
await phones[0].screenshot({ path: `${SHOTS}/phone.png` });
log('screenshots saved to', SHOTS);

if (problems.length) fail(`console/page errors:\n${problems.join('\n')}`);
check(true, 'no console errors, page errors or failed requests');
await browser.close();
await hostBrowser.close();
log('PASS');
process.exit(0);
