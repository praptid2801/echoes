/**
 * A Drifter: the owner's character art standing in the painted world, facing the camera.
 * A soft halo and a coloured ring at the feet keep it easy to spot on a TV across a room.
 */
import { useFrame } from '@react-three/fiber';
import { use, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Walker } from '../diorama/walker';
import { artTexture, aspectOf, drifterArt } from './elements';
import { softDisc } from './textures';

export function Drifter({
  walker,
  character,
  height,
  colour,
}: {
  /** a Walker, or anything that stands somewhere */
  walker: Pick<Walker, 'position' | 'moving' | 'facing'>;
  character: string;
  height: number;
  colour: string;
}) {
  const tex = use(artTexture(drifterArt(character)));
  const aspect = aspectOf(tex);
  const root = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const halo = useMemo(() => softDisc('#ffffff'), []);
  const shadow = useMemo(() => softDisc('#000000'), []);
  const ring = useMemo(() => softDisc(colour, 0.62), [colour]);
  const t = useRef(0);

  useFrame(({ camera }, dt) => {
    t.current += dt;
    const g = root.current;
    g.position.copy(walker.position);
    // readability over realism: far Drifters are drawn a little larger (up to 1.7×)
    const k = Math.min(1.7, 1 + Math.max(0, g.position.distanceTo(camera.position) - 5) * 0.035);
    g.scale.setScalar(k);
    // stand upright, turned to face the camera (yaw only)
    const toCam = new THREE.Vector3().subVectors(camera.position, g.position);
    g.rotation.set(0, Math.atan2(toCam.x, toCam.z), 0);
    const b = body.current;
    const walk = walker.moving ? Math.abs(Math.sin(t.current * 8.5)) : 0;
    const breathe = Math.sin(t.current * 2) * 0.012;
    b.position.y = walk * height * 0.045;
    b.scale.set(walker.facing * (1 - breathe), 1 + breathe + walk * 0.02, 1);
    b.rotation.z = walker.moving ? Math.sin(t.current * 8.5) * 0.04 : 0;
  });

  const w = height * aspect;
  return (
    <group ref={root}>
      {/* contact shadow and player ring, flat on the ground */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.02} renderOrder={5}>
        <planeGeometry args={[w * 1.3, w * 0.75]} />
        <meshBasicMaterial map={shadow} transparent opacity={0.45} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} renderOrder={6}>
        <planeGeometry args={[height * 0.9, height * 0.9]} />
        <meshBasicMaterial map={ring} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <group ref={body}>
        <mesh position={[0, height / 2, -0.02]} renderOrder={7}>
          <planeGeometry args={[w * 1.6, height * 1.35]} />
          <meshBasicMaterial map={halo} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
        <mesh position={[0, height / 2, 0]} renderOrder={8}>
          <planeGeometry args={[w, height]} />
          <meshBasicMaterial map={tex} transparent alphaTest={0.35} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}
