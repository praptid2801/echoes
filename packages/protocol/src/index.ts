/**
 * The wire between the room server, the shared screen and the phones.
 *
 * Nothing is synced automatically: the server sends the public view to everyone, each phone its
 * own private view, and events only to their audience. The screen is the only client that walks
 * Drifters (it holds the painted routes); the server owns every rule.
 *
 *   phone joystick ─steer→ server ─steer→ screen (walks the active Drifter)
 *   screen ─standing→ server ─standing→ active phone ("Stop here: Lily Pond")
 *   phone ─cmd {move}→ server (rules engine validates) ─events→ everyone
 */
import type { CharacterId, Command, GameEvent, PrivateView, PublicView } from '@echoes/rules';

export const ROOM_NAME = 'echoes';

/** client → server */
export const C2S = {
  /** phone: pick (or drop, with null) a character in the lobby */
  pick: 'pick',
  /** screen or any phone: start the chapter when everyone is ready */
  start: 'start',
  /** phone: a rules command, with an id so a double-tap or resend is applied once */
  cmd: 'cmd',
  /** phone: joystick, about 20 per second while held; {x:0,y:0} on release */
  steer: 'steer',
  /** screen: where the active Drifter is standing now (a place id), or null while walking */
  standing: 'standing',
  /** screen: add or remove a computer player (practice) */
  addBot: 'addBot',
  removeBot: 'removeBot',
  /** screen: next chapter after the results */
  continue: 'continue',
} as const;

/** server → client */
export const S2C = {
  seat: 'seat',
  pub: 'pub',
  priv: 'priv',
  events: 'events',
  steer: 'steer',
  standing: 'standing',
  /** screen only: where the active player may walk this turn (moves are public), to light the rings */
  reach: 'reach',
  /** screen only, development: the addresses phones on this network can reach */
  lan: 'lan',
  ack: 'ack',
  error: 'error',
} as const;

export type JoinOptions =
  | { role: 'screen'; key?: string }
  /** a world view for a player somewhere else (online play): public information only, any number */
  | { role: 'viewer'; key?: undefined }
  | { role: 'player'; name?: string; key?: string };

/** Your seat. Keep `key` (localStorage) to get the same seat back after a reload. */
export type SeatMsg =
  | { role: 'screen'; code: string; key: string }
  | { role: 'viewer'; code: string }
  | { role: 'player'; code: string; key: string; playerId: string };

export interface SteerMsg {
  x: number;
  y: number;
}
export interface SteerRelay extends SteerMsg {
  playerId: string;
}
export interface StandingMsg {
  playerId: string;
  place: string | null;
}
export interface ReachMsg {
  playerId: string;
  places: string[];
}
export interface CmdMsg {
  id: string;
  cmd: Command;
}
export interface AckMsg {
  id: string;
  ok: boolean;
  error?: string;
}
export type { PublicView, PrivateView, GameEvent, CharacterId, Command };

// ───────────────────────────── validation (never trust a client) ─────────────────────────────

const str = (v: unknown, max = 64): string | null => (typeof v === 'string' && v.length <= max ? v : null);
const int = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null;

/** A display name: printable, trimmed, 1–16 characters. */
export function cleanName(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
}

/** Joystick input, clamped to the unit circle; anything odd becomes "released". */
export function cleanSteer(v: unknown): SteerMsg {
  const o = v as Partial<SteerMsg> | null;
  let x = typeof o?.x === 'number' && Number.isFinite(o.x) ? o.x : 0;
  let y = typeof o?.y === 'number' && Number.isFinite(o.y) ? o.y : 0;
  const len = Math.hypot(x, y);
  if (len > 1) [x, y] = [x / len, y / len];
  return { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 };
}

/** Shape-checks a command message. Returns the message, or a plain-language error. */
export function parseCmd(raw: unknown): CmdMsg | string {
  const m = raw as { id?: unknown; cmd?: Record<string, unknown> } | null;
  const id = str(m?.id, 40);
  const c = m?.cmd;
  if (!id || !c || typeof c !== 'object') return 'Malformed command.';
  const bad = 'Malformed command.';
  switch (c.type) {
    case 'move':
      return str(c.to) ? { id, cmd: { type: 'move', to: c.to as string } } : bad;
    case 'harvest':
    case 'pass':
      return { id, cmd: { type: c.type } };
    case 'solve':
      return ['jumble', 'riddle', 'logic', 'memory', 'troop'].includes(c.puzzleType as string)
        ? { id, cmd: { type: 'solve', puzzleType: c.puzzleType as 'jumble' } }
        : bad;
    case 'restore':
    case 'block':
      return str(c.at) ? { id, cmd: { type: c.type, at: c.at as string } } : bad;
    case 'steal':
      return str(c.targetId) ? { id, cmd: { type: 'steal', targetId: c.targetId as string } } : bad;
    case 'puzzleAnswer':
      return str(c.answer, 80) !== null ? { id, cmd: { type: 'puzzleAnswer', answer: c.answer as string } } : bad;
    case 'troopVote':
      return typeof c.yes === 'boolean' ? { id, cmd: { type: 'troopVote', yes: c.yes } } : bad;
    case 'offerTrade': {
      const give = int(c.give, 0, 99);
      const want = int(c.want, 0, 99);
      const to = str(c.to);
      if (give === null || want === null || !to) return bad;
      return { id, cmd: { type: 'offerTrade', to, give, want, note: (str(c.note, 120) ?? '').slice(0, 120) } };
    }
    case 'respondTrade':
      return str(c.tradeId) && typeof c.accept === 'boolean'
        ? { id, cmd: { type: 'respondTrade', tradeId: c.tradeId as string, accept: c.accept } }
        : bad;
    case 'cancelTrade':
      return str(c.tradeId) ? { id, cmd: { type: 'cancelTrade', tradeId: c.tradeId as string } } : bad;
    case 'guessRule': {
      const shift = int(c.shift, 0, 9);
      return shift !== null && str(c.ruleId) ? { id, cmd: { type: 'guessRule', shift, ruleId: c.ruleId as string } } : bad;
    }
    case 'chooseTide':
      return str(c.ruleId) ? { id, cmd: { type: 'chooseTide', ruleId: c.ruleId as string } } : bad;
    case 'chat': {
      const text = str(c.text, 200)?.trim();
      return text ? { id, cmd: { type: 'chat', text } } : bad;
    }
    default:
      return 'Unknown command.';
  }
}
