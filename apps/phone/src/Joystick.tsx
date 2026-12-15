/**
 * A thumb joystick. Sends steering about 20 times a second while held and "released" on let-go.
 * Directions are screen-relative: push up and your Drifter walks up the big screen.
 */
import { useEffect, useRef, useState } from 'react';

export function Joystick({ onSteer, disabled }: { onSteer: (x: number, y: number) => void; disabled?: boolean }) {
  const pad = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const vec = useRef({ x: 0, y: 0 });
  const held = useRef(false);

  useEffect(() => {
    const id = setInterval(() => held.current && onSteer(vec.current.x, vec.current.y), 50);
    return () => clearInterval(id);
  }, [onSteer]);

  const move = (e: React.PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    const rad = r.width / 2;
    let x = (e.clientX - (r.left + rad)) / rad;
    let y = (e.clientY - (r.top + rad)) / rad;
    const len = Math.hypot(x, y);
    if (len > 1) [x, y] = [x / len, y / len];
    // a small dead zone so a resting thumb doesn't wander
    const k = len < 0.15 ? 0 : 1;
    vec.current = { x: x * k, y: -y * k };
    setKnob({ x, y });
  };
  const end = () => {
    held.current = false;
    vec.current = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
    onSteer(0, 0);
  };

  return (
    <div
      ref={pad}
      className={`joystick${disabled ? ' off' : ''}`}
      onPointerDown={(e) => {
        if (disabled) return;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        held.current = true;
        move(e);
      }}
      onPointerMove={(e) => held.current && move(e)}
      onPointerUp={end}
      onPointerCancel={end}
      aria-label="Walk"
    >
      <div className="ring" />
      <div className="knob" style={{ transform: `translate(${knob.x * 38}%, ${knob.y * 38}%)` }} />
    </div>
  );
}
