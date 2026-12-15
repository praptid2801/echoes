/**
 * Phase 1 spike: one painted zone, one Drifter walking its routes.
 *
 * URL options: ?zone=forest-falls  &cam=painter|follow  &char=wanderer  &tour=1
 *              &labels=0  &fx=0 (no post effects)  &compare=1 (the painting over the left half)
 * Keys: arrows / WASD walk · C camera · L labels · T tour · 1–5 Drifter · R reference split
 */
import { placesWithin, placeDef } from '@echoes/world';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildRoutes, exitTarget, isExit, nodePoint, type Route } from '../diorama/routes';
import { PaintedSurface } from '../diorama/PaintedSurface';
import { Walker } from '../diorama/walker';
import { loadZone, type ZoneData } from '../diorama/zone';
import { Atmosphere } from '../scene/Atmosphere';
import { CameraRig, type CameraMode } from '../scene/CameraRig';
import { Drifter } from '../scene/Drifter';
import { PLACES } from '@echoes/world';
import { Beacons } from '../scene/Beacons';
import { PlaceMarkers } from '../scene/PlaceMarkers';
import { RouteDebug } from '../scene/RouteDebug';
import { ZONE_DEFS } from '../zones';
import type { ZoneDef } from '../zones/types';
import './spike.css';

const CHARACTERS = ['wanderer', 'collector', 'keeper', 'archivist', 'trickster'];
const COLOURS: Record<string, string> = {
  wanderer: '#8fe3ff',
  collector: '#ffd36b',
  keeper: '#7dffb2',
  archivist: '#ffa6e1',
  trickster: '#c7a6ff',
};
const params = new URLSearchParams(location.search);
/** raw=1: only the painted surfaces, for the pixel comparison with the painting */
const RAW = params.get('raw') === '1';

function useKeys() {
  const keys = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);
  return keys;
}

function Scene({
  zone,
  def,
  walker,
  routes,
  cam,
  character,
  labels,
  fx,
  onPlace,
}: {
  zone: ZoneData;
  def: ZoneDef;
  walker: Walker;
  routes: Route[];
  cam: CameraMode;
  character: string;
  labels: boolean;
  fx: boolean;
  onPlace: (id: string) => void;
}) {
  const keys = useKeys();
  const { camera } = useThree();
  const [here, setHere] = useState<string>(walker.node ?? '');
  const lit = useMemo(() => {
    if (!here || isExit(here)) return new Set<string>();
    return new Set([...placesWithin(here, 2).keys()].filter((id) => id !== here && id in def.places));
  }, [here, def]);

  useFrame((_, dt) => {
    const k = keys.current;
    const push = new THREE.Vector2(
      (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0),
      (k.has('arrowup') || k.has('w') ? 1 : 0) - (k.has('arrowdown') || k.has('s') ? 1 : 0),
    );
    if (import.meta.env.DEV) Object.assign(window, { __cam: camera, __push: push });
    if (push.lengthSq() && walker.autoWalking) walker.stop();
    const arrived = walker.update(Math.min(dt, 0.05), push, camera);
    if (arrived) {
      setHere(arrived);
      onPlace(arrived);
    }
  });

  return (
    <>
      <PaintedSurface zone={zone} def={def} still={RAW} />
      {!RAW && (
        <>
          <PlaceMarkers zone={zone} def={def} lit={new Set()} labels={labels} />
          {params.get("beacons") !== "0" && <Beacons zone={zone} def={def} lit={lit} echo={SHOW_ECHOES} grey={NO_GREY} />}
          <Suspense fallback={null}>
            <Drifter walker={walker} character={character} height={def.drifterHeight} colour={COLOURS[character]} />
          </Suspense>
          <Atmosphere zone={zone} def={def} />
          {params.get('routes') === '1' && <RouteDebug routes={routes} />}
        </>
      )}
      <CameraRig def={def} mode={cam} target={() => walker.position} />
      {fx && (
        <EffectComposer>
          <Bloom intensity={0.35} luminanceThreshold={0.82} luminanceSmoothing={0.15} mipmapBlur />
          <Vignette offset={0.3} darkness={0.45} />
        </EffectComposer>
      )}
    </>
  );
}

/** The zone (painting) that holds a place, if it is built yet. */
const zoneOf = (place: string) => Object.values(ZONE_DEFS).find((z) => place in z.places);

