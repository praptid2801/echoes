import { MISSIONS } from '../config/missions';
import { PLAYABLE_REALMS, REALMS } from '../config/realms';
import type { GameState, Player } from './types';

export interface MissionProgress {
  current: number;
  target: number;
  /** short human-readable progress, e.g. "2 / 3 tiles" */
  label: string;
  done: boolean;
  /** for end-judged missions: met right now, but could still be lost */
  onTrack: boolean;
}

/** Correct guesses so far (secret until the reveal). */
export function correctGuesses(state: GameState, p: Player): number {
  return p.guesses.filter((g, i) => g !== null && g === state.dealtRules[i]).length;
}

export function missionProgress(state: GameState, p: Player): MissionProgress | null {
  if (!p.missionId) return null;
  const def = MISSIONS[p.missionId];
  const t = def.target;
  const s = p.stats;
  let current = 0;
  let label = '';
  switch (def.id) {
    case 'collectorsPath':
      current = p.echoes;
      label = `${p.echoes} / ${t} Echoes held`;
      break;
    case 'deepDiver':
      current = s.drownedHarvestEchoes;
      label = `${current} / ${t} Echoes harvested in the Drowned Kingdom`;
      break;
    case 'restorer':
      current = p.restored;
      label = `${current} / ${t} tiles restored`;
      break;
    case 'explorer': {
      const visited = new Set(s.visited);
      const perRealm = PLAYABLE_REALMS.map((r) =>
        Math.min(t, REALMS[r].kinds.filter((k) => visited.has(`${r}:${k.id}`)).length),
      );
      current = perRealm.reduce((a, b) => a + b, 0);
      label = PLAYABLE_REALMS.map((r, i) => `${REALMS[r].name} ${perRealm[i]}/${t}`).join(' · ');
      return { current, target: t * 3, label, done: current >= t * 3, onTrack: current >= t * 3 };
    }
    case 'thief':
      current = s.steals;
      label = `${current} / ${t} steals`;
      break;
    case 'gatekeeper':
      current = s.blocksOnPlayers;
      label = `${current} / ${t} players blocked`;
      break;
    case 'merchant':
      current = s.trades;
      label = `${current} / ${t} trades`;
      break;
    case 'tideReader': {
      // Only whether guesses were made is shown: correctness stays hidden until the reveal.
      const made = p.guesses.filter((g) => g !== null).length;
      label = `${made} / ${t} guesses made (answers revealed at the end)`;
      return { current: made, target: t, label, done: false, onTrack: false };
    }
  }
  const met = current >= t;
  return { current, target: t, label, done: def.judgedAtEnd ? false : met, onTrack: met };
}

/** Final judgement at the end of a chapter. */
export function missionMetAtEnd(state: GameState, p: Player): boolean {
  if (!p.missionId) return false;
  if (p.missionId === 'collectorsPath') return p.echoes >= MISSIONS.collectorsPath.target;
  if (p.missionId === 'tideReader') return correctGuesses(state, p) >= MISSIONS.tideReader.target;
  return p.missionDone || (missionProgress(state, p)?.onTrack ?? false);
}
