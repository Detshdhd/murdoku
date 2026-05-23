// Multiplayer Types for Murdoku

export interface Player {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  connectedAt: number;
}

export interface Room {
  code: string;
  hostId: string;
  players: Player[];
  puzzleId: string;
  puzzleIndex: number;
  createdAt: number;
}

export interface GameState {
  board: BoardCell[][];
  placed: Record<string, { r: number; c: number }>;
  elapsedSeconds: number;
  clueStruck: Record<string, boolean>;
}

export interface BoardCell {
  occupant: string | null;
  xMark: boolean;
  autoXSource: string | null;
  notes: string[];
  autoXDistance: number;
}

export type MessageType = 
  | 'create_room'
  | 'join_room'
  | 'leave_room'
  | 'player_joined'
  | 'player_left'
  | 'game_state_update'
  | 'place_character'
  | 'remove_character'
  | 'toggle_x'
  | 'toggle_note'
  | 'submit_answer'
  | 'game_won'
  | 'error'
  | 'sync_state'
  | 'request_sync';

export interface WebSocketMessage {
  type: MessageType;
  payload: unknown;
  playerId?: string;
  roomCode?: string;
  timestamp: number;
}

export interface CreateRoomPayload {
  playerName: string;
  puzzleIndex: number;
}

export interface JoinRoomPayload {
  roomCode: string;
  playerName: string;
}

export interface PlaceCharacterPayload {
  characterId: string;
  row: number;
  col: number;
}

export interface RemoveCharacterPayload {
  characterId: string;
}

export interface ToggleXPayload {
  row: number;
  col: number;
}

export interface ToggleNotePayload {
  row: number;
  col: number;
  suspectId: string;
}

export const PLAYER_COLORS = [
  '#E53935', // Red
  '#1E88E5', // Blue
  '#43A047', // Green
  '#FB8C00', // Orange
  '#8E24AA', // Purple
  '#00ACC1', // Cyan
  '#F4511E', // Deep Orange
  '#5E35B1', // Deep Purple
];
