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

/** Correct guesses so far. The guesser is told at once [RB]; others are not. */
export function correctGuesses(state: GameState, p: Player): number {
  return p.guesses.filter((g, i) => g !== null && state.shifts[i]?.chosen != null && g === state.shifts[i].chosen).length;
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
      const target = t * PLAYABLE_REALMS.length;
      label = PLAYABLE_REALMS.map((r, i) => `${REALMS[r].name} ${perRealm[i]}/${t}`).join(' · ');
      return { current, target, label, done: current >= target, onTrack: current >= target };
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
    case 'tideReader':
      current = correctGuesses(state, p);
      label = `${current} / ${t} rules guessed correctly`;
      break;
  }
  const met = current >= t;
  return { current, target: t, label, done: def.judgedAtEnd ? false : met, onTrack: met };
}

/** Final judgement at the end of a chapter. */
export function missionMetAtEnd(state: GameState, p: Player): boolean {
  if (!p.missionId) return false;
  if (p.missionId === 'collectorsPath') return p.echoes >= MISSIONS.collectorsPath.target;
  return p.missionDone || (missionProgress(state, p)?.onTrack ?? false);
}
