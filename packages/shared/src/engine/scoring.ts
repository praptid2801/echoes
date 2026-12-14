import { correctGuesses, missionMetAtEnd } from './missions';
import type { GameState, Player, ScoreBreakdown } from './types';

/**
 * Chapter score [PDF p.3]:
 *  each Echo held = 1 (halved, rounded down, if the Heart ends below the threshold)
 *  each tile restored = restorePoints (2, recorded per restore)
 *  secret mission = 3; each correct rule guess = 2
 */
export function scorePlayer(state: GameState, p: Player): ScoreBreakdown {
  const c = state.config;
  const halved = state.heart < c.heartLowThreshold;
  const echoPoints = halved ? Math.floor(p.echoes / 2) : p.echoes;
  const missionDone = missionMetAtEnd(state, p);
  const missionPoints = missionDone ? c.missionPoints : 0;
  const correct = correctGuesses(state, p);
  const guessPoints = correct * c.guessPoints;
  const chapterTotal = echoPoints + p.restorePointsEarned + missionPoints + guessPoints;
  return {
    playerId: p.id,
    echoes: p.echoes,
    echoPoints,
    echoesHalved: halved,
    restored: p.restored,
    restorePoints: p.restorePointsEarned,
    missionId: p.missionId,
    missionDone,
    missionPoints,
    correctGuesses: correct,
    guessPoints,
    chapterTotal,
    banked: p.bankedScore,
    total: p.bankedScore + chapterTotal,
  };
}

/**
 * The publicly visible running score (main-screen leaderboard): Echoes held plus
 * restore points. Mission and guess points stay hidden until the end.
 */
export function visibleScore(p: Player): number {
  return p.bankedScore + p.echoes + p.restorePointsEarned;
}

/**
 * Winners when the Heart survives: highest total. Tie-break 1: more tiles restored
 * (the player who did more for the world). Tie-break 2: mission completed.
 * Still tied: shared victory.
 */
export function rankByScore(scores: ScoreBreakdown[], restoredTotals: Record<string, number>): ScoreBreakdown[] {
  return scores.slice().sort(
    (a, b) =>
      b.total - a.total ||
      (restoredTotals[b.playerId] ?? 0) - (restoredTotals[a.playerId] ?? 0) ||
      Number(b.missionDone) - Number(a.missionDone),
  );
}

export function scoreWinners(scores: ScoreBreakdown[], restoredTotals: Record<string, number>): string[] {
  const ranked = rankByScore(scores, restoredTotals);
  if (!ranked.length) return [];
  const top = ranked[0];
  return ranked
    .filter(
      (s) =>
        s.total === top.total &&
        (restoredTotals[s.playerId] ?? 0) === (restoredTotals[top.playerId] ?? 0) &&
        s.missionDone === top.missionDone,
    )
    .map((s) => s.playerId);
}

/**
 * Winners when the Heart reaches 0 [PDF]: only the player who restored the most
 * tiles (over the whole game). Ties share the win; if nobody restored anything,
 * nobody wins: the world fell silent.
 */
export function silentWorldWinners(players: Player[]): string[] {
  const best = Math.max(0, ...players.map((p) => p.restoredTotal));
  if (best === 0) return [];
  return players.filter((p) => p.restoredTotal === best).map((p) => p.id);
}
