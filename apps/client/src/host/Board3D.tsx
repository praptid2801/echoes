/**
 * The shared-screen diorama: a floating island split between the Dreaming Forest and the
 * Drowned Kingdom, with the Heart crystal in the centre. Everything is procedural (no
 * third-party art), kept low-poly so it runs on an ordinary laptop.
 */
import { Billboard, Sparkles, Stars } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CHARACTERS, type CharacterId, type PublicView } from '@tides/shared';

type Tile = PublicView['board'][number];
type P = PublicView['players'][number];

const KIND_COLOR: Record<string, string> = {
  grove: '#2f8f5b',
  waterfall: '#3aa58a',
  mushroom: '#5b8f3a',
  reef: '#2a8fb5',
  ruins: '#3a6f9e',
  kelp: '#1f7f8f',
  heart: '#cbb6ff',
};
const GREY = new THREE.Color('#5a5868');

function tileColor(t: Tile) {
  const c = new THREE.Color(KIND_COLOR[t.kind] ?? '#888');
  return t.grey ? c.lerp(GREY, 0.82) : c;
}

/** a soft round glow texture used for Echoes and light halos */
function useGlowTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(231,214,255,0.8)');
    grd.addColorStop(1, 'rgba(185,140,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

export function Board3D({ pub, focusId }: { pub: PublicView; focusId?: string | null }) {
  const n = pub.boardSize;
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 9.2, 8.4], fov: 42 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <color attach="background" args={['#0b0a1f']} />
      <fog attach="fog" args={['#0b0a1f', 14, 30]} />
      <ambientLight intensity={0.55} color="#b9b2e6" />
      <directionalLight position={[4, 10, 6]} intensity={1.25} color="#fff2e0" />
      <hemisphereLight args={['#6fe7ff', '#2f1a5a', 0.45]} />
      <Stars radius={60} depth={30} count={1600} factor={3} fade speed={0.4} />
      <Moon />
      <group position={[-(n - 1) / 2, 0, -(n - 1) / 2]}>
        <Island n={n} />
        {pub.board.map((t) => (
          <TileMesh key={`${t.x},${t.y}`} t={t} heart={pub.heart} heartMax={pub.heartMax} />
        ))}
        <Water n={n} />
        <Players players={pub.players} focusId={focusId ?? pub.turn?.playerId ?? null} />
      </group>
      <Sparkles count={60} scale={[n, 2.5, n]} position={[0, 1.4, 0]} size={2.2} speed={0.25} color="#7dffb5" opacity={0.6} />
      <CameraDrift />
    </Canvas>
  );
}

function CameraDrift() {
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime * 0.06;
    camera.position.x = Math.sin(t) * 0.9;
    camera.position.z = 8.4 + Math.cos(t * 0.7) * 0.25;
    camera.lookAt(0, 0, 0.3);
  });
  return null;
}

function Moon() {
  return (
    <group position={[-9, 9, -16]}>
      <mesh>
        <sphereGeometry args={[1.6, 32, 32]} />
        <meshBasicMaterial color="#e9e2ff" toneMapped={false} />
      </mesh>
      {/* the crack left by the meteor */}
      <mesh position={[0.5, 0.3, 1.45]} rotation={[0, 0, 0.6]}>
        <boxGeometry args={[1.2, 0.06, 0.05]} />
        <meshBasicMaterial color="#6b5fa8" />
      </mesh>
    </group>
  );
}

function Island({ n }: { n: number }) {
  return (
    <mesh position={[(n - 1) / 2, -0.9, (n - 1) / 2]}>
      <cylinderGeometry args={[n * 0.78, n * 0.38, 1.6, 9]} />
      <meshStandardMaterial color="#2a2147" roughness={0.95} flatShading />
    </mesh>
  );
}

function Water({ n }: { n: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = 0.06 + Math.sin(clock.elapsedTime * 0.8) * 0.025;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[(n - 1) / 2, 0.06, (n - 1) / 2]}>
      <planeGeometry args={[n + 30, n + 30]} />
      <meshStandardMaterial color="#1c8fb0" transparent opacity={0.28} roughness={0.15} metalness={0.2} />
    </mesh>
  );
}

