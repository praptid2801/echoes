import { describe, expect, it } from 'vitest';
import { HEART_PLACE, PLACES, placeDef, placesWithin, REALMS, shortestRoutes, stepsBetween, ZONES } from '../src';

describe('world data', () => {
  it('has unique ids, known zones, and kinds that belong to their realm', () => {
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
    for (const p of PLACES) {
      expect(ZONES[p.zone]).toBeTruthy();
      if (p.realm !== 'heart') expect(REALMS[p.realm].kinds.map((k) => k.id)).toContain(p.kind);
      expect(p.links).not.toContain(p.id);
    }
  });

  it('keeps each realm in its own zones', () => {
    for (const p of PLACES)
      expect(p.zone.startsWith(p.realm === 'drowned' ? 'kingdom' : p.realm)).toBe(true);
  });
});

describe('steps between places', () => {
  it('counts links, not distance on screen', () => {
    expect(stepsBetween(HEART_PLACE, HEART_PLACE)).toBe(0);
    expect(stepsBetween(HEART_PLACE, 'f.bridge')).toBe(1);
    expect(stepsBetween(HEART_PLACE, 'f.rapids')).toBe(2);
    expect(stepsBetween('f.roots', 'k.cave')).toBe(1); // the root tunnel
  });

  it('the far corners of the world are a few turns apart, not one', () => {
    const far = Math.max(...PLACES.map((p) => stepsBetween(HEART_PLACE, p.id)));
    expect(far).toBeGreaterThanOrEqual(4);
    expect(far).toBeLessThanOrEqual(6);
  });

  it('walls stop movement through a place', () => {
    const open = placesWithin('f.falls', 2);
    expect(open.has('f.glowcap')).toBe(true);
    const walled = placesWithin('f.falls', 2, (id) => id === 'f.rapids' || id === 'f.toadstool');
    expect([...walled.keys()]).toEqual(['f.falls']);
  });

  it('lists every shortest route', () => {
    const routes = shortestRoutes('f.bridge', 'f.glowcap', 2).map((r) => r.join('>')).sort();
    expect(routes).toEqual(['f.path>f.glowcap', 'f.rapids>f.glowcap']);
    expect(shortestRoutes('f.bridge', 'f.fairy', 2)).toEqual([]);
    expect(placeDef('nowhere')).toBeUndefined();
  });
});
