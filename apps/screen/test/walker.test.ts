/**
 * Walking with the arrows: you stop by yourself on a glowing place, letting go between places
 * settles you on the nearer one, and a way out of the painting that leads nowhere you can play
 * stays closed.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Route } from '../src/diorama/routes';
import { Walker } from '../src/diorama/walker';

// a straight line across the screen: exit ← west ― mid ― east
const X: Record<string, number> = { 'exit:far': -12, west: -6, mid: 0, east: 6 };
const line = (a: string, b: string): Route => {
  const points = Array.from({ length: 21 }, (_, i) => new THREE.Vector3(X[a] + ((X[b] - X[a]) * i) / 20, 0, 0));
  const dist = points.map((_, i) => (Math.abs(X[b] - X[a]) * i) / 20);
  return { a, b, points, dist, length: Math.abs(X[b] - X[a]) };
};
const routes = [line('exit:far', 'west'), line('west', 'mid'), line('mid', 'east')];
const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
cam.position.set(0, 0, 30);
cam.lookAt(0, 0, 0);
cam.updateMatrixWorld();

const RIGHT = new THREE.Vector2(1, 0);
const LEFT = new THREE.Vector2(-1, 0);
const NONE = new THREE.Vector2(0, 0);
const make = (start: string) => new Walker(routes, start, (id) => new THREE.Vector3(X[id], 0, 0));
/** hold a push for some seconds; returns any node arrived at */
function run(w: Walker, push: THREE.Vector2, seconds: number) {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    const a = w.update(0.05, push, cam);
    if (a) seen.push(a);
  }
  return seen;
}

describe('walking with the arrows', () => {
  it('stops by itself on a glowing place, and walks on after letting go', () => {
    const w = make('west');
    w.sticky = (n) => n === 'mid';
    run(w, NONE, 0.1);
    run(w, RIGHT, 10);
    expect(w.node).toBe('mid');
    run(w, NONE, 0.1);
    run(w, RIGHT, 10);
    expect(w.node).toBe('east');
  });

  it('letting go between two places settles on the nearer one', () => {
    const w = make('west');
    run(w, NONE, 0.1);
    run(w, RIGHT, 1.8); // a little over half way to mid
    expect(w.node).toBeNull();
    run(w, NONE, 5);
    expect(w.node).toBe('mid');
  });

  it('a closed way out is never walked through', () => {
    const w = make('mid');
    w.blocked = (n) => n === 'exit:far';
    run(w, NONE, 0.1);
    const seen = run(w, LEFT, 20);
    expect(seen).not.toContain('exit:far');
    run(w, NONE, 5);
    expect(w.node).toBe('west');
  });

  it('an open way out is walked through', () => {
    const w = make('west');
    run(w, NONE, 0.1);
    expect(run(w, LEFT, 20)).toContain('exit:far');
  });

  it('arriving in a painting while still pushing waits for the arrows to be let go', () => {
    const w = make('west');
    run(w, LEFT.clone().negate(), 0.5); // pushed from the first frame
    expect(w.node).toBe('west');
    run(w, NONE, 0.1);
    run(w, RIGHT, 0.5);
    expect(w.node).toBeNull();
  });
});
