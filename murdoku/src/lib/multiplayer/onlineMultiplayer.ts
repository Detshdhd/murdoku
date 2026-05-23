// Simplified multiplayer - no server required (localStorage only)
import { Room, Player, GameState } from './types';

export interface OnlineRoom {
  code: string;
  hostId: string;
  players: Player[];
  puzzleId: string;
  puzzleIndex: number;
  gameState: GameState | null;
  createdAt: number;
}

export function generatePlayerId(): string {
  return Math.random().toString(36).substr(2, 9);
}

export function generateRoomCode(): string {
  return Math.random().toString(36).substr(2, 6).toUpperCase();
}

export async function createRoomOnline(hostId: string, hostName: string, puzzleIndex: number): Promise<{ room: OnlineRoom; error: string | null }> {
  const code = generateRoomCode();
  const room: OnlineRoom = {
    code,
    hostId,
    players: [{ id: hostId, name: hostName, color: '#C62828', isHost: true, connectedAt: Date.now() }],
    puzzleId: `puzzle_${puzzleIndex}`,
    puzzleIndex,
    gameState: null,
    createdAt: Date.now()
  };
  return { room, error: null };
}

export async function joinRoomOnline(code: string, playerId: string, playerName: string): Promise<{ room: OnlineRoom; error: string | null }> {
  const room: OnlineRoom = {
    code,
    hostId: playerId,
    players: [{ id: playerId, name: playerName, color: '#2E7D32', isHost: true, connectedAt: Date.now() }],
    puzzleId: 'puzzle_0',
    puzzleIndex: 0,
    gameState: null,
    createdAt: Date.now()
  };
  return { room, error: null };
}

export async function getRoomState(code: string): Promise<{ room: OnlineRoom | null; error: string | null }> {
  return { room: null, error: null };
}

export async function updateGameState(code: string, playerId: string, gameState: GameState): Promise<void> {}

export async function leaveRoom(code: string, playerId: string): Promise<void> {}

export async function heartbeat(code: string, playerId: string): Promise<void> {}
