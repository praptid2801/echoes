/**
 * Light and air on top of the painting: shafts of sun, motes drifting in the light,
 * and glowing crystals. All additive and subtle: the painting stays the star.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { unproject, type ZoneData } from '../diorama/zone';
import type { ZoneDef } from '../zones/types';
import { Life } from './Life';
import { softDisc } from './textures';

const raysFrag = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColour;
  uniform float uStrength;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main() {
    vec2 p = vUv - vec2(0.5, 0.92);           // the sun sits near the top of the quad
    float r = length(p);
    float a = atan(p.x, -p.y);                // 0 = straight down
    float shafts = noise(a * 22.0 + uTime * 0.05) * noise(a * 9.0 - uTime * 0.03 + 4.0);
    shafts = smoothstep(0.25, 0.85, shafts);
    float fade = smoothstep(0.95, 0.15, r) * smoothstep(0.0, 0.08, r);
    float cone = smoothstep(1.2, 0.2, abs(a - 0.35));   // lean towards the lower right
    gl_FragColor = vec4(uColour * shafts * fade * cone * 0.2 * uStrength, 1.0);
  }
`;
const raysVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

function SunRays({ zone, def }: { zone: ZoneData; def: ZoneDef }) {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColour: { value: new THREE.Color(def.look?.rayColour ?? '#ffe2a0') },
      uStrength: { value: def.look?.rays ?? 1 },
    }),
    [def],
  );
  const { position, size } = useMemo(() => {
    const [x, y] = def.sun!;
    const dir = unproject(zone, x, y).normalize();
    const dist = 26;
    const size = dist * 1.25;
    // centre the quad so the sun sits near its top edge
    const position = dir.multiplyScalar(dist).add(new THREE.Vector3(size * 0.1, -size * 0.42, 0));
    return { position, size };
  }, [zone, def]);
  useFrame((_, dt) => (uniforms.uTime.value += dt));
  return (
    <mesh position={position} renderOrder={20}>
      <planeGeometry args={[size, size]} />
      <shaderMaterial
        vertexShader={raysVert}
        fragmentShader={raysFrag}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

const motesVert = /* glsl */ `
  uniform float uTime;
  uniform float uScale;
  uniform float uRise;
  attribute float aSeed;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    if (uRise > 0.5) {
      // bubbles: rise steadily, wobble, and wrap back to the bottom
      float h = mod(uTime * (0.35 + aSeed * 0.45) + aSeed * 9.0, 6.0);
      p.y += h - 2.5;
      p.x += sin(uTime * 2.2 + aSeed * 30.0) * 0.08;
      vTwinkle = smoothstep(0.0, 0.6, h) * smoothstep(6.0, 5.0, h);
    } else {
      p.x += sin(uTime * 0.25 + aSeed * 6.28) * 0.6;
      p.y += sin(uTime * 0.18 + aSeed * 12.0) * 0.35 + mod(uTime * 0.08 + aSeed * 3.0, 3.0) - 1.5;
      p.z += cos(uTime * 0.21 + aSeed * 9.0) * 0.4;
      vTwinkle = 0.55 + 0.45 * sin(uTime * (1.5 + aSeed * 2.0) + aSeed * 40.0);
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // 3–7 cm motes of pollen and light, sized in metres, not pixels
    // never a blot: near the lens they stay small dots, not bokeh
    gl_PointSize = clamp((0.03 + aSeed * 0.04) * uScale / -mv.z, 1.5, 18.0);
    gl_Position = projectionMatrix * mv;
  }
`;
const motesFrag = /* glsl */ `
  uniform sampler2D uDisc;
  uniform vec3 uColour;
  varying float vTwinkle;
  void main() {
    float a = texture2D(uDisc, gl_PointCoord).a;
    gl_FragColor = vec4(uColour * a * vTwinkle * 0.9, 1.0);
  }
`;

function Motes({ zone, def, count = 30 }: { zone: ZoneData; def: ZoneDef; count?: number }) {
  const { geo, uniforms } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      // scatter in front of the painted surface, weighted towards the lower two thirds
      const px = Math.random() * zone.width;
      const py = zone.height * (0.15 + Math.random() * 0.8);
      unproject(zone, px, py, v);
      const d = v.length();
      const k = 0.25 + Math.random() * 0.7;
      v.multiplyScalar(Math.min(k, 22 / d));
      v.y += 0.3 + Math.random() * 1.2;
      pos.set([v.x, v.y, v.z], i * 3);
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const uniforms = {
      uTime: { value: 0 },
      uScale: { value: 1000 },
      uRise: { value: def.look?.bubbles ? 1 : 0 },
      // bubbles are rings of light; motes are soft dots
      uDisc: { value: def.look?.bubbles ? softDisc('#ffffff', 0.62) : softDisc('#ffffff') },
      uColour: { value: new THREE.Color(def.moteColor) },
    };
    return { geo, uniforms };
  }, [zone, def, count]);
  useFrame(({ camera, size }, dt) => {
    uniforms.uTime.value += dt;
    const fov = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov);
    uniforms.uScale.value = (size.height * Math.min(2, window.devicePixelRatio)) / (2 * Math.tan(fov / 2));
  });
  return (
    <points geometry={geo} renderOrder={21}>
      <shaderMaterial
        vertexShader={motesVert}
        fragmentShader={motesFrag}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function CrystalGlows({ zone, def }: { zone: ZoneData; def: ZoneDef }) {
  const tex = useMemo(() => softDisc(def.look?.glow ?? '#9ff3ff'), [def]);
  const spots = useMemo(
    () =>
      def.crystals.map(([x, y, scale = 1], i) => {
        const p = unproject(zone, x, y);
        const size = p.length() * 0.09 * scale;
        return { p: p.multiplyScalar(0.97), size, phase: i * 1.7 };
      }),
    [zone, def],
  );
  const refs = useRef<THREE.Sprite[]>([]);
  useFrame(({ clock }) => {
    refs.current.forEach((s, i) => {
      if (!s) return;
      const k = 0.6 + 0.4 * Math.sin(clock.elapsedTime * 1.6 + spots[i].phase) * (0.8 + 0.2 * Math.sin(clock.elapsedTime * 4.3 + i));
      (s.material as THREE.SpriteMaterial).opacity = 0.4 * k;
      s.scale.setScalar(spots[i].size * (0.9 + 0.15 * k));
    });
  });
  return (
    <>
      {spots.map((s, i) => (
        <sprite key={i} ref={(el) => void (refs.current[i] = el!)} position={s.p} renderOrder={22}>
          <spriteMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </>
  );
}

export function Atmosphere({ zone, def }: { zone: ZoneData; def: ZoneDef }) {
  return (
    <>
      {def.sun && <SunRays zone={zone} def={def} />}
      <Motes zone={zone} def={def} />
      {/* crystal glows switched off: only the places you can walk to should glow */}
      <Life zone={zone} def={def} />
    </>
  );
}
