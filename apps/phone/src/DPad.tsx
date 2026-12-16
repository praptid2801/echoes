/**
 * Arrow buttons, like a game pad's D-pad: hold ↑ and your Drifter walks up the big screen.
 * Two arrows at once (two thumbs, or sliding across) walk diagonally. Steering is sent about
 * 20 times a second while held, and a stop when every arrow is let go.
 */
import { useEffect, useRef, useState } from 'react';

type Dir = 'up' | 'down' | 'left' | 'right';
const VEC: Record<Dir, [number, number]> = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
const ARROW: Record<Dir, string> = { up: '▲', down: '▼', left: '◀', right: '▶' };

export function DPad({ onSteer, disabled }: { onSteer: (x: number, y: number) => void; disabled?: boolean }) {
  // which arrow each finger is on
  const fingers = useRef(new Map<number, Dir>());
  const [held, setHeld] = useState<Set<Dir>>(new Set());
  const heldRef = useRef(held);
  heldRef.current = held;

  const vec = () => {
    let x = 0;
    let y = 0;
    for (const d of heldRef.current) {
      x += VEC[d][0];
      y += VEC[d][1];
    }
    const l = Math.hypot(x, y);
    return l ? ([x / l, y / l] as const) : null;
  };
  const sync = () => {
    const next = new Set(fingers.current.values());
    heldRef.current = next;
    setHeld(next);
    const v = vec();
    if (v) onSteer(...v);
    else onSteer(0, 0);
  };

  useEffect(() => {
    const id = setInterval(() => {
      const v = vec();
      if (v) onSteer(...v);
    }, 50);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onSteer]);
  useEffect(() => {
    if (!disabled) return;
    fingers.current.clear();
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  // the arrow under a finger, so sliding from one arrow to the next just works
  const dirAt = (x: number, y: number): Dir | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-dir]') as HTMLElement | null;
    return (el?.dataset.dir as Dir) ?? null;
  };
  const press = (e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* not a live pointer: fine, the arrow still works */
    }
    const d = dirAt(e.clientX, e.clientY);
    if (d) {
      fingers.current.set(e.pointerId, d);
      navigator.vibrate?.(8);
    }
    sync();
  };
  const slide = (e: React.PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return;
    const d = dirAt(e.clientX, e.clientY);
    if (d && d !== fingers.current.get(e.pointerId)) {
      fingers.current.set(e.pointerId, d);
      sync();
    }
  };
  const lift = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    sync();
  };

  return (
    <div
      className={`dpad${disabled ? ' off' : ''}`}
      onPointerDown={press}
      onPointerMove={slide}
      onPointerUp={lift}
      onPointerCancel={lift}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Walk"
    >
      {(['up', 'left', 'right', 'down'] as Dir[]).map((d) => (
        <span key={d} data-dir={d} className={`arrow ${d}${held.has(d) ? ' on' : ''}`} aria-label={d}>
          {ARROW[d]}
        </span>
      ))}
      <span className="hub" />
    </div>
  );
}
