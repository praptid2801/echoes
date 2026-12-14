/**
 * Shape checks for everything a phone can send. The engine re-checks every rule;
 * this layer only guarantees the server never touches malformed or oversized input.
 */
import { CHARACTER_IDS, PUZZLE_TYPES, type CharacterId, type Command } from '@tides/shared';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isInt = (v: unknown, min = -1e6, max = 1e6): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isPos = (v: unknown) => isObj(v) && isInt(v.x, 0, 50) && isInt(v.y, 0, 50);
const id = (v: unknown) => isStr(v, 64) && (v as string).length > 0;

/** Returns the command, or an error message. */
export function parseCommand(raw: unknown): Command | string {
  if (!isObj(raw) || typeof raw.type !== 'string') return 'Invalid command.';
  const c = raw as Record<string, unknown>;
  const pick = (): Command | null => {
    switch (c.type) {
      case 'move':
        return isPos(c.to) ? { type: 'move', to: { x: (c.to as any).x, y: (c.to as any).y } } : null;
      case 'harvest':
      case 'pass':
        return { type: c.type };
      case 'solve':
        return (PUZZLE_TYPES as readonly string[]).includes(c.puzzleType as string)
          ? { type: 'solve', puzzleType: c.puzzleType as any }
          : null;
      case 'restore':
      case 'block':
        return isPos(c.at) ? { type: c.type, at: { x: (c.at as any).x, y: (c.at as any).y } } : null;
      case 'steal':
        return id(c.targetId) ? { type: 'steal', targetId: c.targetId as string } : null;
      case 'puzzleAnswer':
        return isStr(c.answer, 200) ? { type: 'puzzleAnswer', answer: c.answer as string } : null;
      case 'troopVote':
        return typeof c.yes === 'boolean' ? { type: 'troopVote', yes: c.yes } : null;
      case 'offerTrade':
        return id(c.to) && isInt(c.give, 0, 99) && isInt(c.want, 0, 99) && (c.note === undefined || isStr(c.note, 120))
          ? { type: 'offerTrade', to: c.to as string, give: c.give as number, want: c.want as number, note: c.note as string | undefined }
          : null;
      case 'respondTrade':
        return id(c.tradeId) && typeof c.accept === 'boolean'
          ? { type: 'respondTrade', tradeId: c.tradeId as string, accept: c.accept }
          : null;
      case 'cancelTrade':
        return id(c.tradeId) ? { type: 'cancelTrade', tradeId: c.tradeId as string } : null;
      case 'guessRule':
        return isInt(c.shift, 0, 10) && id(c.ruleId) ? { type: 'guessRule', shift: c.shift as number, ruleId: c.ruleId as string } : null;
      case 'chooseTide':
        return id(c.ruleId) ? { type: 'chooseTide', ruleId: c.ruleId as string } : null;
      case 'chat':
        return isStr(c.text, 200) ? { type: 'chat', text: c.text as string } : null;
    }
    return null;
  };
  return pick() ?? 'Invalid command.';
}

export function parseCharacter(raw: unknown): { character: CharacterId | null } | { error: string } {
  if (!isObj(raw)) return { error: 'Invalid request.' };
  if (raw.character === null) return { character: null };
  return (CHARACTER_IDS as readonly string[]).includes(raw.character as string)
    ? { character: raw.character as CharacterId }
    : { error: 'Unknown character.' };
}

export function parseCommandMsg(raw: unknown): { id: string; cmd: Command } | string {
  if (!isObj(raw) || !id(raw.id)) return 'Invalid command.';
  const cmd = parseCommand(raw.cmd);
  return typeof cmd === 'string' ? cmd : { id: raw.id as string, cmd };
}

export function cleanName(raw: unknown): string {
  return typeof raw === 'string' ? raw.slice(0, 40) : '';
}
