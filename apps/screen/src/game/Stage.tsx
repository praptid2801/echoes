/**
 * The world on the shared screen during play. The camera follows whoever's turn it is, in the
 * painting that holds them. Their Drifter walks: steered by their phone's joystick, or along the
 * path of a move the rules accepted (across paintings if need be). Everyone else stands where
 * the rules say they are.
 *
 * The screen reports where the walking Drifter stands; the phone offers "Stop here", and only a
 * move the rules accept changes where anyone is.
 */
import type { PublicView, ReachMsg } from '@echoes/protocol';
import { CHARACTERS, type CharacterId } from '@echoes/rules';
import { placeDef, shortestRoutes } from '@echoes/world';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildRoutes, exitTarget, isExit, nodePoint, type Route } from '../diorama/routes';
import { PaintedSurface } from '../diorama/PaintedSurface';
import { Walker } from '../diorama/walker';
import { loadZone, unproject, type ZoneData } from '../diorama/zone';
import { Atmosphere } from '../scene/Atmosphere';
import { CameraRig } from '../scene/CameraRig';
import { Drifter } from '../scene/Drifter';
import { Beacons } from '../scene/Beacons';
import { ZONE_DEFS } from '../zones';
import type { ZoneDef } from '../zones/types';
import { screenTable } from './net';
import { askAct, askMove, useLocalPlayer, useSolo } from './SoloPanel';

const zoneOf = (place: string) => Object.values(ZONE_DEFS).find((z) => place in z.places) ?? ZONE_DEFS.heart;
const colour = (c: string | null) => (c ? CHARACTERS[c as CharacterId]?.color : undefined) ?? '#ffffff';
const FADE_MS = 450;
/** keys for the five actions (and ending the turn), after you have walked */
const ACT_KEYS: Record<string, string> = { h: 'harvest', p: 'solve', r: 'restore', t: 'steal', b: 'block', e: 'pass' };
/** exit keys are written with or without their "exit:" prefix */
const exitId = (k: string) => (k.startsWith('exit:') ? k : `exit:${k}`);
/** One sign per realm: of several ways into the same realm, the one nearest the middle of the view. */
function signExits(def: ZoneDef): [string, [number, number]][] {
  const best = new Map<string, [string, [number, number]]>();
  // the exit highest up the painting (furthest from the bottom edge) reads best as a doorway
  const score = (p: [number, number]) => p[1];
  for (const [raw, px] of Object.entries(def.exits)) {
    const to = zoneOf(exitTarget(exitId(raw)));
    if (to.id === def.id) continue;
    const cur = best.get(to.id);
    if (!cur || score(px as [number, number]) < score(cur[1])) best.set(to.id, [raw, px as [number, number]]);
  }
  return [...best.values()];
}
/** how much faster Shift walks */
const RUN = 1.8;
const STEER_FRESH_MS = 300;

interface Pending {
  from: string;
  path: string[];
}

/** Live facts the frame loop reads without re-rendering. */
interface Live {
  follow: string | null;
  /** places still to walk to, in order (may cross into other paintings) */
  plan: string[];
  canSteer: boolean;
  reportStanding: boolean;
  /** this computer's player is walking: read the keyboard */
  keys: boolean;
  /** keys held now */
  held: Set<string>;
}

