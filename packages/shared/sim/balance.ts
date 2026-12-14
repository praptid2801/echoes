/**
 * Balance simulator. Bots play thousands of full chapters on the real rules engine.
 * Run: npx tsx packages/shared/sim/balance.ts [gamesPerSize]
 *
 * Bot behaviour is deliberately human-ish, not optimal: three temperaments, ~65% puzzle
 * success, and everyone gets nervous (restores more) when the Heart is low.
 * Time estimates use measured-feeling assumptions written below; they are estimates.
 */
import {
  addPlayer,
  CHARACTER_IDS,
  chooseCharacter,
  createGame,
  dispatch,
  getPlayer,
  legalActions,
  MISSIONS,
  startGame,
  system,
  type GameState,
  type Pos,
} from '../src';

const GAMES = Number(process.argv[2] ?? 1500);
const PUZZLE_SUCCESS = 0.65;
const SECONDS = { simpleTurn: 22, puzzleTurn: 50, shift: 60, setup: 120, endScreen: 90 };

type Temper = 'greedy' | 'balanced' | 'steward';
const TEMPERS: Temper[] = ['greedy', 'balanced', 'steward'];
const LEAN: Record<Temper, { harvest: number; restore: number; steal: number; block: number }> = {
  greedy: { harvest: 0.85, restore: 0.35, steal: 0.6, block: 0.05 },
  balanced: { harvest: 0.6, restore: 0.7, steal: 0.3, block: 0.05 },
  steward: { harvest: 0.35, restore: 0.95, steal: 0.1, block: 0.03 },
};

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
const dist = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

interface Stats {
  games: number;
  silent: number;
  bloom: number;
  finalHeart: number;
  minutes: number;
  winnerScore: number;
  spread: number;
  restoredPerPlayer: number;
  missionDone: Record<string, [number, number]>;
  charWins: Record<string, [number, number]>;
  temperWins: Record<string, [number, number]>;
  pointSources: Record<string, number>;
  harvests: number;
  restores: number;
  solves: number;
  steals: number;
  blocks: number;
}

function newStats(): Stats {
  return {
    games: 0, silent: 0, bloom: 0, finalHeart: 0, minutes: 0, winnerScore: 0, spread: 0, restoredPerPlayer: 0,
    missionDone: {}, charWins: {}, temperWins: {}, pointSources: {}, harvests: 0, restores: 0, solves: 0, steals: 0, blocks: 0,
  };
}

function playOne(n: number, st: Stats) {
  let now = 1_000_000;
  const g = createGame('SIM', Math.floor(rnd() * 2 ** 31));
  const chars = [...CHARACTER_IDS].sort(() => rnd() - 0.5).slice(0, n);
  const temper: Record<string, Temper> = {};
  chars.forEach((c, i) => {
    addPlayer(g, `b${i}`, `Bot${i}`);
    chooseCharacter(g, `b${i}`, c);
    temper[`b${i}`] = pick(TEMPERS);
  });
  if (!startGame(g, now).ok) throw new Error('start failed');
  const act = (id: string, cmd: any) => dispatch(g, id, cmd, now);

  for (let guard = 0; guard < 400 && (g.phase === 'playing' || g.phase === 'tideShift'); guard++) {
    if (g.phase === 'tideShift') {
      const sh = g.shifts[g.shifts.length - 1];
      act(sh.shifterId, { type: 'chooseTide', ruleId: rnd() < 0.3 ? 'calm' : pick(sh.options) });
      now = sh.bargainUntil;
      system(g, { type: 'shiftTimeout' }, now);
      // a few bots try a guess once a shift has happened
      for (const p of g.players) {
        const shift = g.shifts.length - 1;
        if (p.id !== sh.shifterId && p.echoes >= 3 && rnd() < 0.35) {
          const known = p.knownRules[0];
          act(p.id, { type: 'guessRule', shift, ruleId: known ?? pick([...sh.options, 'calm']) });
        }
      }
      continue;
    }
    const id = g.turn!.playerId;
    takeTurn(g, id, temper[id], act, st);
    now += 20_000;
  }
  return { g, temper };
}

function takeTurn(
  g: GameState,
  id: string,
  t: Temper,
  act: (id: string, cmd: any) => any,
  st: Stats,
) {
  const p = getPlayer(g, id)!;
  const lean = { ...LEAN[t] };
  if (g.heart <= 3) {
    lean.restore = 1;
    lean.harvest *= 0.4;
  }
  let la = legalActions(g, id);
  const tile = (q: Pos) => g.board.find((b) => b.x === q.x && b.y === q.y)!;
  const greyNear = (q: Pos) => g.board.some((b) => b.grey && dist(b, q) <= g.config.restoreReach);

  // choose where to go
  if (la.canMove && la.reachable.length) {
    const cost = la.restore.cost;
    const score = (q: Pos) => {
      const b = tile(q);
      let s = rnd() * 0.5;
      if (b.echo && !b.grey && b.realm !== 'heart') s += 2 * lean.harvest;
      if (p.echoes >= Math.max(cost, 1) && greyNear(q)) s += 3 * lean.restore;
      if (g.players.some((o) => o.id !== id && o.x === q.x && o.y === q.y && o.echoes > 0)) s += 2 * lean.steal;
      if (b.discovery) s += 0.3;
      return s;
    };
    const best = la.reachable.reduce((a, b) => (score(b) > score(a) ? b : a));
    if (score(best) > 0.6) act(id, { type: 'move', to: best });
    la = legalActions(g, id);
    if (g.turn?.playerId !== id) return;
  }

  const r = rnd();
  if (la.restore.ok && r < lean.restore) {
    st.restores++;
    return act(id, { type: 'restore', at: la.restore.targets[0] });
  }
  if (la.steal.ok && rnd() < lean.steal) {
    st.steals++;
    return act(id, { type: 'steal', targetId: la.steal.targets[0] });
  }
  if (la.harvest.ok && rnd() < lean.harvest) {
    st.harvests++;
    return act(id, { type: 'harvest' });
  }
  if (la.block.ok && rnd() < lean.block) {
    st.blocks++;
    return act(id, { type: 'block', at: pick(la.block.targets) });
  }
  st.solves++;
  act(id, { type: 'solve', puzzleType: pick(['jumble', 'riddle', 'logic', 'memory'] as const) });
  const pz = g.turn?.puzzle;
  if (pz) act(id, { type: 'puzzleAnswer', answer: rnd() < PUZZLE_SUCCESS ? pz.answer : '__wrong__' });
}

