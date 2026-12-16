/**
 * What the places look like in the world, as in a game:
 *  - an Echo waiting at a place is the owner's glowing orb, floating, bobbing and pulsing
 *  - a place you can walk to this turn: ONE crisp gold ring on the ground with ripples and a
 *    thin column of light (only during a turn, only for that player's options)
 *  - a grey (harvested) place: a dark ashen patch with a cold grey ring and ash drifting up,
 *    so it reads as "restore me"
 *  - every other place: nothing, so the painting stays calm
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { normalAt, unproject, type ZoneData } from '../diorama/zone';
import type { ZoneDef } from '../zones/types';
import { ECHO_ORB } from './elements';
import { softDisc } from './textures';

const loader = new THREE.TextureLoader();
let orbTex: THREE.Texture | null = null;
const orbTexture = () => {
  if (!orbTex) {
    orbTex = loader.load(ECHO_ORB);
    orbTex.colorSpace = THREE.SRGBColorSpace;
  }
  return orbTex;
};

/** A thin bright ring (for ripples), drawn once. */
function ringTexture(colour: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 70, 128, 128, 126);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.72, colour);
  grad.addColorStop(0.8, '#ffffff');
  grad.addColorStop(0.88, colour);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A soft vertical shaft of light, brightest at the ground. */
function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const up = g.createLinearGradient(0, 256, 0, 0);
  up.addColorStop(0, 'rgba(255,224,150,1)');
  up.addColorStop(0.35, 'rgba(255,214,130,0.45)');
  up.addColorStop(1, 'rgba(255,214,130,0)');
  g.fillStyle = up;
  g.fillRect(0, 0, 64, 256);
  // soft sides
  g.globalCompositeOperation = 'destination-in';
  const side = g.createLinearGradient(0, 0, 64, 0);
  side.addColorStop(0, 'rgba(0,0,0,0)');
  side.addColorStop(0.5, 'rgba(0,0,0,1)');
  side.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = side;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** the group a spot's meshes live in */
const pool_parent = (r: { pool?: THREE.Mesh }) => r.pool?.parent ?? null;

interface Spot {
  id: string;
  p: THREE.Vector3;
  q: THREE.Quaternion;
  size: number;
  phase: number;
}

