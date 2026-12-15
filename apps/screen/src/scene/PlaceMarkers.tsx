/**
 * Places on the ground: a glowing landing ring where a Drifter can stop. Lit rings
 * (reachable this turn) pulse gold; the others are a faint shimmer. Names float above.
 */
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { placeDef } from '@echoes/world';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { normalAt, unproject, type ZoneData } from '../diorama/zone';
import type { ZoneDef } from '../zones/types';
import { softDisc } from './textures';

export function PlaceMarkers({
  zone,
  def,
  lit,
  labels,
}: {
  zone: ZoneData;
  def: ZoneDef;
  lit: Set<string>;
  labels: boolean;
}) {
  const ring = useMemo(() => softDisc('#ffd77a', 0.7), []);
  const faint = useMemo(() => softDisc('#e8f6ff', 0.7), []);
  const places = useMemo(
    () =>
      Object.entries(def.places).map(([id, [x, y]]) => {
        const p = unproject(zone, x, y);
        const n = normalAt(zone, x, y);
        // rings lie flat on the painted ground (ground normals from depth are noisy, so lean towards up)
        n.lerp(new THREE.Vector3(0, 1, 0), 0.6).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        return { id, p, q, size: def.drifterHeight * Math.max(1.05, p.length() * 0.055), name: placeDef(id)?.name ?? id };
      }),
    [zone, def],
  );
  const mats = useRef<THREE.MeshBasicMaterial[]>([]);
  useFrame(({ clock }) => {
    const k = 0.7 + 0.3 * Math.sin(clock.elapsedTime * 2.4);
    places.forEach((pl, i) => {
      const m = mats.current[i];
      if (m) m.opacity = lit.has(pl.id) ? 0.95 * k : 0.28;
    });
  });
  return (
    <>
      {places.map((pl, i) => (
        <group key={pl.id} position={pl.p}>
          <mesh quaternion={pl.q} position-y={0.04} renderOrder={4}>
            <planeGeometry args={[pl.size, pl.size]} />
            <meshBasicMaterial
              ref={(m) => void (mats.current[i] = m!)}
              map={lit.has(pl.id) ? ring : faint}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
          {labels && (
            <Html position={[0, def.drifterHeight * 1.45, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
              <div className={`place-label${lit.has(pl.id) ? ' lit' : ''}`}>{pl.name}</div>
            </Html>
          )}
        </group>
      ))}
    </>
  );
}
