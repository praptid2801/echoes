/**
 * Phase 3 success test: one shared screen and three phones play a whole chapter, through the
 * real apps, the way people would. Needs the room (2570), screen (5320) and phone (5321) dev
 * servers running (`npm run dev:new`).
 *
 * Each phone joins with the code, picks a Drifter, and on its turns walks (once with the
 * joystick and "Stop here", otherwise from the list), acts (restore, harvest, a riddle, or
 * rests), judges, and shifts the Tide. One phone reloads mid-game and must get its seat back.
 *
 *   node e2e/table.mjs [outDir]
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const OUT = process.argv[2] ?? 'design-validation/table';
mkdirSync(OUT, { recursive: true });
const SCREEN = 'http://localhost:5320/';
const PHONE = 'http://localhost:5321/play/';
const LIMIT_MS = 12 * 60_000;
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s]`, ...a);
const errors = [];
const watch = (page, who) => {
  page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket is closed/.test(m.text()) && errors.push(`${who}: ${m.text()}`));
};

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const screenCtx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const screen = await screenCtx.newPage();
watch(screen, 'screen');
await screen.goto(SCREEN);
await screen.waitForSelector('.join-card .code');
const code = (await screen.textContent('.join-card .code')).trim();
log('table', code);

const names = ['Ada', 'Bo', 'Cy'];
const picks = ['wanderer', 'keeper', 'archivist'];
const phones = [];
for (let i = 0; i < 3; i++) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  watch(page, names[i]);
  await page.goto(`${PHONE}?code=${code}`);
  await page.fill('input[placeholder="Name"]', names[i]);
  await page.click('button.primary');
  await page.waitForSelector('.characters');
  phones.push({ page, name: names[i], stats: { walkedByStick: 0, walkedByList: 0, stayed: 0, acts: {} } });
}
// pick Drifters (by the card's name)
const charNames = { wanderer: 'The Wanderer', keeper: 'The Keeper', archivist: 'The Archivist' };
for (let i = 0; i < 3; i++) await phones[i].page.click(`.character:has-text("${charNames[picks[i]]}")`);
await screen.waitForFunction(() => document.querySelectorAll('.seat.chosen').length === 3);
await phones[0].page.screenshot({ path: `${OUT}/phone-lobby.png` });
await screen.screenshot({ path: `${OUT}/screen-lobby.png` });
await screen.click('.start');
await screen.waitForSelector('.hud-game');
log('chapter started');

let stickTried = false;
let solvedOnce = false;
let reloaded = false;
let shots = new Set();
const zonesSeen = new Set();
const shot = async (key, page, file) => {
  if (shots.has(key)) return;
  shots.add(key);
  await page.screenshot({ path: `${OUT}/${file}.png` });
};

/** Walk with the joystick: push in turn in a few directions until "Stop at …" lights up. */
async function walkWithStick(p) {
  const pad = await p.page.$('.joystick');
  const box = await pad.boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1], [0.7, -0.7], [-0.7, -0.7]]) {
    await p.page.mouse.move(cx, cy);
    await p.page.mouse.down();
    await p.page.mouse.move(cx + dx * box.width * 0.45, cy + dy * box.width * 0.45, { steps: 4 });
    await p.page.waitForTimeout(700);
    // keep holding until the Drifter reaches a place (or 6 s)
    const until = Date.now() + 6000;
    let ready = false;
    while (Date.now() < until) {
      ready = await p.page.$eval('.stop', (b) => !b.disabled).catch(() => false);
      if (ready) break;
      await p.page.waitForTimeout(150);
    }
    await p.page.mouse.up();
    await p.page.waitForTimeout(400);
    ready = await p.page.$eval('.stop', (b) => !b.disabled).catch(() => false);
    if (ready) {
      const label = await p.page.textContent('.stop');
      await shot('phone-walk', p.page, 'phone-walk');
      await p.page.click('.stop');
      log(p.name, 'walked with the joystick:', label);
      return true;
    }
  }
  return false;
}

async function act(p) {
  const { page } = p;
  const can = async (label) => page.$eval(`.action:has(b:text-is("${label}"))`, (b) => !b.disabled).catch(() => false);
  await shot('phone-act', page, 'phone-actions');
  const choose = async (label) => {
    await page.click(`.action:has(b:text-is("${label}"))`);
    p.stats.acts[label] = (p.stats.acts[label] ?? 0) + 1;
  };
  // play like a careful table: restore when you can, harvest only while the Heart is healthy
  const heart = Number(await page.textContent('.status .heart b').catch(() => '0'));
  if (await can('Restore')) {
    await choose('Restore');
    await page.click('.options .option >> nth=0');
  } else if (await can('Harvest') && heart >= 6) await choose('Harvest');
  else if (await can('Solve')) {
    await choose('Solve');
    await page.click(`.option:has-text("${solvedOnce ? 'Logic' : 'Riddle'}")`);
    solvedOnce = true;
  } else {
    await page.click('button.ghost:has-text("End turn")');
    p.stats.acts.rest = (p.stats.acts.rest ?? 0) + 1;
  }
}

/** Phase 4 tabs: switch, do something, come back to Play. */
async function onTab(p, name, fn) {
  await p.page.click(`.tabs button:has-text("${name}")`);
  try {
    await fn();
  } finally {
    await p.page.click('.tabs button:has-text("Play")');
  }
}
const social = { chatted: false, offered: false, accepted: 0, guessed: 0 };

