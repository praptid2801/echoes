/**
 * Life moving in the realms, so the paintings never feel still:
 *  - forest and Heart: fireflies that wander, blink and glow
 *  - ocean: schools of small glowing fish swimming in loops, and streams of bubbles rising
 * Everything is a sprite with additive light, drawn in code (no extra art), and kept small
 * and in the middle distance so it never covers the painting or the Drifters.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { unproject, type ZoneData } from '../diorama/zone';
import type { ZoneDef } from '../zones/types';
import { softDisc } from './textures';

/** A little fish, drawn once: a glowing body and tail, facing right. */
function fishTexture(body: string, glow: string) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  // soft glow around the fish (a gradient, so no dark fringe)
  const halo = g.createRadialGradient(68, 32, 4, 68, 32, 46);
  halo.addColorStop(0, glow + 'aa');
  halo.addColorStop(1, glow + '00');
  g.fillStyle = halo;
  g.fillRect(0, 0, 128, 64);
  const grad = g.createLinearGradient(20, 0, 110, 0);
  grad.addColorStop(0, glow);
  grad.addColorStop(1, body);
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(72, 32, 30, 11, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(46, 32);
  g.lineTo(22, 18);
  g.lineTo(28, 32);
  g.lineTo(22, 46);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(20,30,60,0.85)';
  g.beginPath();
  g.arc(92, 29, 2.6, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const rand = (seed: number) => {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};

/** A point in front of the painting, a fraction of the way to the painted surface. */
function midPoint(zone: ZoneData, r: () => number, band: [number, number], depth: [number, number], max = 24) {
  const v = unproject(zone, zone.width * (0.08 + r() * 0.84), zone.height * (band[0] + r() * (band[1] - band[0])));
  const d = v.length();
  return v.multiplyScalar(Math.min(depth[0] + r() * (depth[1] - depth[0]), max / d));
}

function Fireflies({ zone, def, count }: { zone: ZoneData; def: ZoneDef; count: number }) {
  const tex = useMemo(() => softDisc(def.id === 'heart' ? '#ffc8f0' : '#e9ff9a'), [def.id]);
  const flies = useMemo(() => {
    const r = rand(def.id.length * 977 + 13);
    return Array.from({ length: count }, (_, i) => ({
      home: midPoint(zone, r, [0.35, 0.95], [0.3, 0.75], 18),
      phase: r() * 100,
      speed: 0.3 + r() * 0.5,
      size: 0.035 + r() * 0.03,
      i,
    }));
  }, [zone, def.id, count]);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flies.forEach((f, i) => {
      const s = refs.current[i];
      if (!s) return;
      const a = t * f.speed + f.phase;
      s.position.set(
        f.home.x + Math.sin(a) * 0.9 + Math.sin(a * 2.3) * 0.3,
        f.home.y + Math.sin(a * 1.3) * 0.5,
        f.home.z + Math.cos(a * 0.8) * 0.7,
      );
      // fireflies blink: mostly dim, then a bright flash
      const blink = Math.pow(0.5 + 0.5 * Math.sin(t * (1.2 + f.speed) + f.phase), 6);
      const d = s.position.distanceTo(f.home) + s.position.length();
      s.scale.setScalar(f.size * Math.max(1, d * 0.08) * (1 + blink * 0.8));
      (s.material as THREE.SpriteMaterial).opacity = 0.1 + 0.55 * blink;
    });
  });
  return (
    <>
      {flies.map((f, i) => (
        <sprite key={i} ref={(s) => void (refs.current[i] = s)} renderOrder={23}>
          <spriteMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </>
  );
}

function FishSchools({ zone, def, schools, perSchool }: { zone: ZoneData; def: ZoneDef; schools: number; perSchool: number }) {
  const textures = useMemo(
    () => [fishTexture('#ffd27a', '#ffb347'), fishTexture('#9ff3ff', '#4fd6ff'), fishTexture('#ffb3d9', '#ff79c6')],
    [],
  );
  const fish = useMemo(() => {
    const r = rand(def.id.length * 131 + 7);
    const out: { centre: THREE.Vector3; radius: number; speed: number; offset: THREE.Vector3; lag: number; size: number; tex: number }[] = [];
    for (let k = 0; k < schools; k++) {
      const centre = midPoint(zone, r, [0.3, 0.7], [0.3, 0.5], 16);
      const radius = 1.5 + r() * 2;
      const speed = (0.12 + r() * 0.1) * (r() > 0.5 ? 1 : -1);
      const tex = k % textures.length;
      for (let i = 0; i < perSchool; i++)
        out.push({
          centre,
          radius,
          speed,
          offset: new THREE.Vector3((r() - 0.5) * 0.9, (r() - 0.5) * 0.5, (r() - 0.5) * 0.9),
          lag: i * 0.06 + r() * 0.04,
          size: 0.035 + r() * 0.015,
          tex,
        });
    }
    return out;
  }, [zone, def.id, schools, perSchool, textures.length]);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  const prev = useMemo(() => fish.map(() => new THREE.Vector3()), [fish]);
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    fish.forEach((f, i) => {
      const s = refs.current[i];
      if (!s) return;
      const a = (t - f.lag * 8) * f.speed;
      s.position.set(
        f.centre.x + Math.cos(a) * f.radius + f.offset.x,
        f.centre.y + Math.sin(a * 2) * 0.4 + f.offset.y + Math.sin(t * 3 + i) * 0.04,
        f.centre.z + Math.sin(a) * f.radius * 0.5 + f.offset.z,
      );
      // face the way it swims (on screen), with a little tail wiggle
      const vx = s.position.clone().sub(prev[i]).dot(right);
      prev[i].copy(s.position);
      // the same size on screen wherever it swims: a small fish, never a blob near the lens
      const w = s.position.distanceTo(camera.position) * f.size;
      s.scale.set(vx < 0 ? -w : w, w * 0.5 * (1 + 0.06 * Math.sin(t * 9 + i)), 1);
      (s.material as THREE.SpriteMaterial).opacity = 0.9;
    });
  });
  return (
    <>
      {fish.map((f, i) => (
        <sprite key={i} ref={(s) => void (refs.current[i] = s)} renderOrder={23}>
          <spriteMaterial map={textures[f.tex]} transparent depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </>
  );
}

/** Streams of bubbles rising from the sea floor in a few places. */
function BubbleStreams({ zone, def, streams }: { zone: ZoneData; def: ZoneDef; streams: number }) {
  const tex = useMemo(() => softDisc('#ffffff', 0.6), []);
  const bubbles = useMemo(() => {
    const r = rand(def.id.length * 59 + 3);
    const out: { base: THREE.Vector3; phase: number; speed: number; size: number; wobble: number }[] = [];
    for (let k = 0; k < streams; k++) {
      const base = midPoint(zone, r, [0.75, 0.95], [0.35, 0.7], 20);
      for (let i = 0; i < 9; i++) out.push({ base, phase: r() * 6, speed: 0.6 + r() * 0.6, size: 0.04 + r() * 0.06, wobble: r() * 6 });
    }
    return out;
  }, [zone, def.id, streams]);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    bubbles.forEach((b, i) => {
      const s = refs.current[i];
      if (!s) return;
      const h = (t * b.speed + b.phase) % 6;
      s.position.set(b.base.x + Math.sin(t * 2.5 + b.wobble) * 0.12, b.base.y + h, b.base.z);
      const k = Math.max(1, s.position.length() * 0.06);
      s.scale.setScalar(b.size * k * (1 + h * 0.08));
      (s.material as THREE.SpriteMaterial).opacity = Math.min(1, h * 2) * Math.min(1, (6 - h) / 1.5) * 0.8;
    });
  });
  return (
    <>
      {bubbles.map((_, i) => (
        <sprite key={i} ref={(s) => void (refs.current[i] = s)} renderOrder={23}>
          <spriteMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </>
  );
}

export function Life({ zone, def }: { zone: ZoneData; def: ZoneDef }) {
  if (def.look?.bubbles)
    return (
      <>
        <FishSchools zone={zone} def={def} schools={3} perSchool={7} />
        <BubbleStreams zone={zone} def={def} streams={5} />
      </>
    );
  return <Fireflies zone={zone} def={def} count={def.id === 'heart' ? 5 : 8} />;
}
