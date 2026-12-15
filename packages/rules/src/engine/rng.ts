/**
 * Seeded PRNG (mulberry32). The state lives inside GameState so a whole game is
 * reproducible from its seed, which makes tests and bug reports deterministic.
 */
export interface RngHost {
  rngState: number;
}

export function nextRandom(host: RngHost): number {
  let t = (host.rngState = (host.rngState + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(host: RngHost, maxExclusive: number): number {
  return Math.floor(nextRandom(host) * maxExclusive);
}

export function pick<T>(host: RngHost, items: readonly T[]): T {
  return items[randInt(host, items.length)];
}

export function shuffle<T>(host: RngHost, items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(host, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function seedFrom(input: string | number): number {
  if (typeof input === 'number') return input | 0;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  return h | 0;
}
