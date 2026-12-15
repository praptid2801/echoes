import { describe, expect, it } from 'vitest';
import { cleanName, cleanSteer, parseCmd } from '../src';

describe('protocol validation', () => {
  it('cleans names', () => {
    expect(cleanName('  Ada   <b>Lovelace</b> the great  ')).toBe('Ada bLovelace/b');
    expect(cleanName(42)).toBe('');
  });
  it('clamps steering to the unit circle and rejects junk', () => {
    expect(cleanSteer({ x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 });
    expect(cleanSteer({ x: NaN, y: 'a' })).toEqual({ x: 0, y: 0 });
    expect(cleanSteer(null)).toEqual({ x: 0, y: 0 });
  });
  it('accepts well-formed commands and rejects the rest', () => {
    expect(parseCmd({ id: 'a1', cmd: { type: 'move', to: 'f.lily' } })).toEqual({ id: 'a1', cmd: { type: 'move', to: 'f.lily' } });
    expect(parseCmd({ id: 'a2', cmd: { type: 'solve', puzzleType: 'riddle', extra: 1 } })).toEqual({ id: 'a2', cmd: { type: 'solve', puzzleType: 'riddle' } });
    expect(parseCmd({ id: 'a3', cmd: { type: 'solve', puzzleType: 'chess' } })).toBe('Malformed command.');
    expect(parseCmd({ id: 'a4', cmd: { type: 'offerTrade', to: 'p', give: -1, want: 2 } })).toBe('Malformed command.');
    expect(parseCmd({ id: 'a5', cmd: { type: 'launch' } })).toBe('Unknown command.');
    expect(parseCmd({ cmd: { type: 'pass' } })).toBe('Malformed command.');
  });
});