export function Beacons({
  zone,
  def,
  lit,
  echo,
  grey,
  here,
}: {
  zone: ZoneData;
  def: ZoneDef;
  /** places you can walk to this turn */
  lit: Set<string>;
  /** places where an Echo is waiting */
  echo: React.RefObject<Set<string>>;
  /** the glowing place the walking Drifter stands on now */
  here?: React.RefObject<string | null>;
  /** harvested places */
  grey: React.RefObject<Set<string>>;
}) {
  const tex = useMemo(
    () => ({
      pool: softDisc('#ffd77a', 0.95),
      smoke: softDisc('#1d1a24', 0.95),
      greyRing: ringTexture('#c9c3d6'),
      ash: softDisc('#d8d2e4', 0.6),
      ring: ringTexture('#ffc94d'),
      halo: softDisc('#fff4cf', 1),
      spark: softDisc('#ffffff', 0.5),
      orb: orbTexture(),
      beam: beamTexture(),
    }),
    [],
  );
  const spots = useMemo<Spot[]>(
    () =>
      [...Object.entries(def.places), ...Object.entries(def.exits).map(([k, px]) => [`exit:${k}`, px] as const)].map(([id, [x, y]], i) => {
        const p = unproject(zone, x, y);
        const n = normalAt(zone, x, y);
        // lie flat on the painted ground (normals from depth are noisy, so lean towards up)
        n.lerp(new THREE.Vector3(0, 1, 0), 0.6).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        return { id, p, q, size: def.drifterHeight * Math.max(1.05, p.length() * 0.055), phase: i * 1.37 };
      }),
    [zone, def],
  );
  // one ref bag per spot, filled by the JSX below
  const refs = useRef<
    {
      pool?: THREE.Mesh;
      ripples: (THREE.Mesh | null)[];
      beam?: THREE.Sprite;
      orb?: THREE.Group;
      orbSprite?: THREE.Sprite;
      orbGlow?: THREE.Sprite;
      halo?: THREE.Sprite;
      sparks: (THREE.Sprite | null)[];
      greyRing?: THREE.Mesh;
      aura?: THREE.Sprite;
      ash: (THREE.Sprite | null)[];
    }[]
  >([]);
  spots.forEach((_, i) => (refs.current[i] ??= { ripples: [], sparks: [], ash: [] }));

  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime;
    spots.forEach((s, i) => {
      const r = refs.current[i];
      // places right in front of the lens are drawn smaller, so they never flood the view
      const near = THREE.MathUtils.clamp(s.p.distanceTo(camera.position) / 16, 0.4, 1);
      const group = pool_parent(r);
      const isLit = lit.has(s.id);
      // where you can play is drawn larger, and larger still while you stand on it
      const standing = isLit && here?.current === s.id;
      if (group) group.scale.setScalar(near * (standing ? 1.6 + 0.1 * Math.sin(t * 6) : isLit ? 1.3 : 1));
      const hasEcho = echo.current.has(s.id);
      const isGrey = grey.current.has(s.id);
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + s.phase);

      // the ground: a pool of light where you can go, smoke where it was harvested
      const pool = r.pool;
      if (pool) {
        const m = pool.material as THREE.MeshBasicMaterial;
        pool.visible = isLit || isGrey;
        if (isLit) {
          m.map = tex.pool;
          m.opacity = 0.8 + 0.2 * pulse;
          pool.scale.setScalar(1.35 + 0.08 * pulse);
          m.blending = THREE.AdditiveBlending;
        } else if (isGrey) {
          m.map = tex.smoke;
          m.opacity = 0.9;
          pool.scale.setScalar(1.7);
          m.blending = THREE.NormalBlending;
        }
        m.needsUpdate = true;
      }
      // rings rippling outward from a place you can reach
      r.ripples.forEach((rp, k) => {
        if (!rp) return;
        rp.visible = isLit;
        if (!isLit) return;
        const f = (t * 0.55 + k / r.ripples.length + s.phase * 0.1) % 1;
        // the first ring stays put (the target), the others ripple out from it
        if (k === 0) {
          rp.scale.setScalar(1.05);
          (rp.material as THREE.MeshBasicMaterial).opacity = 1;
          return;
        }
        rp.scale.setScalar(1.05 + f * 0.6);
        (rp.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.8;
      });
      // the column of light, and a glow standing over the whole spot (reads from any angle)
      if (r.beam) {
        const m = r.beam.material as THREE.SpriteMaterial;
        m.opacity = THREE.MathUtils.damp(m.opacity, isLit ? 0.6 + 0.2 * pulse : 0, 6, dt);
        r.beam.visible = m.opacity > 0.01;
      }
      // a soft glow standing over the reachable spot, so it reads from any angle
      if (r.aura) {
        const m = r.aura.material as THREE.SpriteMaterial;
        m.opacity = THREE.MathUtils.damp(m.opacity, isLit ? 0.4 + 0.2 * pulse : 0, 6, dt);
        r.aura.visible = m.opacity > 0.01;
        r.aura.scale.set(s.size * 1.1, s.size * 0.7, 1);
      }
      // a grey place: a cold ring and ash drifting up from it
      if (r.greyRing) {
        r.greyRing.visible = isGrey && !isLit;
        (r.greyRing.material as THREE.MeshBasicMaterial).opacity = 0.75 + 0.25 * Math.sin(t * 1.2 + s.phase);
      }
      r.ash.forEach((a, k) => {
        if (!a) return;
        a.visible = isGrey;
        if (!isGrey) return;
        const f = (t * 0.18 + k / r.ash.length + s.phase * 0.07) % 1;
        const ang = k * 2.4 + s.phase;
        a.position.set(Math.cos(ang) * s.size * 0.3, f * def.drifterHeight * 1.1, Math.sin(ang) * s.size * 0.2);
        (a.material as THREE.SpriteMaterial).opacity = Math.sin(f * Math.PI) * 0.7;
      });
      // the Echo orb floats above its place, bobbing, turning slowly and breathing light
      if (r.orb) {
        r.orb.visible = hasEcho;
        if (hasEcho) {
          r.orb.position.y = def.drifterHeight * (0.55 + 0.08 * Math.sin(t * 1.4 + s.phase));
          const k = 0.5 + 0.5 * Math.sin(t * 2 + s.phase);
          if (r.orbSprite) (r.orbSprite.material as THREE.SpriteMaterial).rotation = t * 0.25 + s.phase;
          if (r.orbGlow) {
            (r.orbGlow.material as THREE.SpriteMaterial).opacity = 0;
            (r.orbGlow.material as THREE.SpriteMaterial).rotation = -t * 0.4;
          }
          if (r.halo) {
            r.halo.scale.setScalar(s.size * (0.36 + 0.06 * k));
            (r.halo.material as THREE.SpriteMaterial).opacity = 0.08 + 0.06 * k;
          }
          r.sparks.forEach((sp, k2) => {
            if (!sp) return;
            const a = t * (0.9 + k2 * 0.13) + (k2 * Math.PI * 2) / r.sparks.length;
            const rad = s.size * 0.2;
            sp.position.set(Math.cos(a) * rad, Math.sin(a * 1.7 + k2) * rad * 0.45, Math.sin(a) * rad * 0.6);
            (sp.material as THREE.SpriteMaterial).opacity = 0.25 + 0.25 * Math.sin(t * 5 + k2 * 2);
          });
        }
      }
    });
  });

  return (
    <>
      {spots.map((s, i) => (
        <group key={s.id} position={s.p}>
          {/* ground: pool / smoke / shimmer */}
          <mesh ref={(m) => void (refs.current[i].pool = m!)} quaternion={s.q} position-y={0.04} renderOrder={4}>
            <planeGeometry args={[s.size, s.size]} />
            <meshBasicMaterial map={tex.pool} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
          <sprite ref={(sp) => void (refs.current[i].aura = sp!)} position-y={def.drifterHeight * 0.2} renderOrder={5} visible={false}>
            <spriteMaterial map={tex.pool} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
          {/* a grey place's cold ring and drifting ash */}
          <mesh ref={(m) => void (refs.current[i].greyRing = m!)} quaternion={s.q} position-y={0.05} renderOrder={5} scale={1.35} visible={false}>
            <planeGeometry args={[s.size, s.size]} />
            <meshBasicMaterial map={tex.greyRing} transparent depthWrite={false} toneMapped={false} />
          </mesh>
          {[0, 1, 2, 3, 4].map((k) => (
            <sprite key={k} ref={(sp) => void (refs.current[i].ash[k] = sp)} renderOrder={6} scale={s.size * 0.08} visible={false}>
              <spriteMaterial map={tex.ash} transparent depthWrite={false} toneMapped={false} />
            </sprite>
          ))}
          {[0, 1, 2].map((k) => (
            <mesh key={k} ref={(m) => void (refs.current[i].ripples[k] = m)} quaternion={s.q} position-y={0.06} renderOrder={5} visible={false}>
              <planeGeometry args={[s.size, s.size]} />
              <meshBasicMaterial map={tex.ring} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </mesh>
          ))}
          <sprite
            ref={(sp) => void (refs.current[i].beam = sp!)}
            position-y={def.drifterHeight * 1.2}
            scale={[s.size * 0.35, def.drifterHeight * 2.4, 1]}
            renderOrder={6}
            visible={false}
          >
            <spriteMaterial map={tex.beam} transparent opacity={0} depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
          {/* the Echo */}
          <group ref={(g) => void (refs.current[i].orb = g!)} visible={false}>
            <sprite ref={(sp) => void (refs.current[i].halo = sp!)} renderOrder={7} scale={s.size * 0.5}>
              <spriteMaterial map={tex.halo} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </sprite>
            <sprite ref={(sp) => void (refs.current[i].orbSprite = sp!)} renderOrder={8} scale={s.size * 0.24}>
              <spriteMaterial map={tex.orb} transparent depthWrite={false} toneMapped={false} />
            </sprite>
            <sprite ref={(sp) => void (refs.current[i].orbGlow = sp!)} renderOrder={9} scale={s.size * 0.27}>
              <spriteMaterial map={tex.orb} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </sprite>
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <sprite key={k} ref={(sp) => void (refs.current[i].sparks[k] = sp)} renderOrder={10} scale={s.size * 0.035}>
                <spriteMaterial map={tex.spark} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
              </sprite>
            ))}
          </group>
        </group>
      ))}
    </>
  );
}