export function Stage({ pub, reach }: { pub: PublicView; reach: ReachMsg | null }) {
  const turnKey = pub.turn ? `${pub.turn.playerId}:${pub.turn.startedAt}` : null;
  const want = pub.turn?.playerId ?? null;
  const [follow, setFollow] = useState<string | null>(null);
  const [followKey, setFollowKey] = useState<string | null>(null);
  const first = pub.players.find((p) => p.id === want) ?? pub.players[0];
  const [zoneId, setZoneId] = useState(() => zoneOf(first.at).id);
  const [startAt, setStartAt] = useState(first.at);
  const [walkerKey, setWalkerKey] = useState(0);
  const [fading, setFading] = useState(false);
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const walkerRef = useRef<Walker | null>(null);
  const live = useRef<Live>({ follow: null, plan: [], canSteer: false, reportStanding: false, keys: false, held: new Set() });
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  const turn = pub.turn;
  const followed = pub.players.find((p) => p.id === follow);
  // playing on this computer: the arrow keys walk your own Drifter
  const local = useLocalPlayer();
  live.current.follow = follow;
  live.current.canSteer = pub.phase === 'playing' && !!turn && turn.playerId === follow && !turn.moved && !turn.puzzle && !followed?.bot;
  live.current.reportStanding = live.current.canSteer;
  live.current.keys = live.current.canSteer && !!local && local === follow;

  /** Show the Drifter standing at a place: same painting, or fade to the painting that holds it. */
  const placeAt = (at: string) => {
    const z = zoneOf(at);
    if (z.id === zoneId) {
      setStartAt(at);
      setWalkerKey((k) => k + 1);
      return;
    }
    setFading(true);
    setTimeout(() => {
      setStartAt(at);
      setZoneId(z.id);
      setWalkerKey((k) => k + 1);
    }, FADE_MS);
  };

  // a new turn: once the last Drifter has finished walking, follow the new one
  useEffect(() => {
    if (!want || followKey === turnKey) return;
    const id = setInterval(() => {
      const w = walkerRef.current;
      if (follow && (w?.autoWalking || live.current.plan.length)) return;
      clearInterval(id);
      const p = pub.players.find((o) => o.id === want);
      if (!p) return;
      const pend = pendingRef.current[want];
      live.current.plan = pend ? [...pend.path] : [];
      if (pend) setPending(({ [want]: _, ...rest }) => rest);
      setFollow(want);
      setFollowKey(turnKey);
      placeAt(pend ? pend.from : p.at);
    }, 120);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, turnKey, followKey, follow]);

  // keyboard: arrows / WASD walk, Enter stops on the glowing place you are standing on
  const litRef = useRef<Set<string>>(new Set());
  const actingRef = useRef(false);
  useEffect(() => {
    const WALK = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
    const since = new Map<string, number>();
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (WALK.includes(k)) {
        if (!live.current.held.has(k)) since.set(k, performance.now());
        live.current.held.add(k);
        if (live.current.keys) e.preventDefault();
      }
      const w = walkerRef.current;
      if (k === 'enter' && live.current.keys && w?.node && !w.moving && litRef.current.has(w.node)) askMove(w.node);
      // after walking: one key per action, as shown in the key hints
      const act = ACT_KEYS[k];
      if (act && actingRef.current) {
        e.preventDefault();
        askAct(act);
      }
    };
    // a quick tap still takes a small step: each key counts as held for at least a moment
    const TAP_MS = 180;
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const left = TAP_MS - (performance.now() - (since.get(k) ?? 0));
      if (left > 0) setTimeout(() => live.current.held.delete(k), left);
      else live.current.held.delete(k);
    };
    const blur = () => live.current.held.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  // moves the rules accepted: walk them
  useEffect(
    () =>
      screenTable.onEvents((events) => {
        for (const e of events) {
          if (e.kind !== 'moved') continue;
          const dest = e.path[e.path.length - 1];
          const w = walkerRef.current;
          if (e.playerId === live.current.follow && w) {
            const from = w.place();
            if (from === dest && w.node === dest) live.current.plan = [];
            else if (from === dest || !from) live.current.plan = [dest];
            else live.current.plan = shortestRoutes(from, dest, 40)[0] ?? e.path;
          } else {
            const from = screenTable.prevAt.get(e.playerId) ?? dest;
            setPending((p) => ({ ...p, [e.playerId]: { from, path: e.path } }));
          }
        }
      }),
    [],
  );

  const def = ZONE_DEFS[zoneId];
  const [loaded, setLoaded] = useState<ZoneData | null>(null);
  const zone = loaded && loaded.id === def.id ? loaded : null;
  useEffect(() => {
    let on = true;
    loadZone(def.id, def.optics).then((z) => {
      if (!on) return;
      setLoaded(z);
      setFading(false);
    });
    return () => void (on = false);
  }, [def]);

  const routes = useMemo(() => (zone ? buildRoutes(zone, def) : []), [zone, def]);
  const walker = useMemo(() => {
    if (!zone) return null;
    const at = startAt in def.places ? startAt : Object.keys(def.places)[0];
    return new Walker(routes, at, (id) => nodePoint(zone, def, id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt on purpose by walkerKey
  }, [zone, def, routes, walkerKey]);
  useEffect(() => {
    walkerRef.current = walker;
    if (import.meta.env.DEV) Object.assign(window, { __walker: walker, __live: live.current });
  }, [walker]);

  const onExit = (target: string) => {
    if (live.current.plan[0] === target) live.current.plan.shift();
    placeAt(target);
  };
  const teleport = (target: string) => {
    if (live.current.plan[0] === target) live.current.plan.shift();
    placeAt(target);
  };

  // everyone else, standing where the rules (or a walk still to show) put them
  const standers = pub.players
    .filter((p) => p.character && p.id !== follow)
    .map((p) => ({ id: p.id, name: p.name, character: p.character!, seat: p.seat, at: pending[p.id]?.from ?? p.at, connected: p.connected }));
  const spots = useMemo(() => (zone ? standingSpots(standers, zone, def) : []), [standers, zone, def]);
  const labelEls = useRef(new Map<string, HTMLDivElement>());
  const promptEl = useRef<HTMLDivElement>(null);
  const anchors = useMemo<Anchor[]>(() => {
    if (!zone || !walker) return [];
    const out: Anchor[] = Object.entries(def.places).map(([id, [x, y]]) => ({
      key: `place:${id}`,
      text: placeDef(id)?.name ?? id,
      cls: 'place-label',
      pos: unproject(zone, x, y),
      lift: def.drifterHeight * 1.45,
      grow: false,
    }));
    // the ways out of this painting, labelled with the realm they lead to (lit when your
    // reachable places are over there)
    for (const [raw, [x, y]] of signExits(def)) {
      const k = exitId(raw);
      const to = zoneOf(exitTarget(k));
      // another painting of the same realm: name the place it leads to instead
      const where = to.name === def.name ? (placeDef(exitTarget(k))?.name ?? to.name) : to.name;
      // the arrow points the way the path really leaves the painting
      const left = x < 836;
      const label = `To ${where.replace(/^The /, 'the ')}`;
      out.push({ key: k, text: left ? `⬅ ${label}` : `${label} ➡`, cls: 'exit-label', pos: unproject(zone, x, y), lift: def.drifterHeight * 1.2, grow: false });
    }
    for (const { s: p, pos } of spots)
      out.push({ key: `who:${p.id}`, text: p.name, cls: `name-tag${p.connected ? '' : ' faded'}`, colour: colour(p.character), pos, lift: def.drifterHeight * 1.12, grow: true });
    if (followed)
      out.push({ key: `who:${followed.id}`, text: followed.name, cls: 'name-tag active', colour: colour(followed.character), pos: walker.position, lift: def.drifterHeight * 1.12, grow: true });
    return out;
  }, [zone, def, walker, spots, followed?.id, followed?.name, followed?.character]); // eslint-disable-line react-hooks/exhaustive-deps

  const lit = useMemo(() => {
    if (!reach || reach.playerId !== follow || !turn || turn.moved || turn.playerId !== follow) return new Set<string>();
    return new Set(reach.places);
  }, [reach, follow, turn]);

  // exits towards realms where you can go this turn: they glow too, and a click walks there
  const litExits = useMemo(() => {
    const out = new Map<string, string>(); // exit node → a reachable place beyond it
    if (!lit.size) return out;
    for (const raw of Object.keys(def.exits)) {
      const k = exitId(raw);
      const to = zoneOf(exitTarget(k));
      if (to.id === def.id) continue;
      // a glowing place in that painting, or one painting further on
      const beyond = [to, ...Object.keys(to.exits).map((x) => zoneOf(exitTarget(exitId(x)))).filter((z) => z.id !== def.id)];
      const there = beyond.map((z) => [...lit].find((id) => id in z.places)).find(Boolean);
      if (there) out.set(k, there);
    }
    return out;
  }, [lit, def]);
  const litAll = useMemo(() => new Set([...lit, ...litExits.keys()]), [lit, litExits]);
  litRef.current = lit;
  // where Echoes wait and which places are grey, read by the world every frame
  const echoRef = useRef(new Set<string>());
  const greyRef = useRef(new Set<string>());
  echoRef.current = new Set(pub.places.filter((p) => p.echo).map((p) => p.id));
  greyRef.current = new Set(pub.places.filter((p) => p.grey).map((p) => p.id));
  const canClick = !!local && local === follow && lit.size > 0;
  const mine = !!local && !!turn && turn.playerId === local && local === follow;
  const acting = mine && !!turn?.moved && !turn.puzzle;
  actingRef.current = acting;

  return (
    <div className="stage">
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
        camera={{ fov: def.optics.fovY, near: 0.1, far: 1200, position: [0, 0, 0] }}
      >
        <color attach="background" args={[def.shade]} />
        {zone && walker && (
          <World
            zone={zone}
            def={def}
            walker={walker}
            routes={routes}
            live={live}
            lit={litAll}
            followed={followed ? { id: followed.id, name: followed.name, character: followed.character ?? 'wanderer' } : null}
            spots={spots}
            anchors={anchors}
            labelEls={labelEls}
            promptEl={promptEl}
            echoRef={echoRef}
            greyRef={greyRef}
            onExit={onExit}
            teleport={teleport}
          />
        )}
      </Canvas>
      <div className={`labels${lit.size || litExits.size ? ' turn' : ''}`}>
        {anchors.map((a) => (
          <div
            key={a.key}
            ref={(el) => void (el ? labelEls.current.set(a.key, el) : labelEls.current.delete(a.key))}
            className={`${a.cls}${
              (a.key.startsWith('place:') && lit.has(a.key.slice(6))) || litExits.has(a.key) ? ` lit${canClick ? ' go' : ''}` : ''
            }${a.key.startsWith('place:') && greyRef.current.has(a.key.slice(6)) ? ' grey' : ''}`}
            style={a.colour ? ({ '--c': a.colour } as React.CSSProperties) : undefined}
            onClick={
              canClick && a.key.startsWith('place:') && lit.has(a.key.slice(6))
                ? () => askMove(a.key.slice(6))
                : canClick && litExits.has(a.key)
                  ? () => askMove(litExits.get(a.key)!)
                  : undefined
            }
            title={canClick && (lit.has(a.key.slice(6)) || litExits.has(a.key)) ? `Go to ${a.text.replace(/^⬅ To |^To | ➡$/g, '')}` : undefined}
          >
            {a.text}
            {a.key.startsWith('place:') && greyRef.current.has(a.key.slice(6)) && <em>🥀 grey · restore here</em>}
          </div>
        ))}
      </div>
      <div ref={promptEl} className="walk-prompt" />
      {local && <Coach mine={mine} acting={acting} />}
      <div className={`fade${fading || !zone ? ' on' : ''}`} />
    </div>
  );
}

function World({
  zone,
  def,
  walker,
  routes: _routes,
  live,
  lit,
  followed,
  spots,
  anchors,
  labelEls,
  promptEl,
  echoRef,
  greyRef,
  onExit,
  teleport,
}: {
  zone: ZoneData;
  def: ZoneDef;
  walker: Walker;
  routes: Route[];
  live: React.RefObject<Live>;
  lit: Set<string>;
  followed: { id: string; name: string; character: string } | null;
  spots: Spot[];
  anchors: Anchor[];
  labelEls: React.RefObject<Map<string, HTMLDivElement>>;
  promptEl: React.RefObject<HTMLDivElement | null>;
  echoRef: React.RefObject<Set<string>>;
  greyRef: React.RefObject<Set<string>>;
  onExit: (target: string) => void;
  teleport: (target: string) => void;
}) {
  const { camera, size } = useThree();
  const push = useMemo(() => new THREE.Vector2(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const lastStand = useRef<string | null | undefined>(undefined);
  const hereRef = useRef<string | null>(null);

  useFrame((_, dt) => {
    const L = live.current;
    // 1. the joystick, if it is this Drifter's turn to walk freely
    const st = screenTable.steer;
    if (L.canSteer && st.playerId === L.follow && performance.now() - st.at < STEER_FRESH_MS) push.set(st.x, st.y);
    else if (L.keys && L.held.size) {
      const h = L.held;
      push.set((h.has('arrowright') ? 1 : 0) - (h.has('arrowleft') ? 1 : 0), (h.has('arrowup') ? 1 : 0) - (h.has('arrowdown') ? 1 : 0));
      // Shift runs
      if (push.lengthSq()) push.normalize().multiplyScalar(h.has('shift') ? RUN : 1);
    } else push.set(0, 0);
    if (push.lengthSq() > 0.04 && walker.autoWalking) walker.stop();
    // steering stops on glowing places, and only leaves the painting towards one
    walker.sticky = (n) => !isExit(n) && lit.has(n);
    walker.blocked = (n) => isExit(n) && !lit.has(n);
    // 2. a move to walk, one place at a time
    if (!walker.autoWalking && L.plan.length && !push.lengthSq()) {
      const next = L.plan[0];
      if (walker.node === next) L.plan.shift();
      else if (next in def.places) {
        if (!walker.goTo(next)) return teleport(next);
      } else {
        const exits = Object.keys(def.exits)
          .map((k) => `exit:${k}`)
          .filter((x) => exitTarget(x) === next);
        if (!exits.length || !walker.goTo(exits)) return teleport(next);
      }
    }
    const arrived = walker.update(Math.min(dt, 0.05), push, camera);
    if (import.meta.env.DEV) Object.assign(window, { __walker: walker, __cam: camera });
    if (arrived) {
      if (isExit(arrived)) return onExit(exitTarget(arrived));
      if (L.plan[0] === arrived) L.plan.shift();
    }
    // 3. tell the walker's phone where they stand
    const stand = L.reportStanding && !walker.moving && walker.node && !isExit(walker.node) ? walker.node : null;
    if (L.reportStanding && stand !== lastStand.current && L.follow) {
      lastStand.current = stand;
      screenTable.standing(L.follow, stand);
    }
    if (!L.reportStanding) lastStand.current = undefined;
    // 4. labels: one plain DOM layer, placed over the 3D world every frame
    const { width, height } = size;
    // "Enter · Stop at …" over your own Drifter when it stands on a glowing place
    const pe = promptEl.current;
    if (pe) {
      const here = L.canSteer && !walker.moving && walker.node && !isExit(walker.node) && lit.has(walker.node) ? walker.node : null;
      hereRef.current = here;
      if (here) {
        const name = anchors.find((a) => a.key === `place:${here}`)?.text ?? here;
        if (pe.dataset.at !== here) {
          pe.dataset.at = here;
          pe.innerHTML = L.keys ? `<kbd>Enter</kbd> Play here: <b></b>` : `★ Play here: <b></b> · press <kbd>STOP</kbd> on your phone`;
          pe.querySelector('b')!.textContent = name;
        }
        tmp.copy(walker.position);
        tmp.y += def.drifterHeight * 1.5;
        tmp.project(camera);
        pe.style.transform = `translate(-50%, -100%) translate(${((tmp.x + 1) / 2) * width}px, ${((1 - tmp.y) / 2) * height}px)`;
        pe.classList.add('on');
      } else {
        pe.classList.remove('on');
        delete pe.dataset.at;
      }
    }
    for (const a of anchors) {
      const el = labelEls.current.get(a.key);
      if (!el) continue;
      const k = a.grow ? Math.min(1.7, 1 + Math.max(0, a.pos.distanceTo(camera.position) - 5) * 0.035) : 1;
      tmp.copy(a.pos);
      tmp.y += a.lift * k;
      tmp.project(camera);
      let px = ((tmp.x + 1) / 2) * width;
      let py = ((1 - tmp.y) / 2) * height;
      // exit signs stay whole on screen, pinned to the edge they lead off
      if (a.key.startsWith('exit:') && tmp.z < 1) {
        const hw = el.offsetWidth / 2 + 16;
        const hh = el.offsetHeight / 2 + 16;
        px = Math.max(hw, Math.min(width - hw, px));
        py = Math.max(hh + height * 0.08, Math.min(height - hh - height * 0.08, py));
        tmp.x = 0;
        tmp.y = 0;
      }
      const on = tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2;
      el.style.visibility = on ? 'visible' : 'hidden';
      if (on) el.style.transform = `translate(-50%, -50%) translate(${px}px, ${py}px)`;
    }
  });

  return (
    <>
      <PaintedSurface zone={zone} def={def} />
      <Beacons zone={zone} def={def} lit={lit} echo={echoRef} grey={greyRef} here={hereRef} />
      <Suspense fallback={null}>
        {followed && <Drifter walker={walker} character={followed.character} height={def.drifterHeight} colour={colour(followed.character)} />}
        {spots.map(({ s, pos }) => (
          <Drifter key={s.id} walker={{ position: pos, moving: false, facing: pos.x > 0 ? -1 : 1 }} character={s.character} height={def.drifterHeight} colour={colour(s.character)} />
        ))}
      </Suspense>
      <Atmosphere zone={zone} def={def} />
      <CameraRig def={def} mode="follow" target={() => walker.position} close={() => live.current.keys} />
      <EffectComposer>
        <Bloom intensity={0.35} luminanceThreshold={0.82} luminanceSmoothing={0.15} mipmapBlur />
        <Vignette offset={0.3} darkness={0.45} />
      </EffectComposer>
    </>
  );
}

interface Stander {
  id: string;
  name: string;
  character: string;
  seat: number;
  at: string;
  connected: boolean;
}
interface Spot {
  s: Stander;
  pos: THREE.Vector3;
}
interface Anchor {
  key: string;
  text: string;
  cls: string;
  colour?: string;
  pos: THREE.Vector3;
  /** metres above the point */
  lift: number;
  /** follows the Drifter's "far ones are drawn larger" scaling */
  grow: boolean;
}

/** People sharing a place stand side by side, leaving the middle for the walking Drifter. */
function standingSpots(standers: Stander[], zone: ZoneData, def: ZoneDef): Spot[] {
  const here = standers.filter((s) => s.at in def.places).sort((a, b) => a.seat - b.seat);
  const byPlace = new Map<string, Stander[]>();
  for (const s of here) byPlace.set(s.at, [...(byPlace.get(s.at) ?? []), s]);
  const out: Spot[] = [];
  for (const [place, group] of byPlace) {
    const base = nodePoint(zone, def, place);
    const gap = def.drifterHeight * 0.55 * Math.max(1, base.length() / 12);
    group.forEach((s, i) => {
      const slot = (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1);
      out.push({ s, pos: base.clone().add(new THREE.Vector3(slot * gap, 0, 0)) });
    });
  }
  return out;
}

const ACT_KEY: Record<string, string> = { harvest: 'H', solve: 'P', restore: 'R', steal: 'T', block: 'B' };

/**
 * The game explaining itself, like a third-person game's HUD: a card at the top saying what to do
 * now (the rulebook, step by step, with your own numbers), and at the bottom right the keys for
 * this moment: walking keys while you walk, then the actions as buttons with what each one does.
 */
function Coach({ mine, acting }: { mine: boolean; acting: boolean }) {
  const solo = useSolo();
  const tip = solo.tip;
  const actions = solo.actions;
  return (
    <>
      {tip && (
        <div className={`coach${mine ? ' mine' : ''}`} key={tip.title}>
          <b>{tip.title}</b>
          {tip.lines.slice(0, mine ? 2 : 1).map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>
      )}
      {mine && !acting && (
        <div className="key-hints">
          <span className="kh-title">Explore</span>
          {(
            [
              [['↑', '↓', '←', '→'], 'Walk along the paths'],
              [['Shift'], 'Run'],
              [['Enter'], 'Stop on a glowing place'],
              [['Click'], 'Go straight to a glowing place'],
            ] as [string[], string][]
          ).map(([keys, what]) => (
            <span key={what} className="kh">
              {keys.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
              {what}
            </span>
          ))}
        </div>
      )}
      {mine && acting && actions && (
        <div className="action-bar">
          <span className="kh-title">Choose one action</span>
          {actions.map((a) => (
            <button key={a.act} className={`act${a.ok ? '' : ' off'}`} disabled={!a.ok} onClick={() => askAct(a.act)} title={a.hint}>
              <kbd>{ACT_KEY[a.act]}</kbd>
              <b>{a.label}</b>
              <small>{a.hint}</small>
            </button>
          ))}
          <button className="act end" onClick={() => askAct('pass')}>
            <kbd>E</kbd>
            <b>End turn</b>
            <small>without acting</small>
          </button>
        </div>
      )}
    </>
  );
}
