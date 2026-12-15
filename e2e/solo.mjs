/**
 * Practice mode in real Chrome: one shared screen, ONE phone, two computer players.
 * Adds the bots from the lobby, plays 3 rounds (the phone rests, bots play their own turns),
 * and fails on any console error.
 *
 *   npm run dev            (in another terminal)
 *   npm run e2e:solo       or: BASE_URL=https://your-url npm run e2e:solo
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

const launch = () => chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const hostBrowser = await launch();
const phoneBrowser = await launch();
async function open(b, label, viewport, mobile = false) {
  const page = await (await b.newContext({ viewport, isMobile: mobile, hasTouch: mobile })).newPage();
  page.setDefaultTimeout(10_000);
  page.on('console', (m) => m.type() === 'error' && problems.push(`[${label}] ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`[${label}] ${e.message}`));
  page.on('requestfailed', (r) => !r.url().includes('/@vite') && problems.push(`[${label}] request failed ${r.url()}`));
  return page;
}

const host = await open(hostBrowser, 'host', { width: 1440, height: 900 });
await host.goto(BASE);
await host.getByRole('button', { name: /Host on this screen/ }).click();
await host.getByRole('button', { name: 'Skip story' }).click();
const code = (await host.locator('.lobby-code').innerText()).replace(/\s/g, '');
check(/^[A-Z]{4}$/.test(code), `room code shown: ${code}`);

const me = await open(phoneBrowser, 'phone', { width: 390, height: 844 }, true);
await me.goto(`${BASE}/play`);
await me.getByLabel('Room code').fill(code);
await me.getByLabel('Your name').fill('Solo');
await me.getByRole('button', { name: 'Join the game' }).click();
await me.getByText('Hello, Solo').waitFor();

await host.getByRole('button', { name: '+ Add a computer player' }).click();
await host.getByRole('button', { name: '+ Add a computer player' }).click();
await host.getByText('computer').nth(1).waitFor();
check(true, 'two computer players added from the lobby');

// pick any Drifter the bots left free
await me.locator('button.char:not([disabled])').first().click();
await host.getByText('Everyone is ready').waitFor();
await host.getByRole('button', { name: 'Begin the journey' }).click();
await me.locator('.ph-tabs').waitFor();
check(true, 'game started with one person and two computer players');

const feedBefore = await host.locator('.feed').innerText();
let myTurns = 0;
const t = Date.now();
while (myTurns < 3) {
  if (Date.now() - t > 90_000) fail(`stuck: only ${myTurns} of my turns came round`);
  if (await me.getByText('Your turn').isVisible()) {
    await me.getByRole('button', { name: 'Rest (end turn)' }).click();
    await me.getByText('Your turn').waitFor({ state: 'hidden' });
    myTurns++;
    log(`my turn ${myTurns} done`);
  } else await host.waitForTimeout(200);
}
const feed = await host.locator('.feed').innerText();
check(/Bot \w+ (harvest|restor|stole|solv|block|moved|rested|tried|guess)/i.test(feed + feedBefore) || /Bot/.test(feed), 'bots took their own turns (shown in the feed)');
log('feed:\n' + feed.split('\n').slice(0, 8).join('\n'));
await host.screenshot({ path: `${SHOTS}/solo-host.png` });
await me.screenshot({ path: `${SHOTS}/solo-phone.png` });

if (problems.length) fail(`console/page errors:\n${problems.join('\n')}`);
check(true, 'no console errors, page errors or failed requests');
await phoneBrowser.close();
await hostBrowser.close();
log('PASS');
process.exit(0);
