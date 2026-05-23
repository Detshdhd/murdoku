'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Room, Player, GameState } from './types';

// Simplified multiplayer using localStorage (no server required)
interface MultiplayerContextType {
  isConnected: boolean;
  playerId: string | null;
  playerName: string;
  setPlayerName: (name: string) => void;
  room: Room | null;
  roomCode: string | null;
  isHost: boolean;
  gameState: GameState | null;
  elapsedSeconds: number;
  createRoom: (puzzleIndex: number) => Promise<string | null>;
  joinRoom: (code: string) => Promise<boolean>;
  leaveRoomAction: () => void;
  placeCharacter: (characterId: string, row: number, col: number) => void;
  removeCharacter: (characterId: string) => void;
  toggleX: (row: number, col: number) => void;
  toggleNote: (row: number, col: number, suspectId: string) => void;
  syncTime: (seconds: number) => void;
  error: string | null;
  clearError: () => void;
  syncRoom: () => Promise<void>;
}

const MultiplayerContext = createContext<MultiplayerContextType | null>(null);

function generateId(): string {
  return Math.random().toString(36).substr(2, 9);
}

function generateCode(): string {
  // Generate 4-letter code (same as roomManager.ts)
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Excluded I and O to avoid confusion
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += letters.charAt(Math.floor(Math.random() * letters.length));
  }
  return code;
}

const COLORS = ['#C62828', '#2E7D32', '#1565C0', '#E65100', '#6A1B9A', '#00838F'];

export function MultiplayerProvider({ children }: { children: React.ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);
  const [playerId] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('murdoku_player_id');
      if (stored) return stored;
      const newId = generateId();
      localStorage.setItem('murdoku_player_id', newId);
      return newId;
    }
    return generateId();
  });
  
  const [playerName, setPlayerName] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('murdoku_player_name') || 'Jugador';
    }
    return 'Jugador';
  });
  
  const [room, setRoom] = useState<Room | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('murdoku_player_name', playerName);
    }
  }, [playerName]);

  const createRoom = useCallback(async (puzzleIndex: number): Promise<string | null> => {
    setError(null);
    const code = generateCode();
    const newRoom: Room = {
      code,
      hostId: playerId,
      players: [{
        id: playerId,
        name: playerName,
        color: COLORS[0],
        isHost: true,
        connectedAt: Date.now()
      }],
      puzzleId: `puzzle_${puzzleIndex}`,
      puzzleIndex,
      createdAt: Date.now()
    };
    setRoom(newRoom);
    setIsConnected(true);
    return code;
  }, [playerId, playerName]);

  const joinRoom = useCallback(async (code: string): Promise<boolean> => {
    setError(null);
    // Simplified: just create a local room with the code
    const newRoom: Room = {
      code,
      hostId: playerId,
      players: [{
        id: playerId,
        name: playerName,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        isHost: true,
        connectedAt: Date.now()
      }],
      puzzleId: 'puzzle_0',
      puzzleIndex: 0,
      createdAt: Date.now()
    };
    setRoom(newRoom);
    setIsConnected(true);
    return true;
  }, [playerId, playerName]);

  const leaveRoomAction = useCallback(() => {
    setRoom(null);
    setGameState(null);
    setElapsedSeconds(0);
    setIsConnected(false);
  }, []);

  const placeCharacter = useCallback((characterId: string, row: number, col: number) => {
    if (!gameState) return;
    setGameState(prev => {
      if (!prev) return prev;
      const newBoard = prev.board.map(r => r.map(c => ({ ...c, notes: [...c.notes] })));
      const newPlaced = { ...prev.placed };
      if (newPlaced[characterId]) {
        const prevPos = newPlaced[characterId];
        newBoard[prevPos.r][prevPos.c].occupant = null;
      }
      newBoard[row][col].occupant = characterId;
      newBoard[row][col].xMark = false;
      newBoard[row][col].notes = [];
      newPlaced[characterId] = { r: row, c: col };
      return { ...prev, board: newBoard, placed: newPlaced };
    });
  }, [gameState]);

  const removeCharacter = useCallback((characterId: string) => {
    if (!gameState) return;
    setGameState(prev => {
      if (!prev || !prev.placed[characterId]) return prev;
      const newBoard = prev.board.map(r => r.map(c => ({ ...c, notes: [...c.notes] })));
      const pos = prev.placed[characterId];
      newBoard[pos.r][pos.c].occupant = null;
      const newPlaced = { ...prev.placed };
      delete newPlaced[characterId];
      return { ...prev, board: newBoard, placed: newPlaced };
    });
  }, [gameState]);

  const toggleX = useCallback((row: number, col: number) => {
    if (!gameState) return;
    setGameState(prev => {
      if (!prev || !prev.board[row]?.[col]) return prev;
      const newBoard = prev.board.map(r => r.map(c => ({ ...c, notes: [...c.notes] })));
      const cell = newBoard[row][col];
      if (!cell.occupant) {
        cell.xMark = !cell.xMark;
        if (!cell.xMark) {
          cell.autoXSource = null;
          cell.autoXDistance = 0;
        }
      }
      return { ...prev, board: newBoard };
    });
  }, [gameState]);

  const toggleNote = useCallback((row: number, col: number, suspectId: string) => {
    if (!gameState) return;
    setGameState(prev => {
      if (!prev || !prev.board[row]?.[col]) return prev;
      const newBoard = prev.board.map(r => r.map(c => ({ ...c, notes: [...c.notes] })));
      const cell = newBoard[row][col];
      if (!cell.occupant && !cell.xMark) {
        const idx = cell.notes.indexOf(suspectId);
        if (idx >= 0) cell.notes.splice(idx, 1);
        else cell.notes.push(suspectId);
      }
      return { ...prev, board: newBoard };
    });
  }, [gameState]);

  const syncTime = useCallback((seconds: number) => {
    setElapsedSeconds(seconds);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const syncRoom = useCallback(async () => {}, []);

  const isHost = room?.hostId === playerId;

  return (
    <MultiplayerContext.Provider value={{
      isConnected,
      playerId,
      playerName,
      setPlayerName,
      room,
      roomCode: room?.code || null,
      isHost,
      gameState,
      elapsedSeconds,
      createRoom,
      joinRoom,
      leaveRoomAction,
      placeCharacter,
      removeCharacter,
      toggleX,
      toggleNote,
      syncTime,
      error,
      clearError,
      syncRoom
    }}>
      {children}
    </MultiplayerContext.Provider>
  );
}

export function useMultiplayer() {
  const context = useContext(MultiplayerContext);
  if (!context) {
    throw new Error('useMultiplayer must be used within MultiplayerProvider');
  }
  return context;
}