const TileMesh = memo(function TileMesh({ t, heart, heartMax }: { t: Tile; heart: number; heartMax: number }) {
  const color = useMemo(() => tileColor(t), [t.kind, t.grey]);
  const h = t.realm === 'forest' ? 0.38 : t.realm === 'drowned' ? 0.02 : 0.5;
  // a little height variety so the island feels hand-made
  const jitter = ((t.x * 7 + t.y * 13) % 5) * 0.025;
  return (
    <group position={[t.x, 0, t.y]}>
      <mesh position={[0, (h + jitter) / 2 - 0.1, 0]}>
        <boxGeometry args={[0.94, h + jitter + 0.2, 0.94]} />
        <meshStandardMaterial color={color} roughness={0.85} flatShading />
      </mesh>
      <group position={[0, h + jitter, 0]}>
        {t.realm === 'heart' ? <Heart heart={heart} max={heartMax} /> : <Props kind={t.kind} grey={t.grey} seed={t.x * 31 + t.y * 17} />}
        {t.echo && !t.grey && <EchoOrb seed={t.x * 5 + t.y} />}
        {t.thorn && <Thorns />}
      </group>
    </group>
  );
});

function Props({ kind, grey, seed }: { kind: string; grey: boolean; seed: number }) {
  const c = (hex: string) => (grey ? '#6d6a7a' : hex);
  const r = (k: number) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  switch (kind) {
    case 'grove':
      return (
        <>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[(r(i) - 0.5) * 0.6, 0.28 + r(i + 3) * 0.1, (r(i + 6) - 0.5) * 0.6]}>
              <coneGeometry args={[0.14 + r(i) * 0.06, 0.5 + r(i + 1) * 0.2, 6]} />
              <meshStandardMaterial color={c(i % 2 ? '#1f6f4a' : '#2a8a5c')} flatShading />
            </mesh>
          ))}
        </>
      );
    case 'waterfall':
      return (
        <>
          <mesh position={[-0.2, 0.2, -0.2]}>
            <boxGeometry args={[0.35, 0.4, 0.3]} />
            <meshStandardMaterial color={c('#4b5a6a')} flatShading />
          </mesh>
          <mesh position={[-0.2, 0.18, -0.02]}>
            <boxGeometry args={[0.16, 0.36, 0.04]} />
            <meshStandardMaterial color={c('#bff6ff')} emissive={grey ? '#000' : '#6fe7ff'} emissiveIntensity={0.6} transparent opacity={0.85} />
          </mesh>
        </>
      );
    case 'mushroom':
      return (
        <>
          {[0, 1, 2, 3].map((i) => {
            const a = (i / 4) * Math.PI * 2 + r(i);
            return (
              <group key={i} position={[Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26]}>
                <mesh position={[0, 0.07, 0]}>
                  <cylinderGeometry args={[0.025, 0.035, 0.14, 6]} />
                  <meshStandardMaterial color={c('#efe3d0')} />
                </mesh>
                <mesh position={[0, 0.15, 0]}>
                  <sphereGeometry args={[0.07, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  <meshStandardMaterial color={c('#c084fc')} emissive={grey ? '#000' : '#c084fc'} emissiveIntensity={0.9} />
                </mesh>
              </group>
            );
          })}
        </>
      );
    case 'reef':
      return (
        <>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[(r(i) - 0.5) * 0.6, 0.06 + r(i + 2) * 0.06, (r(i + 5) - 0.5) * 0.6]}>
              <icosahedronGeometry args={[0.06 + r(i) * 0.05, 0]} />
              <meshStandardMaterial color={c(i % 2 ? '#ff8fa3' : '#ffb36b')} emissive={grey ? '#000' : '#ff6b8b'} emissiveIntensity={0.25} flatShading />
            </mesh>
          ))}
        </>
      );
    case 'ruins':
      return (
        <>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[(i - 1) * 0.24, 0.12 + (i === 1 ? 0.08 : 0), -0.1]}>
              <cylinderGeometry args={[0.05, 0.06, 0.24 + (i === 1 ? 0.16 : 0), 6]} />
              <meshStandardMaterial color={c('#bfc6d8')} flatShading />
            </mesh>
          ))}
        </>
      );
    case 'kelp':
      return <Kelp grey={grey} seed={seed} />;
  }
  return null;
}

