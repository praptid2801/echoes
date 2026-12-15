/**
 * Connection to the game server. One store per device; the server is the only source
 * of truth, so the client just mirrors the latest views it was sent.
 */
import { Client, type Room } from '@colyseus/sdk';
import { create } from 'zustand';
import {
  C2S,
  ROOM_NAME,
  S2C,
  type Command,
  type GameEvent,
  type PrivateView,
  type PublicView,
  type SeatMsg,
} from '@tides/shared';

const endpoint = import.meta.env.DEV
  ? `${location.protocol}//${location.hostname}:2567`
  : location.origin;
const client = new Client(endpoint);

export type Role = 'host' | 'player';
export type ConnState = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'lost';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error' | 'good' | 'private';
}

interface Store {
  role: Role | null;
  conn: ConnState;
  pub: PublicView | null;
  priv: PrivateView | null;
  seat: SeatMsg | null;
  toasts: Toast[];
  /** recent events, newest last; components react to these for animation */
  events: (GameEvent & { seq: number })[];
  pending: Set<string>;
  error: string | null;
  /** server clock minus local clock, so countdowns match the server's deadlines */
  offset: number;
}

export const useGame = create<Store>(() => ({
  role: null,
  conn: 'idle',
  pub: null,
  priv: null,
  seat: null,
  toasts: [],
  events: [],
  pending: new Set(),
  error: null,
  offset: 0,
}));

/** Server-synchronised "now". */
export const serverNow = () => Date.now() + useGame.getState().offset;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let pingSentAt = 0;
function ping() {
  pingSentAt = Date.now();
  room?.send(C2S.ping);
}

let room: Room | null = null;
let seq = 0;
let toastId = 0;

export function toast(text: string, tone: Toast['tone'] = 'info', ms = 4200) {
  const t = { id: ++toastId, text, tone };
  useGame.setState((s) => ({ toasts: [...s.toasts.slice(-3), t] }));
  setTimeout(() => useGame.setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== t.id) })), ms);
}

const keyName = (role: Role, code: string) => `tides:${role}:${code}`;
export const lastRoom = () => localStorage.getItem('tides:last') ?? '';

function wire(r: Room, role: Role) {
  room = r;
  useGame.setState({ role, conn: 'online', error: null });
  r.onMessage(S2C.public, (pub: PublicView) => useGame.setState({ pub }));
  r.onMessage(S2C.private, (priv: PrivateView) => useGame.setState({ priv }));
  r.onMessage(S2C.seat, (seat: SeatMsg) => {
    useGame.setState({ seat });
    localStorage.setItem(keyName(seat.role, seat.roomCode), seat.key);
    localStorage.setItem('tides:last', seat.roomCode);
  });
  r.onMessage(S2C.events, (evs: GameEvent[]) =>
    useGame.setState((s) => ({ events: [...s.events, ...evs.map((e) => ({ ...e, seq: ++seq }))].slice(-60) })),
  );
  r.onMessage(S2C.error, (e: { message: string; commandId?: string }) => {
    if (e.commandId) clearPending(e.commandId);
    toast(e.message, 'error');
  });
  r.onMessage(S2C.ack, (a: { commandId: string }) => clearPending(a.commandId));
  r.onMessage(S2C.pong, (m: { t: number }) => {
    const now = Date.now();
    if (now - pingSentAt < 2000) useGame.setState({ offset: m.t - (pingSentAt + now) / 2 });
  });
  ping();
  if (pingTimer) clearInterval(pingTimer);
  pingTimer = setInterval(ping, 30_000);
  r.onDrop(() => useGame.setState({ conn: 'reconnecting' }));
  r.onReconnect(() => {
    useGame.setState({ conn: 'online' });
    toast('Reconnected', 'good', 2000);
  });
  r.onLeave(() => {
    room = null;
    useGame.setState({ conn: 'lost' });
  });
}

function clearPending(id: string) {
  useGame.setState((s) => {
    const pending = new Set(s.pending);
    pending.delete(id);
    return { pending };
  });
}

function niceError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/not found|no rooms|ZZZ|invalid room/i.test(msg)) return 'No game with that code. Check the code on the shared screen.';
  if (/fetch|network|ECONN|Failed/i.test(msg)) return 'Cannot reach the game server. Check your connection and try again.';
  return msg.replace(/^ServerError\s*\d*:?\s*/, '');
}

export async function hostGame(): Promise<void> {
  useGame.setState({ conn: 'connecting', error: null });
  try {
    wire(await client.create(ROOM_NAME, { role: 'host' }), 'host');
  } catch (e) {
    useGame.setState({ conn: 'idle', error: niceError(e) });
  }
}

/** Reopen a hosted room after a reload (the key proves this screen created it). */
export async function rehost(code: string): Promise<boolean> {
  const key = localStorage.getItem(keyName('host', code));
  if (!key) return false;
  try {
    wire(await client.joinById(code, { role: 'host', key }), 'host');
    return true;
  } catch {
    return false;
  }
}

export async function joinGame(rawCode: string, name: string): Promise<void> {
  const code = rawCode.trim().toUpperCase();
  useGame.setState({ conn: 'connecting', error: null });
  const key = localStorage.getItem(keyName('player', code)) ?? undefined;
  try {
    wire(await client.joinById(code, { role: 'player', name, key }), 'player');
  } catch (e) {
    // a stale key (seat gone, or the lobby forgot us): try once as a newcomer
    if (key) {
      localStorage.removeItem(keyName('player', code));
      try {
        wire(await client.joinById(code, { role: 'player', name }), 'player');
        return;
      } catch (e2) {
        e = e2;
      }
    }
    useGame.setState({ conn: 'idle', error: niceError(e) });
  }
}

/** Try to get back into the last game silently (page refresh). */
export async function resumePlayer(): Promise<boolean> {
  const code = lastRoom();
  const key = code && localStorage.getItem(keyName('player', code));
  if (!key) return false;
  try {
    wire(await client.joinById(code, { role: 'player', key }), 'player');
    return true;
  } catch {
    return false;
  }
}

export function leave() {
  const code = useGame.getState().seat?.roomCode;
  if (code) localStorage.removeItem(keyName('player', code));
  room?.leave(true);
  useGame.setState({ pub: null, priv: null, seat: null, conn: 'idle', role: null });
}

export function send(cmd: Command) {
  if (!room) return toast('Not connected', 'error');
  const id = crypto.randomUUID();
  useGame.setState((s) => ({ pending: new Set(s.pending).add(id) }));
  room.send(C2S.command, { id, cmd });
}

export function sendRaw(type: (typeof C2S)[keyof typeof C2S], payload?: unknown) {
  room?.send(type, payload);
}
