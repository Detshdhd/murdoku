'use client';

import React, { useState } from 'react';
import { useMultiplayer } from '@/lib/multiplayer/MultiplayerContext';

interface MultiplayerLobbyProps {
  onStartGame: (puzzleIndex: number, isMultiplayer: boolean, roomCode?: string) => void;
  puzzleList: Array<{
    puzzleNumber: number;
    size: number;
    name: string;
    difficulty: string;
    diffColor: string;
    suspectCount: number;
    puzzleId: string;
  }>;
}

export default function MultiplayerLobby({ onStartGame, puzzleList }: MultiplayerLobbyProps) {
  const {
    playerName,
    setPlayerName,
    room,
    roomCode,
    isHost,
    createRoom,
    joinRoom,
    leaveRoomAction,
    error,
    clearError
  } = useMultiplayer();

  const [mode, setMode] = useState<'menu' | 'create' | 'join'>('menu');
  const [joinCode, setJoinCode] = useState('');
  const [selectedPuzzle, setSelectedPuzzle] = useState(0);
  const [copied, setCopied] = useState(false);

  const handleCreateRoom = async () => {
    const code = await createRoom(selectedPuzzle);
    if (code) {
      setMode('menu');
    }
  };

  const handleJoinRoom = async () => {
    if (joinCode.length === 4) {
      const success = await joinRoom(joinCode);
      if (success) {
        setMode('menu');
        if (room) {
          onStartGame(room.puzzleIndex, true, joinCode.toUpperCase());
        }
      }
    }
  };

  const handleStartMultiplayer = () => {
    if (room) {
      onStartGame(room.puzzleIndex, true, roomCode!);
    }
  };

  const copyCode = () => {
    if (roomCode) {
      navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // If in a room, show room info
  if (room) {
    return (
      <div className="p-4 rounded-xl" style={{ background: '#FFF', border: '2px solid #E0E0E0' }}>
        <div className="text-center mb-4">
          <div className="text-sm font-semibold uppercase tracking-wider mb-2" style={{ color: '#7A7068' }}>
            Sala Multijugador
          </div>
          
          {/* Room Code */}
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="text-4xl font-black tracking-widest" style={{ color: '#D2232A', fontFamily: 'monospace' }}>
              {roomCode}
            </div>
            <button
              onClick={copyCode}
              className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
              title="Copiar código"
            >
              {copied ? (
                <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              )}
            </button>
          </div>

          {/* Puzzle Info */}
          <div className="text-sm mb-4" style={{ color: '#1A1614' }}>
            Puzzle: <span className="font-semibold">{puzzleList[room.puzzleIndex]?.name || `Caso ${room.puzzleIndex + 1}`}</span>
          </div>
        </div>

        {/* Players */}
        <div className="mb-4">
          <div className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: '#7A7068' }}>
            Jugadores ({room.players.length}/4)
          </div>
          <div className="space-y-2">
            {room.players.map((player, idx) => (
              <div key={player.id} className="flex items-center gap-2 p-2 rounded-lg" style={{ background: '#F5F5F5' }}>
                <div 
                  className="w-3 h-3 rounded-full"
                  style={{ background: player.color }}
                />
                <span className="font-medium" style={{ color: '#1A1614' }}>
                  {player.name}
                </span>
                {player.isHost && (
                  <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: '#D2232A', color: '#FFF' }}>
                    Host
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Waiting message */}
        {room.players.length < 2 && (
          <div className="text-center text-sm mb-4 p-3 rounded-lg" style={{ background: '#FFF3E0', color: '#E65100' }}>
            Comparte el código con otro jugador para comenzar
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          {isHost && room.players.length >= 1 && (
            <button
              onClick={handleStartMultiplayer}
              className="flex-1 py-3 px-4 rounded-lg font-bold text-white transition-all hover:opacity-90"
              style={{ background: '#4CAF50' }}
            >
              Comenzar Juego
            </button>
          )}
          <button
            onClick={leaveRoomAction}
            className="py-3 px-4 rounded-lg font-medium transition-all hover:bg-gray-100"
            style={{ border: '2px solid #E0E0E0', color: '#7A7068' }}
          >
            Salir
          </button>
        </div>
      </div>
    );
  }

  // Menu mode
  if (mode === 'menu') {
    return (
      <div className="space-y-3">
        {/* Player Name Input */}
        <div className="p-4 rounded-xl" style={{ background: '#FFF', border: '2px solid #E0E0E0' }}>
          <label className="block text-sm font-semibold mb-2" style={{ color: '#7A7068' }}>
            Tu Nombre
          </label>
          <input
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Ingresa tu nombre"
            className="w-full px-4 py-2 rounded-lg border-2 focus:outline-none focus:border-[#D2232A]"
            style={{ borderColor: '#E0E0E0' }}
            maxLength={20}
          />
        </div>

        {/* Create Room */}
        <button
          onClick={() => setMode('create')}
          className="w-full p-4 rounded-xl font-bold text-white transition-all hover:opacity-90 flex items-center justify-center gap-2"
          style={{ background: '#D2232A' }}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Crear Sala Cooperativa
        </button>

        {/* Join Room */}
        <button
          onClick={() => setMode('join')}
          className="w-full p-4 rounded-xl font-bold transition-all hover:bg-gray-50 flex items-center justify-center gap-2"
          style={{ border: '2px solid #D2232A', color: '#D2232A' }}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
          </svg>
          Unirse con Código
        </button>
      </div>
    );
  }

  // Create mode
  if (mode === 'create') {
    return (
      <div className="p-4 rounded-xl" style={{ background: '#FFF', border: '2px solid #E0E0E0' }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-lg" style={{ color: '#1A1614' }}>Crear Sala</h3>
          <button
            onClick={() => setMode('menu')}
            className="p-1 rounded hover:bg-gray-100"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Puzzle Selection */}
        <div className="mb-4">
          <label className="block text-sm font-semibold mb-2" style={{ color: '#7A7068' }}>
            Selecciona un Caso
          </label>
          <select
            value={selectedPuzzle}
            onChange={(e) => setSelectedPuzzle(parseInt(e.target.value))}
            className="w-full px-4 py-2 rounded-lg border-2 focus:outline-none focus:border-[#D2232A]"
            style={{ borderColor: '#E0E0E0' }}
          >
            {puzzleList.map((p, i) => (
              <option key={i} value={i}>
                Caso {i + 1}: {p.name} ({p.difficulty})
              </option>
            ))}
          </select>
        </div>

        {/* Preview */}
        <div className="mb-4 p-3 rounded-lg" style={{ background: '#F5F5F5' }}>
          <div className="text-sm" style={{ color: '#7A7068' }}>
            {puzzleList[selectedPuzzle]?.name}
          </div>
          <div className="text-xs mt-1">
            Tablero {puzzleList[selectedPuzzle]?.size}×{puzzleList[selectedPuzzle]?.size} • {puzzleList[selectedPuzzle]?.difficulty}
          </div>
        </div>

        {/* Create Button */}
        <button
          onClick={handleCreateRoom}
          className="w-full py-3 px-4 rounded-lg font-bold text-white transition-all hover:opacity-90"
          style={{ background: '#4CAF50' }}
        >
          Crear Sala
        </button>

        {error && (
          <div className="mt-3 p-3 rounded-lg text-sm text-center" style={{ background: '#FFEBEE', color: '#D2232A' }}>
            {error}
          </div>
        )}
      </div>
    );
  }

  // Join mode
  if (mode === 'join') {
    return (
      <div className="p-4 rounded-xl" style={{ background: '#FFF', border: '2px solid #E0E0E0' }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-lg" style={{ color: '#1A1614' }}>Unirse a Sala</h3>
          <button
            onClick={() => setMode('menu')}
            className="p-1 rounded hover:bg-gray-100"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mb-4">
          <label className="block text-sm font-semibold mb-2" style={{ color: '#7A7068' }}>
            Código de 4 letras
          </label>
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 4))}
            placeholder="ABCD"
            className="w-full px-4 py-3 rounded-lg border-2 text-center text-2xl font-bold tracking-widest focus:outline-none focus:border-[#D2232A]"
            style={{ borderColor: '#E0E0E0', fontFamily: 'monospace' }}
            maxLength={4}
          />
        </div>

        <button
          onClick={handleJoinRoom}
          disabled={joinCode.length !== 4}
          className="w-full py-3 px-4 rounded-lg font-bold text-white transition-all hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: joinCode.length === 4 ? '#D2232A' : '#CCC' }}
        >
          Unirse
        </button>

        {error && (
          <div className="mt-3 p-3 rounded-lg text-sm text-center" style={{ background: '#FFEBEE', color: '#D2232A' }}>
            {error}
            <button onClick={clearError} className="ml-2 underline">Cerrar</button>
          </div>
        )}
      </div>
    );
  }

  return null;
}
