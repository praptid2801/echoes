/**
 * Wire protocol between clients and the Colyseus room. Shared so client and server
 * can never disagree on message names or shapes.
 */
import type { CharacterId } from './config/characters';
import type { Command, GameEvent } from './engine/types';
import type { PrivateView, PublicView } from './engine/views';

export const ROOM_NAME = 'tides';

/** Join options. A host is the shared screen; a player is a phone. */
export type JoinOptions =
  | { role: 'host'; key?: string }
  | { role: 'player'; name?: string; key?: string };

/**
 * Sent privately once on join. `key` is a secret the client keeps in storage: if its
 * connection is lost for longer than the automatic reconnection window, joining again
 * with the same key reclaims the same seat (same player, same Echoes, same mission).
 */
export interface SeatMsg {
  role: 'host' | 'player';
  playerId: string | null;
  key: string;
  roomCode: string;
}

/** Client → server */
export const C2S = {
  chooseCharacter: 'chooseCharacter', // { character: CharacterId | null }
  startGame: 'startGame', // host only
  command: 'command', // { id: string; cmd: Command }
  continueChapter: 'continueChapter', // host only
  endGame: 'endGame', // host only
  addBot: 'addBot', // host only, lobby: adds a computer player
  removeBot: 'removeBot', // host only, lobby: { playerId }
  ping: 'ping',
} as const;

export interface ChooseCharacterMsg {
  character: CharacterId | null;
}

export interface CommandMsg {
  /** client-generated id; duplicates (e.g. double taps, resends) are ignored */
  id: string;
  cmd: Command;
}

/** Server → client */
export const S2C = {
  public: 'public', // PublicView
  private: 'private', // PrivateView
  events: 'events', // GameEvent[]
  error: 'error', // { message, commandId? }
  ack: 'ack', // { commandId }
  seat: 'seat', // SeatMsg
  pong: 'pong', // { t }
} as const;

export interface ErrorMsg {
  message: string;
  commandId?: string;
}

export type { PublicView, PrivateView, GameEvent };
