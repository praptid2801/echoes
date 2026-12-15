/**
 * Walkable routes: smooth curves drawn along the painted paths (in the painting's pixels),
 * lifted onto the painted surface. Feet stay exactly on the art.
 */
import * as THREE from 'three';
import type { Px, ZoneDef } from '../zones/types';
import { unproject, type ZoneData } from './zone';

export interface Route {
  a: string;
  b: string;
  /** surface points from a to b, evenly spaced */
  points: THREE.Vector3[];
  /** cumulative length at each point, metres */
  dist: number[];
  length: number;
}

/** Node id of an exit ("exit:heart2" → "exit:heart2"), and the place it leads to ("heart"). */
export const exitTarget = (id: string) => id.replace(/^exit:/, '').replace(/\d+$/, '');
export const isExit = (id: string) => id.startsWith('exit:');

export function nodePixel(def: ZoneDef, id: string): Px {
  const p = isExit(id) ? def.exits[id] : def.places[id];
  if (!p) throw new Error(`${def.id}: unknown node ${id}`);
  return p;
}

/** Centripetal Catmull–Rom through pixel points, sampled every ~`step` px. */
function smoothPixels(pts: Px[], step = 6): Px[] {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false,
    'centripetal',
  );
  const len = curve.getLength();
  const n = Math.max(2, Math.ceil(len / step));
  return curve.getSpacedPoints(n).map((v) => [v.x, v.y] as Px);
}

/**
 * How far from the camera a node stands. Places stand on the paint. An exit often looks through
 * an opening into the far distance, so it is kept near the place it leaves from.
 */
function nodeDistance(zone: ZoneData, def: ZoneDef, id: string): number {
  const [x, y] = nodePixel(def, id);
  const d = unproject(zone, x, y).length();
  if (!isExit(id)) return d;
  const r = def.routes.find((o) => o.a === id || o.b === id);
  const from = r && (r.a === id ? r.b : r.a);
  if (!from || isExit(from)) return d;
  const df = nodeDistance(zone, def, from);
  return THREE.MathUtils.clamp(d, df * 0.75, df * 1.3);
}

/**
 * Where a route crosses a painted depth edge (swimming across open water, stepping off a ledge),
 * neighbouring points leap metres apart. There the Drifter glides instead: her distance is the
 * nearest paint around her (so nothing painted covers her), smoothed. Points only slide along
 * the camera ray, so on screen the route is unchanged. Routes on continuous ground are untouched.
 */
function glideOverGaps(points: THREE.Vector3[], window = 8): void {
  const n = points.length;
  const d = points.map((p) => p.length());
  let leap = 0;
  for (let i = 1; i < n; i++) leap = Math.max(leap, Math.abs(d[i] - d[i - 1]));
  if (leap < 1.5 || n < 4) return;
  const near = d.map((_, i) => Math.min(...d.slice(Math.max(0, i - window), i + window + 1)));
  const smooth = near.map((_, i) => {
    const part = near.slice(Math.max(0, i - window), i + window + 1);
    return part.reduce((a, b) => a + b, 0) / part.length;
  });
  for (let i = 1; i < n - 1; i++) {
    // ends stay exactly on their nodes
    const w = Math.min(1, i / 5, (n - 1 - i) / 5);
    points[i].setLength(THREE.MathUtils.lerp(d[i], smooth[i], w));
  }
}

export function buildRoutes(zone: ZoneData, def: ZoneDef): Route[] {
  return def.routes.map(({ a, b, via }) => {
    const px = smoothPixels([nodePixel(def, a), ...via, nodePixel(def, b)]);
    // a route never strays nearer or farther than its two ends: where the painted path passes
    // a gap (the sea wall seen between arches) the Drifter keeps to her own depth
    const da = nodeDistance(zone, def, a);
    const db = nodeDistance(zone, def, b);
    const lo = Math.min(da, db) * 0.85;
    const hi = Math.max(da, db) * 1.15;
    const points = px.map(([x, y], i) => {
      const p = unproject(zone, x, y);
      const want = i === 0 ? da : i === px.length - 1 ? db : THREE.MathUtils.clamp(p.length(), lo, hi);
      return p.setLength(want);
    });
    glideOverGaps(points);
    const dist = [0];
    for (let i = 1; i < points.length; i++) dist.push(dist[i - 1] + points[i].distanceTo(points[i - 1]));
    return { a, b, points, dist, length: dist[dist.length - 1] };
  });
}

/** Point and direction at distance `s` along a route. */
export function along(r: Route, s: number, out = new THREE.Vector3(), dir?: THREE.Vector3): THREE.Vector3 {
  const d = Math.max(0, Math.min(r.length, s));
  let i = 1;
  while (i < r.dist.length - 1 && r.dist[i] < d) i++;
  const t = (d - r.dist[i - 1]) / Math.max(1e-6, r.dist[i] - r.dist[i - 1]);
  out.lerpVectors(r.points[i - 1], r.points[i], t);
  if (dir) dir.subVectors(r.points[i], r.points[i - 1]).normalize();
  return out;
}

export function nodePoint(zone: ZoneData, def: ZoneDef, id: string): THREE.Vector3 {
  const [x, y] = nodePixel(def, id);
  return unproject(zone, x, y).setLength(nodeDistance(zone, def, id));
}
