import { DISCOVERIES, kindName, PUZZLE_INFO, type GameEvent, type PublicView } from '@tides/shared';

const nameOf = (pub: PublicView | null, id: string) => pub?.players.find((p) => p.id === id)?.name ?? 'Someone';
const where = (pub: PublicView | null, at: { x: number; y: number }) => {
  const t = pub?.board.find((b) => b.x === at.x && b.y === at.y);
  return t ? kindName(t.realm, t.kind) : 'a tile';
};

/** One readable line per event, or null if the event isn't worth announcing. */
export function narrate(e: GameEvent, pub: PublicView | null, me?: string | null): string | null {
  const n = (id: string) => (id === me ? 'You' : nameOf(pub, id));
  /** present-tense verb agreeing with "You" or a name */
  const v = (id: string, you: string, they: string) => (id === me ? you : they);
  switch (e.kind) {
    case 'harvested':
      return `${n(e.playerId)} harvested ${e.echoes} Echoes at ${where(pub, e.at)}`;
    case 'restored':
      return `${n(e.playerId)} restored ${where(pub, e.at)} 🌱`;
    case 'stole':
      return `${n(e.playerId)} stole ${e.amount} Echo${e.amount === 1 ? '' : 'es'} from ${n(e.targetId)}`;
    case 'blocked':
      return `${n(e.playerId)} raised a thorn wall at ${where(pub, e.at)}`;
    case 'passed':
      return e.auto ? `${n(e.playerId)} ran out of time` : `${n(e.playerId)} rested`;
    case 'puzzleStarted':
      return `${n(e.playerId)} ${v(e.playerId, 'are', 'is')} solving a ${PUZZLE_INFO[e.puzzleType].name}…`;
    case 'puzzleResolved':
      return e.solved ? `${n(e.playerId)} solved it: +${e.echoes} Echo${e.echoes === 1 ? '' : 'es'}` : `${n(e.playerId)} could not solve it`;
    case 'discovery': {
      const d = DISCOVERIES.find((x) => x.id === e.effect);
      return `${n(e.playerId)} found ${d?.name ?? 'a Discovery'}${e.detail ? `: ${e.detail}` : ''}`;
    }
    case 'roundEnded':
      return e.tide ? `Round ${e.round} ends. The tide is rising 🌊` : `Round ${e.round} ends`;
    case 'bloom':
      return 'The world blooms! Everyone gains 2 points 🌸';
    case 'shiftStarted':
      return `The tide is shifting. ${n(e.shifterId)} ${v(e.shifterId, 'hold', 'holds')} the Tide cards`;
    case 'tideShift':
      return 'The tide has shifted…';
    case 'echoesDrifted':
      return 'The Echoes drift across the world';
    case 'thornsWithered':
      return null;
    case 'missionWhisper':
      return 'Someone has quietly completed their secret mission…';
    case 'missionComplete':
      return 'Your secret mission is complete! +3 points at the end';
    case 'guessResult':
      return e.correct ? 'You read the tide correctly: +2 points' : 'Your guess was wrong. The tide keeps its secret';
    case 'hoardPenalty':
      return `The roots grow greedy: −${e.points} point`;
    case 'tradeOffered':
      return e.trade.to === me ? `${n(e.trade.from)} offers you a trade` : null;
    case 'tradeResolved':
      return e.accepted ? `Trade done between ${n(e.from)} and ${n(e.to)}` : e.from === me ? `${n(e.to)} turned down your trade` : null;
    case 'worldSilent':
      return 'The Heart has gone dark. The world falls silent.';
    case 'chapterStarted':
      return `Chapter ${e.chapter} begins`;
    default:
      return null;
  }
}
