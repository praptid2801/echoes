/**
 * The shared screen's line to the table. It creates the room (or, after a reload, takes its seat
 * back with the key kept in this tab) and keeps the public view. It never sees private views.
 */
import { Client, type Room } from '@colyseus/sdk';
import { C2S, ROOM_NAME, S2C, type GameEvent, type PublicView, type ReachMsg, type SeatMsg, type SteerRelay } from '@echoes/protocol';
import { useSyncExternalStore } from 'react';

export const endpoint = () => (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:2570` : location.origin);

export interface Feed {
  id: number;
  at: number;
  event: GameEvent;
}

export interface ScreenState {
  status: 'connecting' | 'in' | 'reconnecting' | 'error';
  /** 'viewer': this screen joined a friend's table from somewhere else (online play) */
  role: 'screen' | 'viewer';
  error: string | null;
  code: string | null;
  pub: PublicView | null;
  reach: ReachMsg | null;
  lan: string[];
  /** recent public events, newest last */
  feed: Feed[];
}

type Listener = (events: GameEvent[]) => void;

/** `?join=CODE`: this screen views a friend's table instead of opening its own */
export const viewCode = () => new URLSearchParams(location.search).get('join')?.trim().toUpperCase() || null;

class ScreenTable {
  state: ScreenState = { status: 'connecting', role: viewCode() ? 'viewer' : 'screen', error: null, code: null, pub: null, reach: null, lan: [], feed: [] };
  /** the active player's joystick, read every frame by the stage */
  steer = { x: 0, y: 0, at: 0, playerId: '' };
  /** where each Drifter stood before its last change of place */
  prevAt = new Map<string, string>();
  private subs = new Set<() => void>();
  private eventSubs = new Set<Listener>();
  private room: Room | null = null;
  private client = new Client(endpoint());
  private feedId = 0;
  private started = false;

  subscribe = (f: () => void) => (this.subs.add(f), () => void this.subs.delete(f));
  get = () => this.state;
  onEvents(f: Listener) {
    this.eventSubs.add(f);
    return () => void this.eventSubs.delete(f);
  }
  private set(p: Partial<ScreenState>) {
    this.state = { ...this.state, ...p };
    this.subs.forEach((f) => f());
  }

  async open() {
    if (this.started) return;
    this.started = true;
    const view = viewCode();
    if (view) return this.view(view);
    const saved = sessionStorage.getItem('echoes:screen');
    if (saved) {
      try {
        const { code, key } = JSON.parse(saved) as { code: string; key: string };
        this.attach(await this.client.joinById(code, { role: 'screen', key }));
        return;
      } catch {
        sessionStorage.removeItem('echoes:screen');
      }
    }
    await this.create();
  }

  async create() {
    try {
      this.room?.removeAllListeners();
      await this.room?.leave(true).catch(() => {});
      this.set({ status: 'connecting', pub: null, reach: null, feed: [] });
      this.attach(await this.client.create(ROOM_NAME, { role: 'screen' }));
    } catch (e) {
      this.set({ status: 'error', error: `Cannot reach the game server (${String((e as Error)?.message ?? e)}). Is it running?` });
    }
  }

  /** online play: a world view of a friend's table, with your own controls beside it */
  async view(code: string) {
    try {
      this.set({ status: 'connecting', role: 'viewer' });
      this.attach(await this.client.joinById(code, { role: 'viewer' }));
    } catch (e) {
      this.set({ status: 'error', error: `Could not join table ${code} (${String((e as Error)?.message ?? e)}). Check the link, or ask your friend for a new one.` });
    }
  }

  private attach(room: Room) {
    this.room = room;
    room.onMessage(S2C.seat, (s: SeatMsg) => {
      if (s.role === 'viewer') return this.set({ status: 'in', code: s.code, error: null });
      if (s.role !== 'screen') return;
      sessionStorage.setItem('echoes:screen', JSON.stringify({ code: s.code, key: s.key }));
      this.set({ status: 'in', code: s.code, error: null });
    });
    room.onMessage(S2C.pub, (pub: PublicView) => {
      // remember where each Drifter stood before, so a move can be walked from there
      for (const p of pub.players) {
        const before = this.state.pub?.players.find((o) => o.id === p.id)?.at;
        if (before && before !== p.at) this.prevAt.set(p.id, before);
      }
      this.set({ pub });
    });
    room.onMessage(S2C.reach, (reach: ReachMsg) => this.set({ reach }));
    room.onMessage(S2C.lan, (lan: string[]) => this.set({ lan }));
    room.onMessage(S2C.steer, (m: SteerRelay) => (this.steer = { ...m, at: performance.now() }));
    room.onMessage(S2C.events, (events: GameEvent[]) => {
      const now = Date.now();
      const feed = [...this.state.feed, ...events.map((event) => ({ id: ++this.feedId, at: now, event }))].slice(-40);
      this.set({ feed });
      this.eventSubs.forEach((f) => f(events));
    });
    room.onMessage(S2C.error, (e: { message: string }) => console.warn('[echoes]', e.message));
    room.onMessage(S2C.standing, () => {});
    room.onMessage(S2C.ack, () => {});
    room.onLeave(async (code) => {
      if (code === 1000) return;
      this.set({ status: 'reconnecting' });
      const view = viewCode();
      if (view) {
        for (let i = 0; i < 30; i++) {
          await new Promise((r) => setTimeout(r, Math.min(4000, 500 * (i + 1))));
          try {
            this.attach(await this.client.joinById(view, { role: 'viewer' }));
            return;
          } catch {
            /* keep trying */
          }
        }
      }
      const saved = sessionStorage.getItem('echoes:screen');
      for (let i = 0; i < 30 && saved; i++) {
        await new Promise((r) => setTimeout(r, Math.min(4000, 500 * (i + 1))));
        try {
          const { code: c, key } = JSON.parse(saved);
          this.attach(await this.client.joinById(c, { role: 'screen', key }));
          return;
        } catch {
          /* keep trying */
        }
      }
      this.set({ status: 'error', error: 'Lost the connection to the game server.' });
    });
  }

  send(type: string, msg?: unknown) {
    this.room?.send(type, msg);
  }
  standing(playerId: string, place: string | null) {
    this.send(C2S.standing, { playerId, place });
  }
}

export const screenTable = new ScreenTable();

export function useScreen(): ScreenState {
  return useSyncExternalStore(screenTable.subscribe, screenTable.get);
}