async function socialStep(p, i) {
  const { page } = p;
  if (await page.$('.card.turn, .actions, .card.puzzle, .card.judge, .card.shift .option')) return;
  // answer any offer that is waiting
  const badge = await page.textContent('.tabs button:has-text("Trade") i').catch(() => null);
  if (badge) {
    await onTab(p, 'Trade', async () => {
      await page.click('.offer.incoming button.primary');
      social.accepted++;
      log(p.name, 'accepted a trade');
    });
    return;
  }
  // one chat line, one trade offer from Ada to Bo once she has Echoes
  if (!social.chatted && i === 2) {
    await onTab(p, 'Chat', async () => {
      await page.click('.quick button >> nth=6');
      social.chatted = true;
      log(p.name, 'sent 💖 in chat');
    });
    return;
  }
  const mine = Number(await page.textContent('.status .echoes b').catch(() => '0'));
  if (!social.offered && i === 0 && mine >= 1) {
    await onTab(p, 'Trade', async () => {
      await page.click('.chips .chip:has-text("Bo")');
      await page.click('button.primary:has-text("Offer Bo")');
      social.offered = true;
      log(p.name, 'offered Bo a trade');
    });
    return;
  }
  // guess a Tide Shift when one can be guessed
  const tides = await page.textContent('.tabs button:has-text("Tides") i').catch(() => null);
  if (tides && mine >= 1) {
    await onTab(p, 'Tides', async () => {
      await page.click('.shift-row button:has-text("Guess")');
      await page.click('.tides .options .option >> nth=0');
      social.guessed++;
      await shot('phone-tides', page, 'phone-tides');
      log(p.name, 'guessed a Tide rule');
    });
  }
}

async function step(p) {
  const { page } = p;
  if (await page.$('.card.shift .option')) {
    await shot('phone-shift', page, 'phone-shift');
    await page.click('.card.shift .option >> nth=0');
    log(p.name, 'chose a Tide');
    return;
  }
  if (await page.$('.card.judge')) {
    await page.click('.card.judge button.primary');
    return;
  }
  if (await page.$('.card.puzzle')) {
    await shot('phone-puzzle', page, 'phone-puzzle');
    if (await page.$('.card.puzzle .option')) await page.click('.card.puzzle .option >> nth=0');
    return;
  }
  if (await page.$('.card.turn')) {
    if (!stickTried) {
      stickTried = true;
      if (await walkWithStick(p)) return void p.stats.walkedByStick++;
      log(p.name, 'could not find a stop with the joystick; using the list');
    }
    // otherwise: half the time walk from the list, sometimes stay
    if (Math.random() < 0.85) {
      await page.click('.shortcut summary');
      const chips = await page.$$('.chips .chip');
      await chips[Math.floor(Math.random() * chips.length)].click();
      p.stats.walkedByList++;
    } else {
      await page.click('button.ghost:has-text("Stay at")');
      p.stats.stayed++;
    }
    return;
  }
  if (await page.$('.actions')) await act(p);
}

let lastTurn = '';
while (Date.now() - t0 < LIMIT_MS) {
  if (await screen.$('.overlay.results')) break;
  const where = await screen.textContent('.chapter .where').catch(() => null);
  if (where) zonesSeen.add(where);
  const banner = await screen.textContent('.turn-banner').catch(() => '');
  if (banner && banner.split(' ')[0] !== lastTurn) lastTurn = banner.split(' ')[0];
  const round = await screen.textContent('.chapter .round').catch(() => '');
  if (/Round 2 /.test(round)) await shot('screen-r2', screen, 'screen-round2');
  if (/Round 5 /.test(round)) await shot('screen-r5', screen, 'screen-round5');
  if (await screen.$('.overlay.shift')) await shot('screen-shift', screen, 'screen-shift');
  // one phone reloads mid-game and must come straight back to its seat
  if (!reloaded && /Round 4 /.test(round)) {
    reloaded = true;
    const p = phones[1];
    await p.page.reload();
    await p.page.waitForSelector('.status', { timeout: 15000 });
    log(p.name, 'reloaded and is back at the table as', await p.page.textContent('.status .who strong'));
  }
  for (const p of phones) await step(p).catch((e) => log(p.name, 'step failed:', e.message.split('\n')[0]));
  for (const [i, p] of phones.entries()) await socialStep(p, i).catch((e) => log(p.name, 'social step failed:', e.message.split('\n')[0]));
  if (social.offered && !shots.has('screen-trade')) await shot('screen-trade', screen, 'screen-social');
  await screen.waitForTimeout(600);
}

const done = !!(await screen.$('.overlay.results'));
await screen.screenshot({ path: `${OUT}/screen-results.png` });
await phones[0].page.screenshot({ path: `${OUT}/phone-results.png` });
const table = await screen.$$eval('.results tbody tr', (rows) => rows.map((r) => [...r.cells].map((c) => c.textContent.trim()).join(' | '))).catch(() => []);
log(done ? 'CHAPTER COMPLETE' : 'TIMED OUT', `in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
log('results:\n  ' + table.join('\n  '));
log('paintings the screen showed:', [...zonesSeen].join(', '));
for (const p of phones) log(p.name, JSON.stringify(p.stats));
log('phase 4:', JSON.stringify(social));
log(errors.length ? `console errors (${errors.length}):\n  ${[...new Set(errors)].slice(0, 15).join('\n  ')}` : 'no console errors');
await browser.close();
const phase4 = social.chatted && social.offered && social.accepted > 0 && social.guessed > 0;
if (!phase4) log('PHASE 4 NOT FULLY EXERCISED');
process.exit(done && phase4 && !errors.length ? 0 : 1);
