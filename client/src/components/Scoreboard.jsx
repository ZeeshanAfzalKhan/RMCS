import React from 'react';
import BotBadge from './BotBadge.jsx';

const MEDAL = ['🥇', '🥈', '🥉'];

export default function Scoreboard({ players, deltas = null, badges = null, unitLabel = '' }) {
  const sorted = [...players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  return (
    <div className="card-parchment">
      <h3 className="font-display font-bold text-maroon-700 text-lg mb-4 text-center">
        📊 Scoreboard
      </h3>
      <ul className="space-y-3" aria-label="Scoreboard">
        {sorted.map((player, idx) => {
          const delta = deltas ? deltas[player.id] : null;
          const badge = badges ? badges[player.id] : null;
          const score = player.score ?? 0;

          return (
            <li key={player.id} className="flex items-center gap-3">
              <span className="text-xl w-7 text-center flex-shrink-0" aria-label={`Rank ${idx + 1}`}>
                {MEDAL[idx] || `${idx + 1}.`}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-body font-semibold text-maroon-800 truncate">
                    {player.name}
                  </span>
                  {player.isBot && <BotBadge />}
                  {badge && (
                    <span className="text-xs bg-parchment-200 text-maroon-700 font-display px-2 py-0.5 rounded-full border border-parchment-300 flex-shrink-0">
                      {badge}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <span className="font-display font-bold text-maroon-700 text-lg">
                  {score.toLocaleString()}
                  {unitLabel ? ` ${unitLabel}` : ''}
                </span>
                {delta != null && delta > 0 && (
                  <span className="block text-xs text-green-700 font-semibold">+{delta}</span>
                )}
                {delta != null && delta === 0 && (
                  <span className="block text-xs text-parchment-400 font-semibold">+0</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
