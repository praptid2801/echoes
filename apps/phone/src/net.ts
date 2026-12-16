/**
 * The phone's line to the table: join by code, keep the seat key so a reload or a dropped
 * connection returns you to your seat, send commands, and keep the latest views.
 */
import { Client, type Room } from '@colyseus/sdk';
import { C2S, ROOM_NAME, S2C, type AckMsg, type Command, type GameEvent, type PrivateView, type PublicView, type SeatMsg, type StandingMsg } from '@echoes/protocol';
import { DISCOVERIES } from '@echoes/rules';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

/** "1 Echo", "3 Echoes" */
export const echoes = (n: number) => `${n} ${n === 1 ? 'Echo' : 'Echoes'}`;
/** "a Riddle", "a Logic puzzle", "an Echo…" */
export const puzzleName = (name: string) => {
  const full = /^(Logic|Memory)$/.test(name) ? `${name} puzzle` : name;
  return `${/^[AEIOU]/.test(full) ? 'an' : 'a'} ${full}`;
};

export const endpoint = () =>
  import.meta.env.DEV ? `${location.protocol}//${location.hostname}:2570` : location.origin;

/** Where the big screen runs (it may embed this app when one person plays on a computer). */
export const screenOrigin = () => (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:5320` : location.origin);

/** Inside the big screen (one computer): tell it what this seat can do, so it can show it. */
export function toScreen(msg: { type: string; [k: string]: unknown }) {
  if (window.parent !== window) window.parent.postMessage(msg, screenOrigin());
}

/** a panel inside a big screen keeps its seat per browser tab, so two tabs are two players */
export const seats: Storage = new URLSearchParams(location.search).has('embed') ? sessionStorage : localStorage;
const seatKey = (code: string) => `echoes:seat:${code}`;

export interface TableState {
  status: 'idle' | 'joining' | 'in' | 'reconnecting' | 'error';
  error: string | null;
  code: string | null;
  playerId: string | null;
  pub: PublicView | null;
  priv: PrivateView | null;
  standing: string | null;
  /** short notices for this phone: your errors and things that happened to you */
  notes: { id: number; text: string; tone: 'info' | 'bad' | 'good' }[];
}

class Table {
  state: TableState = { status: 'idle', error: null, code: null, playerId: null, pub: null, priv: null, standing: null, notes: [] };
  private subs = new Set<() => void>();
  private room: Room | null = null;
  private client = new Client(endpoint());
  private noteId = 0;
  private leaving = false;

  subscribe = (f: () => void) => (this.subs.add(f), () => void this.subs.delete(f));
  get = () => this.state;
  private set(p: Partial<TableState>) {
    this.state = { ...this.state, ...p };
    this.subs.forEach((f) => f());
  }
  note(text: string, tone: 'info' | 'bad' | 'good' = 'info') {
    const id = ++this.noteId;
    this.set({ notes: [...this.state.notes.slice(-2), { id, text, tone }] });
    setTimeout(() => this.set({ notes: this.state.notes.filter((n) => n.id !== id) }), 4200);
  }

  /** Join with a name, or (no name) try to take back a seat saved on this phone. */
  async join(code: string, name?: string): Promise<boolean> {
    code = code.trim().toUpperCase();
    const key = seats.getItem(seatKey(code)) ?? undefined;
    if (!name && !key) return false;
    if (this.state.status === 'joining') return false; // one join at a time (StrictMode runs effects twice)
    this.set({ status: 'joining', error: null, code });
    try {
      this.attach(await this.client.joinById(code, { role: 'player', name, key }));
      return true;
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      // only forget the seat when the table says it is gone, never on a network hiccup
      const gone = /not found|invalid|expired|no rooms|4212|already started/i.test(msg);
      if (key && !name && gone) seats.removeItem(seatKey(code));
      if (key && !name && !gone) {
        this.set({ status: 'reconnecting' });
        return false;
      }
      this.set({ status: 'error', error: /not found|invalid/i.test(msg) ? 'No table with that code. Check the code on the big screen.' : msg });
      return false;
    }
  }

  private attach(room: Room) {
    this.room = room;
    room.onMessage(S2C.seat, (s: SeatMsg) => {
      if (s.role !== 'player') return;
      seats.setItem(seatKey(s.code), s.key);
      // inside the big screen (playing on one computer): tell it which Drifter is ours
      if (window.parent !== window) window.parent.postMessage({ type: 'echoes:seat', playerId: s.playerId }, screenOrigin());
      localStorage.setItem('echoes:lastCode', s.code);
      this.set({ status: 'in', playerId: s.playerId, code: s.code });
    });
    room.onMessage(S2C.pub, (pub: PublicView) => this.set({ pub }));
    room.onMessage(S2C.priv, (priv: PrivateView) => this.set({ priv }));
    room.onMessage(S2C.standing, (m: StandingMsg) => this.set({ standing: m.place }));
    room.onMessage(S2C.events, (events: GameEvent[]) => this.onEvents(events));
    room.onMessage(S2C.ack, (a: AckMsg) => !a.ok && a.error && this.note(a.error, 'bad'));
    room.onMessage(S2C.error, (e: { message: string }) => this.note(e.message, 'bad'));
    room.onMessage(S2C.steer, () => {});
    room.onLeave(() => {
      if (this.leaving || !this.state.code || this.room !== room) return;
      // the SDK already retried; take the seat back with the saved key, for as long as it takes
      this.room = null;
      this.set({ status: 'reconnecting' });
      void this.recover();
    });
  }

  private recovering = false;
  /**
   * Get back to the table after the connection dropped (a locked phone, a switch to the camera,
   * a weak network). Keeps trying while the page is open, and at once when it comes back to view.
   */
  async recover() {
    if (this.recovering || this.state.status === 'in' || !this.state.code) return;
    this.recovering = true;
    try {
      for (let i = 0; this.get().status !== 'in'; i++) {
        if (await this.join(this.state.code)) return;
        // a seat key that no longer works (the table closed): stop and show the join form
        if (!seats.getItem(seatKey(this.state.code))) return;
        this.set({ status: 'reconnecting' });
        await new Promise((r) => setTimeout(r, Math.min(3000, 600 * (i + 1))));
      }
    } finally {
      this.recovering = false;
    }
  }
  /** the page came back (screen unlocked, back from another app): reconnect straight away */
  wake() {
    if (this.state.status === 'reconnecting' || (this.state.status === 'error' && this.state.code && seats.getItem(seatKey(this.state.code)))) {
      this.set({ status: 'reconnecting' });
      void this.recover();
    }
  }

  private onEvents(events: GameEvent[]) {
    const me = this.state.playerId;
    for (const e of events) {
      if (e.kind === 'turnStarted') this.set({ standing: null });
      if (e.kind === 'turnStarted' && e.playerId === me) {
        this.note('Your turn!', 'good');
        navigator.vibrate?.(120);
      }
      if (e.kind === 'stole' && e.targetId === me) this.note(`Someone took ${echoes(e.amount)} from you`, 'bad');
      if (e.kind === 'puzzleResolved' && e.playerId === me) this.note(e.solved ? `Solved! +${echoes(e.echoes)}` : 'Not this time.', e.solved ? 'good' : 'bad');
      if (e.kind === 'tradeOffered' && e.trade.to === me) {
        this.note(`${this.nameOf(e.trade.from)} offers you a trade (see Trade)`, 'info');
        navigator.vibrate?.(80);
      }
      if (e.kind === 'tradeResolved' && e.from === me) this.note(`${this.nameOf(e.to)} ${e.accepted ? 'accepted' : 'declined'} your trade`, e.accepted ? 'good' : 'info');
      if (e.kind === 'tradeResolved' && e.to === me && e.accepted) this.note('Trade done', 'good');
      if (e.kind === 'guessResult' && e.playerId === me) this.note(e.correct ? 'You read the Tide right! Points for you.' : 'Not that rule.', e.correct ? 'good' : 'bad');
      if (e.kind === 'missionComplete' && e.playerId === me) this.note('Your secret mission is complete!', 'good');
      if (e.kind === 'discovery' && e.playerId === me) {
        const d = DISCOVERIES.find((x) => x.id === e.effect);
        const text = e.effect === 'carving' ? (e.detail === 'shown' ? 'A carving reveals one of the secret Tide rules to you.' : 'The carving is worn blank. +1 Echo.') : d?.text;
        this.note(`${d?.name ?? 'Discovery'}: ${text ?? ''}`, 'info');
      }
    }
  }

  private nameOf(id: string) {
    return this.state.pub?.players.find((p) => p.id === id)?.name ?? 'Someone';
  }

  send(cmd: Command) {
    this.room?.send(C2S.cmd, { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, cmd });
  }
  private lastSteer = { x: 0, y: 0, at: 0 };
  /**
   * Steering, at most about 10 times a second (and at once when the stick changes a lot or lets
   * go): the server drops a phone that floods it, which froze controllers mid-game.
   */
  steer(x: number, y: number) {
    const now = performance.now();
    const l = this.lastSteer;
    const stop = x === 0 && y === 0;
    const changed = Math.hypot(x - l.x, y - l.y) > 0.35;
    if (stop ? l.x === 0 && l.y === 0 && now - l.at < 500 : now - l.at < (changed ? 60 : 110)) return;
    this.lastSteer = { x, y, at: now };
    this.room?.send(C2S.steer, { x, y });
  }
  pick(character: string | null) {
    this.room?.send(C2S.pick, { character });
  }
  start() {
    this.room?.send(C2S.start);
  }
}

export const table = new Table();
if (import.meta.env.DEV) Object.assign(window, { __table: table });

export function useTable(): TableState {
  return useSyncExternalStore(table.subscribe, table.get);
}

/** A clock that ticks once a second, for countdowns. */
export function useNow(ms = 500) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function useLatest<T>(v: T) {
  const r = useRef(v);
  r.current = v;
  return useMemo(() => r, []);
}
