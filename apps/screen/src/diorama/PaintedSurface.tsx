/**
 * The painting as 3D surfaces: the back layer (what lies behind every depth edge) and the
 * main layer (the painting itself, torn at depth edges), with living water, falling water
 * and swaying foliage painted in through a mask.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Px, ZoneDef } from '../zones/types';
import { buildSurface, type ZoneData } from './zone';

/** R = water, G = falling water, B = sway; soft-edged, at half the painting's size. */
function buildMask(z: ZoneData, def: ZoneDef): THREE.Texture {
  const s = 0.5;
  const c = document.createElement('canvas');
  c.width = Math.round(z.width * s);
  c.height = Math.round(z.height * s);
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'lighter';
  g.filter = 'blur(5px)';
  const fill = (polys: Px[][], colour: string) => {
    g.fillStyle = colour;
    for (const poly of polys) {
      g.beginPath();
      poly.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)));
      g.closePath();
      g.fill();
    }
  };
  fill(def.water, '#ff0000');
  fill(def.falls, '#00ff00');
  fill(def.sway, '#0000ff');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
`;

const vertexShader = /* glsl */ `
  uniform sampler2D uMask;
  uniform float uTime;
  varying vec2 vUv;
  varying float vDist;
  void main() {
    vUv = uv;
    vec3 p = position;
    vDist = length(position);
    float sway = texture2D(uMask, uv).b;
    // a breeze: amplitude grows with distance so it reads the same on screen everywhere
    float k = sway * 0.0035 * -p.z;
    p.x += k * sin(uTime * 1.1 + p.y * 0.9 + p.x * 0.35);
    p.y += k * 0.4 * sin(uTime * 1.7 + p.x * 0.8);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uMask;
  uniform float uTime;
  uniform vec2 uFlow;
  uniform float uGlint;
  uniform float uCaustic;
  varying vec2 vUv;
  varying float vDist;
  ${NOISE}
  // light dancing through a water surface (a classic iterated-warp caustic)
  float caustic(vec2 p, float t) {
    vec2 i = p;
    float c = 0.0;
    for (int n = 0; n < 3; n++) {
      float tt = t * (1.0 - 0.25 * float(n));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.02), p.y / (cos(i.y + tt) / 0.02)));
    }
    c = 1.17 - pow(c / 3.0, 1.4);
    return pow(abs(c), 8.0);
  }
  void main() {
    vec4 m = texture2D(uMask, vUv);
    vec2 uv = vUv;
    // living water: a gentle refraction ripple drifting with the current
    vec2 q = vUv * vec2(70.0, 110.0) + uFlow * uTime;
    vec2 ripple = vec2(noise(q) - 0.5, noise(q + 17.3) - 0.5);
    uv += m.r * ripple * 0.0022;
    // falling water: streaks pulled downward
    float streak = noise(vec2(vUv.x * 260.0, vUv.y * 18.0 + uTime * 2.4));
    uv.y += m.g * (streak - 0.5) * 0.006;
    vec4 c = texture2D(uMap, uv);
    float alpha = texture2D(uMap, vUv).a;
    if (alpha < 0.5) discard;
    // glints on the water and foam on the falls
    float glint = pow(noise(vUv * vec2(240.0, 380.0) + uFlow * uTime * 1.6), 12.0) * 2.2;
    c.rgb += m.r * glint * uGlint * vec3(1.0, 0.97, 0.9);
    c.rgb += m.g * pow(streak, 6.0) * 0.35;
    if (uCaustic > 0.0) {
      // big soft cells, brightest on lit surfaces, fading into the blue distance
      float k = caustic(vUv * vec2(4.0, 2.25) * 6.2831, uTime * 0.4);
      k = smoothstep(0.05, 0.9, clamp(k, 0.0, 1.0));
      float luma = dot(c.rgb, vec3(0.3, 0.55, 0.15));
      c.rgb += uCaustic * k * luma * smoothstep(50.0, 6.0, vDist) * vec3(0.6, 0.9, 1.0) * 0.22;
    }
    gl_FragColor = vec4(c.rgb, 1.0);
    #include <colorspace_fragment>
  }
`;

export function PaintedSurface({ zone, def, still = false }: { zone: ZoneData; def: ZoneDef; still?: boolean }) {
  const { backGeo, mainGeo, uniforms } = useMemo(() => {
    const backGeo = buildSurface(zone, 3, true);
    const mainGeo = buildSurface(zone, 2, false);
    const uniforms = {
      uMap: { value: zone.main },
      uMask: { value: buildMask(zone, def) },
      uTime: { value: 0 },
      uFlow: { value: new THREE.Vector2(...(def.look?.flow ?? [-0.35, 0.9])) },
      uGlint: { value: def.look?.glint ?? 1 },
      uCaustic: { value: still ? 0 : (def.look?.caustics ?? 0) },
    };
    return { backGeo, mainGeo, uniforms };
  }, [zone, def, still]);
  const t = useRef(0);
  useFrame((_, dt) => {
    if (still) return; // time 0: water and leaves at rest, for comparing with the painting
    t.current += dt;
    uniforms.uTime.value = t.current;
  });
  return (
    <group>
      <mesh geometry={backGeo} renderOrder={0}>
        <meshBasicMaterial map={zone.back} toneMapped={false} />
      </mesh>
      <mesh geometry={mainGeo} renderOrder={1}>
        <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} />
      </mesh>
    </group>
  );
}