export function RealmSpike() {
  const [zoneId, setZoneId] = useState(() => (ZONE_DEFS[params.get('zone') ?? ''] ? params.get('zone')! : 'forest-falls'));
  const [startAt, setStartAt] = useState<string | null>(params.get('at'));
  const [fading, setFading] = useState(false);
  const def = ZONE_DEFS[zoneId];
  const [loaded, setZone] = useState<ZoneData | null>(null);
  // only ever pair a painting with its own zone layout
  const zone = loaded && loaded.id === def.id ? loaded : null;
  const [cam, setCam] = useState<CameraMode>((params.get('cam') as CameraMode) ?? 'follow');
  const [labels, setLabels] = useState(params.get('labels') !== '0');
  const [character, setCharacter] = useState(params.get('char') ?? 'wanderer');
  const [compare, setCompare] = useState(params.get('compare') === '1');
  const [place, setPlace] = useState<string>('');
  const fx = params.get('fx') !== '0';

  useEffect(() => {
    let live = true;
    loadZone(def.id, def.optics).then((z) => {
      if (!live) return;
      setZone(z);
      setFading(false);
    });
    return () => void (live = false);
  }, [def]);

  // walking off an exit into another painted zone: fade, swap paintings, arrive at that place
  useEffect(() => {
    if (!isExit(place)) return;
    const target = exitTarget(place);
    const next = zoneOf(target);
    if (!next || next.id === def.id) return;
    setFading(true);
    const id = setTimeout(() => {
      setStartAt(target);
      setZoneId(next.id);
      const url = new URL(location.href);
      url.searchParams.set('zone', next.id);
      url.searchParams.set('at', target);
      history.replaceState(null, '', url);
    }, 450);
    return () => clearTimeout(id);
  }, [place, def]);

  const routes = useMemo(() => (zone ? buildRoutes(zone, def) : []), [zone, def]);
  const walker = useMemo(() => {
    if (!zone) return null;
    const start = startAt && startAt in def.places ? startAt : Object.keys(def.places)[0];
    const w = new Walker(routes, start, (id) => nodePoint(zone, def, id));
    setPlace(start);
    return w;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startAt is read once per zone
  }, [zone, def, routes]);

  // debug handles for the review scripts (dev only; StrictMode builds memos twice, so set from an effect)
  useEffect(() => {
    if (import.meta.env.DEV && walker) Object.assign(window, { __walker: walker, __routes: routes });
  }, [walker, routes]);

  // a slow tour through every place, for demos and screenshots
  useEffect(() => {
    if (!walker || params.get('tour') !== '1') return;
    const order = Object.keys(def.places);
    let i = 0;
    const next = () => {
      if (!walker.autoWalking) walker.goTo(order[(i = (i + 1) % order.length)]);
    };
    const id = setInterval(next, 1200);
    next();
    return () => clearInterval(id);
  }, [walker, def]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'c') setCam((c) => (c === 'painter' ? 'follow' : 'painter'));
      if (k === 'l') setLabels((l) => !l);
      if (k === 'r') setCompare((c) => !c);
      if (k === 't' && walker) {
        const order = Object.keys(def.places);
        walker.goTo(order[(order.indexOf(place) + 1) % order.length]);
      }
      const n = Number(k);
      if (n >= 1 && n <= CHARACTERS.length) setCharacter(CHARACTERS[n - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [walker, def, place]);

  return (
    <div className="spike">
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
        camera={{ fov: def.optics.fovY, near: 0.1, far: 1200, position: [0, 0, 0] }}
      >
        {/* any gap in the painted surface shows deep shade, never black */}
        <color attach="background" args={[def.shade]} />
        {zone && walker && (
          <Scene
            zone={zone}
            def={def}
            walker={walker}
            routes={routes}
            cam={cam}
            character={character}
            labels={labels}
            fx={fx}
            onPlace={setPlace}
          />
        )}
      </Canvas>
      <div className={`fade${fading || !zone ? ' on' : ''}`} />
      {compare && zone && <div className="compare" style={{ backgroundImage: `url(/realms/${def.id}/painting.jpg)` }} />}
      <div className="hud" hidden={RAW}>
        <div className="realm">{def.name}</div>
        <div className="place">{place && !isExit(place) ? placeDef(place)?.name : place ? 'Towards ' + placeDef(place.replace(/^exit:/, '').replace(/\d+$/, ''))?.name : ''}</div>
      </div>
      {!zone && <div className="loading">Painting the forest…</div>}
      <div className="keys" hidden={RAW}>arrows walk · C camera ({cam}) · L labels · T next place · 1–5 Drifter · R reference</div>
    </div>
  );
}

/** the preview has no game: every other place holds an Echo, none are grey */
const SHOW_ECHOES = { current: new Set<string>() };
const NO_GREY = { current: new Set<string>() };
PLACES.forEach((p, i) => i % 2 === 0 && SHOW_ECHOES.current.add(p.id));
