import React from 'react';
import BotBadge from './BotBadge.jsx';

/** Ranked score list, used in result dialogs. */
export default function Scoreboard({ players, deltas = null, badges = null, unitLabel = '', title = 'Scores' }) {
  const sorted = [...players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  return (
    <section className="panel p-4" aria-label={title}>
      <h3 className="font-display font-bold text-base mb-2">{title}</h3>
      <ol className="divide-y divide-line/70">
        {sorted.map((player) => {
          const score = player.score ?? 0;
          // Competition ranking: equal scores share a rank (1, 1, 3).
          const rank = 1 + sorted.filter((p) => (p.score ?? 0) > score).length;
          const delta = deltas ? deltas[player.id] : null;
          const badge = badges ? badges[player.id] : null;
          return (
            <li key={player.id} className="flex items-center gap-3 py-2">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                  rank === 1 && score > 0 ? 'bg-brass text-ink' : 'bg-surface-2 text-muted'
                }`}
              >
                <span className="sr-only">Rank </span>
                {rank}
              </span>
              <div className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">
                <span className="font-bold truncate">{player.name}</span>
                {player.isBot && <BotBadge />}
                {badge && <span className="chip bg-surface-2 border border-line text-ink">{badge}</span>}
              </div>
              <div className="text-right flex-shrink-0 tabular-nums">
                <span className="font-bold">
                  {score.toLocaleString()}
                  {unitLabel ? <span className="text-muted font-normal text-sm"> {unitLabel}</span> : null}
                </span>
                {delta != null && (
                  <span className={`block text-xs font-bold ${delta > 0 ? 'text-success' : 'text-muted'}`}>
                    +{delta}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
