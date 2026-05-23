'use client';

import React from 'react';
import { useMultiplayer } from '@/lib/multiplayer/MultiplayerContext';

export default function ConnectedPlayers() {
  const { room, roomCode, isHost, playerName } = useMultiplayer();

  if (!room) return null;

  return (
    <div className="p-2 rounded-lg" style={{ background: '#F5F5F5' }}>
      <div className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#7A7068' }}>
        Sala: <span style={{ color: '#D2232A', fontFamily: 'monospace' }}>{roomCode}</span>
      </div>
      
      <div className="flex flex-wrap gap-1">
        {room.players.map((player) => (
          <div 
            key={player.id}
            className="flex items-center gap-1 px-2 py-1 rounded-full text-xs"
            style={{ background: player.color + '20', color: player.color }}
          >
            <div 
              className="w-2 h-2 rounded-full animate-pulse"
              style={{ background: player.color }}
            />
            <span className="font-medium">{player.name}</span>
            {player.isHost && (
              <span className="text-[8px]">👑</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
