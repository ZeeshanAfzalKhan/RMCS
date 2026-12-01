import React, { useMemo, useState } from 'react';
import RoomHeader from '../../components/RoomHeader.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal from '../../components/ResultModal.jsx';
import BotBadge, { BotThinking } from '../../components/BotBadge.jsx';

const PLAYER_PALETTE = [
  {
    stroke: '#7f1d1d',
    fill: 'rgba(127, 29, 29, 0.16)',
    text: '#7f1d1d',
    badgeBg: 'bg-red-900 text-parchment-100 border-red-950',
  },
  {
    stroke: '#1e3a8a',
    fill: 'rgba(30, 58, 138, 0.16)',
    text: '#1e3a8a',
    badgeBg: 'bg-blue-900 text-parchment-100 border-blue-950',
  },
  {
    stroke: '#14532d',
    fill: 'rgba(20, 83, 45, 0.16)',
    text: '#14532d',
    badgeBg: 'bg-green-900 text-parchment-100 border-green-950',
  },
  {
    stroke: '#92400e',
    fill: 'rgba(180, 83, 9, 0.2)',
    text: '#78350f',
    badgeBg: 'bg-amber-800 text-parchment-100 border-amber-950',
  },
];

function buildPlayerMap(players) {
  const map = new Map();
  const usedLetters = new Set();

  players.forEach((p, idx) => {
    const clean = (p.name || `P${idx + 1}`).trim();
    let letter = clean[0]?.toUpperCase() || String(idx + 1);
    if (usedLetters.has(letter)) {
      const twoChar = clean.slice(0, 2).toUpperCase();
      letter = !usedLetters.has(twoChar) ? twoChar : `${letter}${idx + 1}`;
    }
    usedLetters.add(letter);
    map.set(p.id, {
      ...p,
      letter,
      palette: PLAYER_PALETTE[idx % PLAYER_PALETTE.length],
    });
  });

  return map;
}

