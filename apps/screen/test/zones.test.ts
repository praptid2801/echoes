/** The painted routes must be exactly the world graph's links: what you can walk is what the rules allow. */
import { describe, expect, it } from 'vitest';
import { PLACES } from '@echoes/world';
import { exitTarget, isExit } from '../src/diorama/routes';
import { ZONE_DEFS } from '../src/zones';

const key = (a: string, b: string) => [a, b].sort().join(' ~ ');

describe.each(Object.values(ZONE_DEFS))('zone $id', (def) => {
  const here = new Set(Object.keys(def.places));

  it('holds exactly the places the world puts in it', () => {
    const world = PLACES.filter((p) => p.zone === def.id).map((p) => p.id).sort();
    expect([...here].sort()).toEqual(world);
  });

  it('has one route for every link, and no others', () => {
    const want = new Set<string>();
    for (const id of here) for (const to of PLACES.find((p) => p.id === id)!.links) want.add(key(id, here.has(to) ? to : 'exit:' + to));
    const got = def.routes.map((r) => key(isExit(r.a) ? 'exit:' + exitTarget(r.a) : r.a, isExit(r.b) ? 'exit:' + exitTarget(r.b) : r.b));
    expect(new Set(got).size).toBe(got.length);
    expect([...got].sort()).toEqual([...want].sort());
  });

  it('defines every exit a route uses', () => {
    for (const r of def.routes) for (const n of [r.a, r.b]) if (isExit(n)) expect(def.exits[n], n).toBeDefined();
  });
});

describe('the zones join up', () => {
  const zones = Object.values(ZONE_DEFS);
  it('every place in the world is painted somewhere', () => {
    const painted = new Set(zones.flatMap((z) => Object.keys(z.places)));
    expect(PLACES.filter((p) => !painted.has(p.id)).map((p) => p.id)).toEqual([]);
  });
  it('every exit leads into a zone with an exit back', () => {
    for (const z of zones)
      for (const r of z.routes)
        for (const [from, to] of [[r.a, r.b], [r.b, r.a]]) {
          if (!isExit(to)) continue;
          const there = zones.find((o) => exitTarget(to) in o.places);
          expect(there, `${z.id} ${to}`).toBeDefined();
          const back = there!.routes.some((o) => [o.a, o.b].some((n) => isExit(n) && exitTarget(n) === from));
          expect(back, `${there!.id} back to ${from}`).toBe(true);
        }
  });
});