function run(n: number) {
  const st = newStats();
  for (let i = 0; i < GAMES; i++) {
    const before = { solves: st.solves };
    const { g, temper } = playOne(n, st);
    const r = g.result!;
    st.games++;
    if (r.reason === 'heartZero') st.silent++;
    if (g.bloomed) st.bloom++;
    st.finalHeart += g.heart;
    const turns = g.telemetry.turnDurationsMs.length;
    const solves = st.solves - before.solves;
    st.minutes += (SECONDS.setup + (turns - solves) * SECONDS.simpleTurn + solves * SECONDS.puzzleTurn + g.shifts.length * SECONDS.shift + SECONDS.endScreen) / 60;
    const sorted = [...r.scores].sort((a, b) => b.chapterTotal - a.chapterTotal);
    st.winnerScore += sorted[0].chapterTotal;
    st.spread += sorted[0].chapterTotal - sorted[sorted.length - 1].chapterTotal;
    for (const p of g.players) {
      st.restoredPerPlayer += p.restoredTotal / n;
      const m = (st.missionDone[p.missionId!] ??= [0, 0]);
      m[1]++;
      const sc = r.scores.find((s) => s.playerId === p.id)!;
      if (sc.missionPoints > 0) m[0]++;
      const won = r.winners.includes(p.id) ? 1 / r.winners.length : 0;
      const c = (st.charWins[p.character!] ??= [0, 0]);
      c[0] += won;
      c[1]++;
      const tw = (st.temperWins[temper[p.id]] ??= [0, 0]);
      tw[0] += won;
      tw[1]++;
      for (const k of ['echoPoints', 'restorePoints', 'missionPoints', 'guessPoints', 'bloomPoints'] as const)
        st.pointSources[k] = (st.pointSources[k] ?? 0) + (sc[k] ?? 0);
      st.pointSources.penaltyPoints = (st.pointSources.penaltyPoints ?? 0) - (sc.penaltyPoints ?? 0);
    }
  }
  return st;
}

const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`;
const avg = (a: number, b: number) => (a / b).toFixed(2);

console.log(`# Balance simulation (${GAMES} chapters per table size, puzzle success ${PUZZLE_SUCCESS * 100}%)\n`);
for (const n of [3, 4, 5]) {
  const s = run(n);
  const G = s.games;
  console.log(`## ${n} players`);
  console.log(`- World fell silent (Heart 0): ${pct(s.silent, G)} · bloomed (Heart 12): ${pct(s.bloom, G)} · average final Heart: ${avg(s.finalHeart, G)}`);
  console.log(`- Estimated chapter length: ${avg(s.minutes, G)} min`);
  console.log(`- Winner's chapter score: ${avg(s.winnerScore, G)} · gap winner→last: ${avg(s.spread, G)} · tiles restored per player: ${avg(s.restoredPerPlayer, G)}`);
  const totalActs = s.harvests + s.restores + s.solves + s.steals + s.blocks;
  console.log(`- Actions: harvest ${pct(s.harvests, totalActs)}, restore ${pct(s.restores, totalActs)}, solve ${pct(s.solves, totalActs)}, steal ${pct(s.steals, totalActs)}, block ${pct(s.blocks, totalActs)}`);
  const pts = Object.values(s.pointSources).reduce((a, b) => a + Math.max(0, b), 0);
  console.log(`- Points from: ${Object.entries(s.pointSources).map(([k, v]) => `${k.replace('Points', '')} ${pct(v, pts)}`).join(', ')}`);
  console.log(`- Win share by character (fair = ${pct(1, n)}): ${Object.entries(s.charWins).map(([k, [w, t]]) => `${k} ${pct(w, t)}`).join(', ')}`);
  console.log(`- Win share by temperament: ${Object.entries(s.temperWins).map(([k, [w, t]]) => `${k} ${pct(w, t)}`).join(', ')}`);
  console.log(`- Missions completed: ${Object.entries(s.missionDone).map(([k, [d, t]]) => `${MISSIONS[k as keyof typeof MISSIONS]?.name ?? k} ${pct(d, t)}`).join(', ')}\n`);
}
