/**
 * Playing on this computer: the phone controller lives in a side panel, so one person can play
 * with computer players and no phone. The panel is the real phone app (same seat, same rules).
 *
 * The panel can be closed: the world then fills the screen and the game is played from it
 * (arrow keys, action keys or the on-screen action bar, with the help card explaining each
 * step). The panel tells the screen what it can do and when it needs you (a puzzle, a Tide
 * Shift, a trade offer, choosing a target), and opens by itself for those moments.
 *
 *   panel → screen: echoes:seat, echoes:tip, echoes:actions, echoes:attention
 *   screen → panel: echoes:move, echoes:act
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';

export const phoneOrigin = () => (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:5321` : location.origin);

export interface Tip {
  title: string;
  lines: string[];
}
export interface OfferedAction {
  act: string;
  label: string;
  hint: string;
  ok: boolean;
}
export interface SoloState {
  playerId: string | null;
  tip: Tip | null;
  actions: OfferedAction[] | null;
  /** the panel asks to be open (by source: 'table', 'pick') */
  attention: Record<string, boolean>;
  /** the player chose to open (true) or close (false) it; null: follow what the game needs */
  userOpen: boolean | null;
}

const store = {
  state: { playerId: null, tip: null, actions: null, attention: {}, userOpen: null } as SoloState,
  subs: new Set<() => void>(),
  frame: null as HTMLIFrameElement | null,
  set(patch: Partial<SoloState>) {
    this.state = { ...this.state, ...patch };
    this.subs.forEach((f) => f());
  },
};
const subscribe = (f: () => void) => (store.subs.add(f), () => void store.subs.delete(f));
export const useSolo = () => useSyncExternalStore(subscribe, () => store.state);
export const useLocalPlayer = () => useSyncExternalStore(subscribe, () => store.state.playerId);
export const localPlayerId = () => store.state.playerId;
export const needsPanel = (s: SoloState) => Object.values(s.attention).some(Boolean);
export const setPanelOpen = (open: boolean | null) => store.set({ userOpen: open });

const post = (msg: object) => store.frame?.contentWindow?.postMessage(msg, phoneOrigin());
/** Ask the panel to move there (it sends the move; the rules decide). */
export const askMove = (place: string) => post({ type: 'echoes:move', to: place });
/** Press one of the panel's action buttons (harvest, solve, restore, steal, block, pass). */
export const askAct = (act: string) => post({ type: 'echoes:act', act });

export function SoloPanel({ code, name, open }: { code: string; name: string; open: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    store.frame = frame.current;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== phoneOrigin() || e.source !== frame.current?.contentWindow) return;
      const m = e.data as { type?: string; [k: string]: unknown };
      if (m?.type === 'echoes:seat' && typeof m.playerId === 'string') store.set({ playerId: m.playerId });
      if (m?.type === 'echoes:tip') store.set({ tip: (m.tip as Tip | null) ?? null });
      if (m?.type === 'echoes:actions') store.set({ actions: (m.actions as OfferedAction[] | null) ?? null });
      if (m?.type === 'echoes:attention') {
        const source = typeof m.source === 'string' ? m.source : 'table';
        const on = !!m.on;
        if (!!store.state.attention[source] !== on) {
          // a new need opens the panel even if it was closed; afterwards it closes again
          store.set({ attention: { ...store.state.attention, [source]: on }, ...(on ? { userOpen: null } : {}) });
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener('message', onMsg);
      store.frame = null;
    };
  }, []);
  const src = `${phoneOrigin()}/play/?code=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}&embed=1`;
  return (
    <aside className={`solo-panel${open ? ' open' : ''}`} aria-hidden={!open}>
      <iframe ref={frame} src={src} title="Your controls" allow="vibrate" />
    </aside>
  );
}
