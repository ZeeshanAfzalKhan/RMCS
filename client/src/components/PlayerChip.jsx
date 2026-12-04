import React from 'react';
import BotBadge from './BotBadge.jsx';

/**
 * One player in the in-game rail: token, name, a short stat line and status
 * badges. `active` marks whose turn it is.
 */
export default function PlayerChip({ player, isMe, active, token, stat }) {
  return (
    <div
      className={`flex items-center gap-2.5 rounded-tile border px-2.5 py-2 bg-surface transition ${
        active ? 'border-brass ring-2 ring-brass/40 shadow-lift' : 'border-line'
      } ${player.connected === false ? 'opacity-55' : ''}`}
      aria-current={active ? 'true' : undefined}
    >
      {token}
      <div className="min-w-0 flex-1">
        <p className="font-bold text-sm leading-tight truncate">
          {player.name}
          {isMe && <span className="font-normal text-muted"> (you)</span>}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
          {stat && <span className="text-xs text-muted">{stat}</span>}
          {player.isBot && <BotBadge difficulty={player.difficulty} />}
          {player.connected === false && <span className="chip bg-danger/15 text-danger">offline</span>}
        </div>
      </div>
      {active && <span className="sr-only">Current turn</span>}
    </div>
  );
}