export default function DotsAndBoxesBoard({ view, me, send, room }) {
  const [submitting, setSubmitting] = useState(false);
  const [hoveredEdge, setHoveredEdge] = useState(null);

  const playerMap = useMemo(() => buildPlayerMap(room?.players ?? []), [room?.players]);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const isPlaying = view.status === 'PLAYING' && view.phase === 'PLAYING';
  const isMyTurn = isPlaying && view.turnPlayerId === me?.id && !room.paused;
  const currentTurnPlayer = view.turnPlayerId ? playerMap.get(view.turnPlayerId) : null;
  const myInfo = me ? playerMap.get(me.id) : null;

  const n = view.gridSize ?? 5;
  const PADDING = 28;
  const CELL = 56;
  const HIT_WIDTH = 34;
  const svgSize = PADDING * 2 + n * CELL;

  const winners = view.winners ?? [];
  const isWinner = winners.includes(me?.id);
  const winnerNames = winners
    .map((id) => playerMap.get(id)?.name || 'Player')
    .join(' & ');

  let statusText = '';
  if (room.paused) {
    statusText = '⏸ Match paused — waiting for disconnected player…';
  } else if (isPlaying) {
    statusText = isMyTurn
      ? 'Your turn — draw an edge'
      : room.players.find((p) => p.id === view.turnPlayerId)?.isBot
      ? <BotThinking name={currentTurnPlayer?.name || 'Bot'} />
      : `${currentTurnPlayer?.name || 'Player'}'s turn…`;
  } else if (view.abortedReason) {
    statusText = view.abortedReason;
  } else if (view.isTie) {
    statusText = `Tie game! Shared win: ${winnerNames}`;
  } else if (isWinner) {
    statusText = 'You won this round!';
  } else {
    statusText = `${winnerNames || 'Opponent'} won this round`;
  }

  async function handleEdgeClick(orientation, row, col) {
    if (!isMyTurn || submitting) return;
    const owner =
      orientation === 'h' ? view.horizontal[row][col] : view.vertical[row][col];
    if (owner !== null) return;

    setSubmitting(true);
    setHoveredEdge(null);
    await send('edge', { orientation, row, col });
    setSubmitting(false);
  }

  function handleEdgeKeyDown(e, orientation, row, col) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleEdgeClick(orientation, row, col);
    }
  }

  const enrichedPlayers = room.players.map((p) => ({
    ...p,
    score: view.scores?.[p.id] ?? p.score ?? 0,
  }));

  const letterBadges = {};
  for (const p of room.players) {
    const info = playerMap.get(p.id);
    if (info) letterBadges[p.id] = info.letter;
  }

  const lastMove = view.lastMove;
  const isLastEdge = (orientation, row, col) =>
    lastMove &&
    lastMove.orientation === orientation &&
    lastMove.row === row &&
    lastMove.col === col;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Status Banner */}
      <div
        className={`px-4 py-3 text-center transition-colors ${
          room.paused
            ? 'bg-amber-100 border-b-2 border-amber-400 text-amber-800'
            : isMyTurn
            ? 'bg-maroon-700 text-parchment-100'
            : 'bg-parchment-300 text-maroon-800'
        }`}
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <p className="font-display font-bold text-sm tracking-wide">
            Round {view.roundNumber} · {n}×{n} · {statusText}
          </p>
          {isPlaying && view.currentStreak >= 2 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-display font-black bg-gold-400 text-maroon-900 shadow-sm">
              Combo ×{view.currentStreak}!
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center px-3 sm:px-4 py-5 gap-5 max-w-2xl mx-auto w-full">
        <RoomHeader gameMeta={room.gameMeta} roomCode={room.code} />

        {/* Player Score Strip */}
        <div
          className={`w-full grid gap-2.5 ${
            room.players.length <= 2
              ? 'grid-cols-2'
              : room.players.length === 3
              ? 'grid-cols-3'
              : 'grid-cols-2 sm:grid-cols-4'
          }`}
          aria-label="Player box counts"
        >
          {room.players.map((p) => {
            const info = playerMap.get(p.id);
            const active = isPlaying && view.turnPlayerId === p.id;
            const isMe = p.id === me?.id;
            const boxes = view.boxCounts?.[p.id] ?? 0;

            return (
              <div
                key={p.id}
                className={`card-parchment p-2.5 sm:p-3 flex items-center justify-between gap-2 transition-all ${
                  active ? 'border-gold-500 ring-2 ring-gold-400 ring-opacity-60' : ''
                } ${!p.connected ? 'opacity-60' : ''}`}
              >
                <div className="min-w-0">
                  <p className="font-body font-bold text-maroon-800 text-xs sm:text-sm truncate">
                    {p.name}
                    {isMe && <span className="text-xs font-normal text-parchment-500"> (you)</span>}
                  </p>
                  {p.isBot && <BotBadge difficulty={p.difficulty} className="mt-0.5" />}
                  <p className="font-display text-xs text-parchment-500">
                    {boxes} {boxes === 1 ? 'box' : 'boxes'}
                  </p>
                </div>
                <span
                  className={`font-display font-black text-sm w-7 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center border flex-shrink-0 ${
                    info?.palette.badgeBg || 'bg-parchment-200 text-maroon-800'
                  }`}
                  aria-label={`Player symbol ${info?.letter}`}
                >
                  {info?.letter}
                </span>
              </div>
            );
          })}
        </div>

        {/* SVG Board */}
        <div className="card-parchment p-3 sm:p-5 w-full flex justify-center">
          <div className="w-full overflow-x-auto touch-pan-x touch-pan-y flex justify-center">
            <svg
              viewBox={`0 0 ${svgSize} ${svgSize}`}
              className="w-full max-w-[460px] min-w-[290px] h-auto select-none"
              role="grid"
              aria-label={`Dots and Boxes ${n} by ${n} board`}
            >
              {/* Claimed Boxes */}
              {view.boxes.map((rowArr, r) =>
                rowArr.map((ownerId, c) => {
                  if (!ownerId) return null;
                  const info = playerMap.get(ownerId);
                  const x = PADDING + c * CELL;
                  const y = PADDING + r * CELL;

                  return (
                    <g key={`box-${r}-${c}`} className="animate-box-pop">
                      <rect
                        x={x + 4}
                        y={y + 4}
                        width={CELL - 8}
                        height={CELL - 8}
                        rx="6"
                        fill={info?.palette.fill || 'rgba(127, 29, 29, 0.15)'}
                      />
                      <text
                        x={x + CELL / 2}
                        y={y + CELL / 2 + 6}
                        textAnchor="middle"
                        fontSize={n >= 7 ? '18' : '22'}
                        fontWeight="800"
                        fill={info?.palette.text || '#6b1515'}
                        style={{ fontFamily: 'Playfair Display, Georgia, serif' }}
                      >
                        {info?.letter || '?'}
                      </text>
                    </g>
                  );
                })
              )}

              {/* Horizontal Edges */}
              {view.horizontal.map((rowArr, r) =>
                rowArr.map((ownerId, c) => {
                  const x1 = PADDING + c * CELL;
                  const x2 = x1 + CELL;
                  const y = PADDING + r * CELL;
                  const isDrawn = ownerId !== null;
                  const ownerInfo = isDrawn ? playerMap.get(ownerId) : null;
                  const canPlay = isMyTurn && !isDrawn && !submitting;
                  const isHovered =
                    canPlay &&
                    hoveredEdge?.orientation === 'h' &&
                    hoveredEdge?.row === r &&
                    hoveredEdge?.col === c;
                  const last = isLastEdge('h', r, c);

                  return (
                    <g
                      key={`h-${r}-${c}`}
                      role="button"
                      tabIndex={canPlay ? 0 : -1}
                      aria-disabled={!canPlay}
                      aria-label={`Horizontal edge row ${r + 1} column ${c + 1}${
                        isDrawn ? `, claimed by ${ownerInfo?.name || 'player'}` : ', empty'
                      }`}
                      onClick={() => canPlay && handleEdgeClick('h', r, c)}
                      onKeyDown={(e) => canPlay && handleEdgeKeyDown(e, 'h', r, c)}
                      onMouseEnter={() => canPlay && setHoveredEdge({ orientation: 'h', row: r, col: c })}
                      onMouseLeave={() => setHoveredEdge(null)}
                      onFocus={() => canPlay && setHoveredEdge({ orientation: 'h', row: r, col: c })}
                      onBlur={() => setHoveredEdge(null)}
                      className={canPlay ? 'cursor-pointer' : 'pointer-events-none'}
                    >
                      {/* Invisible hit target */}
                      <rect
                        x={x1 + 6}
                        y={y - HIT_WIDTH / 2}
                        width={CELL - 12}
                        height={HIT_WIDTH}
                        fill="transparent"
                      />
                      {/* Last move highlight halo */}
                      {last && (
                        <line
                          x1={x1}
                          y1={y}
                          x2={x2}
                          y2={y}
                          stroke="#f59e0b"
                          strokeWidth="12"
                          strokeLinecap="round"
                          opacity="0.45"
                        />
                      )}
                      {/* Visible edge */}
                      <line
                        x1={x1}
                        y1={y}
                        x2={x2}
                        y2={y}
                        stroke={
                          isDrawn
                            ? ownerInfo?.palette.stroke || '#6b1515'
                            : isHovered
                            ? myInfo?.palette.stroke || '#6b1515'
                            : '#d6c29f'
                        }
                        strokeWidth={isDrawn ? 6 : isHovered ? 5 : 2}
                        strokeDasharray={!isDrawn && !isHovered ? '4 6' : undefined}
                        strokeLinecap="round"
                        opacity={isDrawn ? 1 : isHovered ? 0.65 : 0.45}
                      />
                    </g>
                  );
                })
              )}

              {/* Vertical Edges */}
              {view.vertical.map((rowArr, r) =>
                rowArr.map((ownerId, c) => {
                  const x = PADDING + c * CELL;
                  const y1 = PADDING + r * CELL;
                  const y2 = y1 + CELL;
                  const isDrawn = ownerId !== null;
                  const ownerInfo = isDrawn ? playerMap.get(ownerId) : null;
                  const canPlay = isMyTurn && !isDrawn && !submitting;
                  const isHovered =
                    canPlay &&
                    hoveredEdge?.orientation === 'v' &&
                    hoveredEdge?.row === r &&
                    hoveredEdge?.col === c;
                  const last = isLastEdge('v', r, c);

                  return (
                    <g
                      key={`v-${r}-${c}`}
                      role="button"
                      tabIndex={canPlay ? 0 : -1}
                      aria-disabled={!canPlay}
                      aria-label={`Vertical edge row ${r + 1} column ${c + 1}${
                        isDrawn ? `, claimed by ${ownerInfo?.name || 'player'}` : ', empty'
                      }`}
                      onClick={() => canPlay && handleEdgeClick('v', r, c)}
                      onKeyDown={(e) => canPlay && handleEdgeKeyDown(e, 'v', r, c)}
                      onMouseEnter={() => canPlay && setHoveredEdge({ orientation: 'v', row: r, col: c })}
                      onMouseLeave={() => setHoveredEdge(null)}
                      onFocus={() => canPlay && setHoveredEdge({ orientation: 'v', row: r, col: c })}
                      onBlur={() => setHoveredEdge(null)}
                      className={canPlay ? 'cursor-pointer' : 'pointer-events-none'}
                    >
                      {/* Invisible hit target */}
                      <rect
                        x={x - HIT_WIDTH / 2}
                        y={y1 + 6}
                        width={HIT_WIDTH}
                        height={CELL - 12}
                        fill="transparent"
                      />
                      {/* Last move highlight halo */}
                      {last && (
                        <line
                          x1={x}
                          y1={y1}
                          x2={x}
                          y2={y2}
                          stroke="#f59e0b"
                          strokeWidth="12"
                          strokeLinecap="round"
                          opacity="0.45"
                        />
                      )}
                      {/* Visible edge */}
                      <line
                        x1={x}
                        y1={y1}
                        x2={x}
                        y2={y2}
                        stroke={
                          isDrawn
                            ? ownerInfo?.palette.stroke || '#6b1515'
                            : isHovered
                            ? myInfo?.palette.stroke || '#6b1515'
                            : '#d6c29f'
                        }
                        strokeWidth={isDrawn ? 6 : isHovered ? 5 : 2}
                        strokeDasharray={!isDrawn && !isHovered ? '4 6' : undefined}
                        strokeLinecap="round"
                        opacity={isDrawn ? 1 : isHovered ? 0.65 : 0.45}
                      />
                    </g>
                  );
                })
              )}

              {/* Dots (n+1 × n+1) */}
              {Array.from({ length: n + 1 }).map((_, r) =>
                Array.from({ length: n + 1 }).map((__, c) => (
                  <circle
                    key={`dot-${r}-${c}`}
                    cx={PADDING + c * CELL}
                    cy={PADDING + r * CELL}
                    r={n >= 7 ? 5 : 6}
                    fill="#4a0e0e"
                  />
                ))
              )}
            </svg>
          </div>
        </div>

        <Scoreboard players={enrichedPlayers} badges={letterBadges} unitLabel="wins" />
      </div>

      {/* Result Modal */}
      <ResultModal
        isOpen={view.status === 'RESULT' || view.phase === 'RESULT'}
        isHost={isHost}
        rematchLabel="Next Round"
      >
        <div
          className={`rounded-xl p-5 mb-4 text-center border-4 ${
            view.abortedReason
              ? 'bg-amber-50 border-amber-500'
              : view.isTie
              ? 'bg-parchment-100 border-gold-500'
              : isWinner
              ? 'bg-green-50 border-green-500'
              : 'bg-red-50 border-red-500'
          }`}
        >
          <div className="text-4xl mb-2" aria-hidden="true">
            {view.abortedReason ? '⚠️' : view.isTie ? '🤝' : isWinner ? '🏆' : '😔'}
          </div>
          <p className="font-display font-bold text-xl text-maroon-800 mb-3">{statusText}</p>

          {/* Final Box Counts */}
          <div className="flex flex-wrap justify-center gap-2">
            {room.players.map((p) => {
              const info = playerMap.get(p.id);
              const count = view.boxCounts?.[p.id] ?? 0;
              return (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-parchment-200 border border-parchment-300 text-xs font-display font-bold text-maroon-800"
                >
                  <span>{info?.letter}</span>
                  <span className="truncate max-w-[90px]">{p.name}:</span>
                  {p.isBot && <span aria-label="Computer player">BOT</span>}
                  <span>{count}</span>
                </span>
              );
            })}
          </div>
        </div>

        <Scoreboard players={enrichedPlayers} badges={letterBadges} unitLabel="wins" />
      </ResultModal>
    </div>
  );
}
