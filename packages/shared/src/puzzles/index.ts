import { pick, randInt, shuffle, type RngHost } from '../engine/rng';
import type { PendingPuzzle, PuzzleType } from '../engine/types';
import { JUMBLES } from './jumbles';
import { LOGIC } from './logic';
import { RIDDLES, type ChoiceItem } from './riddles';
import { TROOP_TASKS } from './troop';

export const PUZZLE_TYPES: PuzzleType[] = ['jumble', 'riddle', 'logic', 'memory', 'troop'];

export const PUZZLE_INFO: Record<PuzzleType, { name: string; blurb: string; timeLimitSec: number }> = {
  jumble: { name: 'Letter Jumble', blurb: 'Unscramble a word of the world.', timeLimitSec: 45 },
  riddle: { name: 'Riddle', blurb: 'Answer what the world whispers.', timeLimitSec: 40 },
  logic: { name: 'Logic', blurb: 'Find the pattern, follow the thread.', timeLimitSec: 45 },
  memory: { name: 'Memory', blurb: 'Watch the sequence, then repeat it.', timeLimitSec: 30 },
  troop: { name: 'Troop Task', blurb: 'A challenge at the table. The others judge.', timeLimitSec: 60 },
};

export const MEMORY_SYMBOLS = ['shell', 'leaf', 'star', 'moon', 'wave', 'flame'];

export interface PuzzleHost extends RngHost {
  usedPuzzleIds: string[];
  idCounter: number;
}

/** Choose an unused item; if the pool is somehow exhausted, allow repeats rather than fail. */
function fresh<T extends { id: string; tier: number }>(host: PuzzleHost, pool: T[], tier: number): T {
  const tiered = pool.filter((p) => p.tier <= tier);
  const unused = tiered.filter((p) => !host.usedPuzzleIds.includes(p.id));
  return pick(host, unused.length ? unused : tiered);
}

function choice(host: PuzzleHost, item: ChoiceItem) {
  const options = shuffle(host, [item.answer, ...item.distractors]);
  return { options, answer: String(options.indexOf(item.answer)) };
}

/**
 * Deals a fresh puzzle. `timeMultiplier` scales the timer (The Dimming Glow halves it).
 */
export function drawPuzzle(host: PuzzleHost, type: PuzzleType, now: number, tier = 1, timeMultiplier = 1): PendingPuzzle {
  const limit = Math.round(PUZZLE_INFO[type].timeLimitSec * 1000 * timeMultiplier);
  const base = { startedAt: now, deadline: now + limit, votes: {} };
  switch (type) {
    case 'jumble': {
      const item = fresh(host, JUMBLES, tier);
      host.usedPuzzleIds.push(item.id);
      let letters = item.word.split('');
      for (let i = 0; i < 6 && letters.join('') === item.word; i++) letters = shuffle(host, letters);
      return {
        ...base,
        id: item.id,
        type,
        prompt: { type, letters, length: item.word.length, hint: item.hint },
        answer: item.word,
      };
    }
    case 'riddle':
    case 'logic': {
      const item = fresh(host, type === 'riddle' ? RIDDLES : LOGIC, tier);
      host.usedPuzzleIds.push(item.id);
      const { options, answer } = choice(host, item);
      return { ...base, id: item.id, type, prompt: { type, question: item.question, options }, answer };
    }
    case 'memory': {
      // Procedural: a new sequence every time, so it can't repeat in practice.
      const length = 4 + tier + randInt(host, 2);
      let sequence: string[] = [];
      let id = '';
      do {
        sequence = Array.from({ length }, () => pick(host, MEMORY_SYMBOLS));
        id = `memory:${sequence.join('-')}`;
      } while (host.usedPuzzleIds.includes(id));
      host.usedPuzzleIds.push(id);
      return {
        ...base,
        id,
        type,
        prompt: { type, sequence, symbols: MEMORY_SYMBOLS, showMs: 1000 + length * 700 },
        answer: sequence.join(','),
      };
    }
    case 'troop': {
      const item = fresh(host, TROOP_TASKS, tier);
      host.usedPuzzleIds.push(item.id);
      return { ...base, id: item.id, type, prompt: { type, task: item.task }, answer: '' };
    }
  }
}

/** Checks a typed/tapped answer for non-troop puzzles. */
export function checkAnswer(puzzle: PendingPuzzle, answer: string): boolean {
  const a = String(answer ?? '').trim();
  if (puzzle.type === 'jumble') return a.toUpperCase().replace(/\s+/g, '') === puzzle.answer;
  if (puzzle.type === 'memory') return a.toLowerCase().replace(/\s+/g, '') === puzzle.answer;
  return a === puzzle.answer;
}

export const POOL_SIZES = {
  jumble: JUMBLES.length,
  riddle: RIDDLES.length,
  logic: LOGIC.length,
  troop: TROOP_TASKS.length,
};