function Kelp({ grey, seed }: { grey: boolean; seed: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.children.forEach((m, i) => (m.rotation.z = Math.sin(clock.elapsedTime * 0.9 + seed + i) * 0.18));
  });
  return (
    <group ref={ref}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[(i - 1.5) * 0.16, 0.22, ((i * 37) % 5) * 0.06 - 0.12]}>
          <boxGeometry args={[0.04, 0.44 + (i % 2) * 0.12, 0.04]} />
          <meshStandardMaterial color={grey ? '#6d6a7a' : '#3fbf8f'} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function EchoOrb({ seed }: { seed: number }) {
  const ref = useRef<THREE.Group>(null);
  const tex = useGlowTexture();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = 0.62 + Math.sin(clock.elapsedTime * 1.6 + seed) * 0.07;
  });
  return (
    <group ref={ref} position={[0.28, 0.62, 0.28]}>
      <mesh>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshBasicMaterial color="#f3e9ff" toneMapped={false} />
      </mesh>
      <Billboard>
        <mesh>
          <planeGeometry args={[0.55, 0.55]} />
          <meshBasicMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} color="#c79bff" />
        </mesh>
      </Billboard>
    </group>
  );
}

function Thorns() {
  return (
    <group>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.36, 0.18, Math.sin(a) * 0.36]} rotation={[Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]}>
            <coneGeometry args={[0.06, 0.42, 5]} />
            <meshStandardMaterial color="#5a1f3a" emissive="#ff3b6b" emissiveIntensity={0.35} flatShading />
          </mesh>
        );
      })}
    </group>
  );
}

function Heart({ heart, max }: { heart: number; max: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const tex = useGlowTexture();
  const life = heart / max;
  const color = useMemo(() => new THREE.Color('#ff6b8b').lerp(new THREE.Color('#e9d5ff'), Math.min(1, life * 1.6)), [life]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const beat = 1 + Math.sin(t * (1.2 + (1 - life) * 2.5)) * 0.06;
    if (ref.current) {
      ref.current.rotation.y = t * 0.4;
      ref.current.scale.setScalar(beat);
    }
    if (halo.current) halo.current.scale.setScalar(0.6 + life * 2.2 * beat);
  });
  return (
    <group position={[0, 0.55, 0]}>
      <mesh ref={ref}>
        <octahedronGeometry args={[0.34, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4 + life * 1.6} roughness={0.15} metalness={0.1} flatShading />
      </mesh>
      <Billboard>
        <mesh ref={halo}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} color={color} opacity={0.9} />
        </mesh>
      </Billboard>
      <pointLight color={color} intensity={0.6 + life * 3} distance={4 + life * 4} />
    </group>
  );
}

function Players({ players, focusId }: { players: P[]; focusId: string | null }) {
  const byTile = new Map<string, P[]>();
  players.forEach((p) => {
    const k = `${p.x},${p.y}`;
    byTile.set(k, [...(byTile.get(k) ?? []), p]);
  });
  return (
    <>
      {players.map((p) => {
        const group = byTile.get(`${p.x},${p.y}`)!;
        const i = group.indexOf(p);
        const a = (i / group.length) * Math.PI * 2;
        const off = group.length > 1 ? 0.24 : 0;
        return <Token key={p.id} p={p} target={[p.x + Math.cos(a) * off, p.y + Math.sin(a) * off]} active={p.id === focusId} />;
      })}
    </>
  );
}

function Token({ p, target, active }: { p: P; target: [number, number]; active: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const def = p.character ? CHARACTERS[p.character as CharacterId] : null;
  const color = def?.color ?? '#ffffff';
  const glow = def?.glow ?? '#ffffff';
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = 1 - Math.exp(-dt * 5);
    g.position.x += (target[0] - g.position.x) * k;
    g.position.z += (target[1] - g.position.z) * k;
    const moving = Math.abs(target[0] - g.position.x) + Math.abs(target[1] - g.position.z) > 0.02;
    g.position.y = 0.5 + (moving ? Math.abs(Math.sin(clock.elapsedTime * 10)) * 0.15 : Math.sin(clock.elapsedTime * 2 + p.seat) * 0.03);
    if (ring.current) ring.current.rotation.z = clock.elapsedTime;
  });
  return (
    <group ref={ref} position={[target[0], 0.5, target[1]]}>
      <mesh position={[0, 0.16, 0]}>
        <capsuleGeometry args={[0.1, 0.2, 4, 10]} />
        <meshStandardMaterial color={color} emissive={glow} emissiveIntensity={active ? 0.7 : 0.25} transparent opacity={p.connected ? 1 : 0.4} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <sphereGeometry args={[0.085, 14, 12]} />
        <meshStandardMaterial color={glow} emissive={glow} emissiveIntensity={0.5} transparent opacity={p.connected ? 1 : 0.4} />
      </mesh>
      {active && (
        <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
          <ringGeometry args={[0.2, 0.27, 24, 1, 0, Math.PI * 1.6]} />
          <meshBasicMaterial color={glow} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
