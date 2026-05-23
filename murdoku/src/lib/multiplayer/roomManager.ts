// Multiplayer Room Manager - In-memory room management

import { Room, Player, GameState, BoardCell } from './types';

// In-memory storage (resets on server restart - use Redis for production)
const rooms = new Map<string, Room>();
const playerRooms = new Map<string, string>(); // playerId -> roomCode
const gameStates = new Map<string, GameState>();

// Generate a 4-letter room code
export function generateRoomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Excluded I and O to avoid confusion
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += letters.charAt(Math.floor(Math.random() * letters.length));
  }
  return code;
}

// Create a new room
export function createRoom(hostId: string, playerName: string, puzzleIndex: number): Room {
  let code = generateRoomCode();
  
  // Ensure unique code
  while (rooms.has(code)) {
    code = generateRoomCode();
  }
  
  const hostPlayer: Player = {
    id: hostId,
    name: playerName,
    color: '#E53935', // Host is red
    isHost: true,
    connectedAt: Date.now(),
  };
  
  const room: Room = {
    code,
    hostId,
    players: [hostPlayer],
    puzzleId: `puzzle_${getPuzzleSize(puzzleIndex)}_${puzzleIndex}`,
    puzzleIndex,
    createdAt: Date.now(),
  };
  
  rooms.set(code, room);
  playerRooms.set(hostId, code);
  
  // Initialize empty game state
  gameStates.set(code, createEmptyGameState(getPuzzleSize(puzzleIndex)));
  
  return room;
}

function getPuzzleSize(puzzleIndex: number): number {
  const sizes = [6, 6, 6, 6, 6, 7, 7, 7, 8, 8, 9, 9, 9, 10, 10, 11, 11, 11, 12, 12, 12, 12, 12];
  return sizes[puzzleIndex] || 6;
}

function createEmptyGameState(size: number): GameState {
  const board: BoardCell[][] = [];
  for (let r = 0; r < size; r++) {
    const row: BoardCell[] = [];
    for (let c = 0; c < size; c++) {
      row.push({
        occupant: null,
        xMark: false,
        autoXSource: null,
        notes: [],
        autoXDistance: 0,
      });
    }
    board.push(row);
  }
  return {
    board,
    placed: {},
    elapsedSeconds: 0,
    clueStruck: {},
  };
}

// Join an existing room
export function joinRoom(code: string, playerId: string, playerName: string): Room | null {
  const room = rooms.get(code.toUpperCase());
  if (!room) return null;
  
  // Check if player already in room
  const existingPlayer = room.players.find(p => p.id === playerId);
  if (existingPlayer) return room;
  
  // Check room capacity (max 4 players)
  if (room.players.length >= 4) return null;
  
  const player: Player = {
    id: playerId,
    name: playerName,
    color: getColorForPlayer(room.players.length),
    isHost: false,
    connectedAt: Date.now(),
  };
  
  room.players.push(player);
  playerRooms.set(playerId, code.toUpperCase());
  
  return room;
}

function getColorForPlayer(index: number): string {
  const colors = ['#1E88E5', '#43A047', '#FB8C00', '#8E24AA'];
  return colors[index % colors.length];
}

// Leave a room
export function leaveRoom(playerId: string): { roomCode: string; newHostId?: string } | null {
  const roomCode = playerRooms.get(playerId);
  if (!roomCode) return null;
  
  const room = rooms.get(roomCode);
  if (!room) return null;
  
  const playerIndex = room.players.findIndex(p => p.id === playerId);
  if (playerIndex === -1) return null;
  
  const wasHost = room.players[playerIndex].isHost;
  room.players.splice(playerIndex, 1);
  playerRooms.delete(playerId);
  
  let newHostId: string | undefined;
  
  // If host left, assign new host
  if (wasHost && room.players.length > 0) {
    room.players[0].isHost = true;
    room.players[0].color = '#E53935';
    room.hostId = room.players[0].id;
    newHostId = room.players[0].id;
  }
  
  // Delete room if empty
  if (room.players.length === 0) {
    rooms.delete(roomCode);
    gameStates.delete(roomCode);
  }
  
  return { roomCode, newHostId };
}

// Get room by code
export function getRoom(code: string): Room | undefined {
  return rooms.get(code.toUpperCase());
}

// Get room by player ID
export function getRoomByPlayer(playerId: string): Room | undefined {
  const roomCode = playerRooms.get(playerId);
  if (!roomCode) return undefined;
  return rooms.get(roomCode);
}

// Get game state
export function getGameState(roomCode: string): GameState | undefined {
  return gameStates.get(roomCode.toUpperCase());
}

// Update game state
export function updateGameState(roomCode: string, state: Partial<GameState>): GameState | undefined {
  const current = gameStates.get(roomCode.toUpperCase());
  if (!current) return undefined;
  
  const updated = { ...current, ...state };
  gameStates.set(roomCode.toUpperCase(), updated);
  return updated;
}

// Update board cell
export function updateBoardCell(
  roomCode: string, 
  row: number, 
  col: number, 
  cell: Partial<BoardCell>
): BoardCell | null {
  const state = gameStates.get(roomCode.toUpperCase());
  if (!state || !state.board[row] || !state.board[row][col]) return null;
  
  state.board[row][col] = { ...state.board[row][col], ...cell };
  return state.board[row][col];
}

// Place a character
export function placeCharacter(
  roomCode: string,
  characterId: string,
  row: number,
  col: number
): boolean {
  const state = gameStates.get(roomCode.toUpperCase());
  if (!state) return false;
  
  // Remove from previous position if exists
  if (state.placed[characterId]) {
    const prev = state.placed[characterId];
    if (state.board[prev.r] && state.board[prev.r][prev.c]) {
      state.board[prev.r][prev.c].occupant = null;
    }
  }
  
  // Place at new position
  state.board[row][col].occupant = characterId;
  state.board[row][col].xMark = false;
  state.board[row][col].autoXSource = null;
  state.board[row][col].notes = [];
  state.placed[characterId] = { r: row, c: col };
  
  return true;
}

// Remove a character
export function removeCharacter(roomCode: string, characterId: string): boolean {
  const state = gameStates.get(roomCode.toUpperCase());
  if (!state || !state.placed[characterId]) return false;
  
  const pos = state.placed[characterId];
  if (state.board[pos.r] && state.board[pos.r][pos.c]) {
    state.board[pos.r][pos.c].occupant = null;
  }
  
  delete state.placed[characterId];
  return true;
}

// Set elapsed time
export function setElapsedTime(roomCode: string, seconds: number): void {
  const state = gameStates.get(roomCode.toUpperCase());
  if (state) {
    state.elapsedSeconds = seconds;
  }
}

// Get all rooms (for debugging)
export function getAllRooms(): Room[] {
  return Array.from(rooms.values());
}
