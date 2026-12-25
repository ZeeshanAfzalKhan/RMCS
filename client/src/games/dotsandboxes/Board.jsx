import React, { useMemo, useState } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import BotBadge, { BotThinking } from '../../components/BotBadge.jsx';
import useGameAction from '../shared/useGameAction.js';

// Player colours are theme tokens (--p1…--p4), so they adapt to evening mode.
const PLAYER_PALETTE = [
  { stroke: 'stroke-p1', box: 'fill-p1/20', text: 'fill-p1', token: 'bg-p1 text-surface' },
  { stroke: 'stroke-p2', box: 'fill-p2/20', text: 'fill-p2', token: 'bg-p2 text-surface' },
  { stroke: 'stroke-p3', box: 'fill-p3/20', text: 'fill-p3', token: 'bg-p3 text-surface' },
  { stroke: 'stroke-p4', box: 'fill-p4/25', text: 'fill-p4', token: 'bg-p4 text-surface' },
];

function buildPlayerMap(players) {
  const map = new Map();
  const usedLetters = new Set();

  players.forEach((p, idx) => {
    const clean = (p.name || `P${idx + 1}`).replace(/^Bot\s+/, '').trim();
    let letter = clean[0]?.toUpperCase() || String(idx + 1);
    if (usedLetters.has(letter)) {
      const twoChar = clean.slice(0, 2).toUpperCase();
      letter = !usedLetters.has(twoChar) ? twoChar : `${letter}${idx + 1}`;
    }
    usedLetters.add(letter);
    map.set(p.id, { ...p, letter, palette: PLAYER_PALETTE[idx % PLAYER_PALETTE.length] });
  });

  return map;
}

const PADDING = 26;
const CELL = 56;
const HIT_WIDTH = 48; // wide enough to tap on an 8×8 board on a phone

/** One sentence about the latest line, for the screen-reader move log. */
function describeLastMove(view, me, playerMap) {
  const last = view.lastMove;
  if (!last) return '';
  const who = last.playerId === me?.id ? 'You' : playerMap.get(last.playerId)?.name || 'Player';
  let text = `${who} drew the ${last.orientation === 'h' ? 'horizontal' : 'vertical'} line at row ${last.row + 1}, column ${last.col + 1}`;
  const boxes = last.completedBoxes?.length ?? 0;
  if (boxes > 0) {
    text += ` and completed ${boxes === 1 ? 'a box' : `${boxes} boxes`}`;
    if (view.phase === 'PLAYING' && view.status === 'PLAYING') text += `, ${last.playerId === me?.id ? 'go' : 'goes'} again`;
  }
  return `${text}.`;
}

export default function DotsAndBoxesBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);
  const [hoveredEdge, setHoveredEdge] = useState(null);

  const playerMap = useMemo(() => buildPlayerMap(room?.players ?? []), [room?.players]);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const isPlaying = view.status === 'PLAYING' && view.phase === 'PLAYING';
  const isMyTurn = isPlaying && view.turnPlayerId === me?.id && !room.paused;
  const currentTurnPlayer = view.turnPlayerId ? playerMap.get(view.turnPlayerId) : null;
  const myInfo = me ? playerMap.get(me.id) : null;

  const n = view.gridSize ?? 5;
  const svgSize = PADDING * 2 + n * CELL;

  const winners = view.winners ?? [];
  const isWinner = winners.includes(me?.id);
  const winnerNames = winners.map((id) => playerMap.get(id)?.name || 'Player').join(' and ');
  const combo = isPlaying && view.currentStreak >= 2 ? ` Combo ×${view.currentStreak}!` : '';

  let statusText = '';
  let tone = 'neutral';
  if (room.paused) {
    statusText = 'Paused while a player reconnects';
    tone = 'paused';
  } else if (isPlaying) {
    if (isMyTurn) {
      statusText = `Your turn, draw a line.${combo}`;
      tone = 'turn';
    } else if (currentTurnPlayer?.isBot) {
      statusText = <BotThinking name={currentTurnPlayer.name} />;
    } else {
      statusText = `${currentTurnPlayer?.name || 'Player'} is drawing…${combo}`;
    }
  } else if (view.abortedReason) {
    statusText = view.abortedReason;
  } else if (view.isTie) {
    statusText = `Tie between ${winnerNames}`;
  } else if (isWinner) {
    statusText = 'You won this round';
    tone = 'win';
  } else {
    statusText = `${winnerNames || 'Opponent'} won this round`;
  }

  async function handleEdgeClick(orientation, row, col) {
    if (!isMyTurn || submitting) return;
    const owner = orientation === 'h' ? view.horizontal[row][col] : view.vertical[row][col];
    if (owner !== null) return;

    setHoveredEdge(null);
    await act('edge', { orientation, row, col });
  }

  function handleEdgeKeyDown(e, orientation, row, col) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleEdgeClick(orientation, row, col);
    }
  }

  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const letterBadges = {};
  for (const p of room.players) {
    const info = playerMap.get(p.id);
    if (info) letterBadges[p.id] = info.letter;
  }

  const lastMove = view.lastMove;
  const announce = describeLastMove(view, me, playerMap);
  // Each line can only be drawn once per round.
  const announceKey = lastMove ? `${view.roundNumber}-${lastMove.orientation}-${lastMove.row}-${lastMove.col}` : null;
  const isLastEdge = (orientation, row, col) =>
    lastMove && lastMove.orientation === orientation && lastMove.row === row && lastMove.col === col;

  const isLastBox = (row, col) => !!lastMove?.completedBoxes?.some((b) => b.row === row && b.col === col);

  /** One drawable line (horizontal or vertical), with a generous hit area. */
  function renderEdge(orientation, r, c, ownerId) {
    const isH = orientation === 'h';
    const x1 = PADDING + c * CELL;
    const y1 = PADDING + r * CELL;
    const x2 = isH ? x1 + CELL : x1;
    const y2 = isH ? y1 : y1 + CELL;
    const isDrawn = ownerId !== null;
    const ownerInfo = isDrawn ? playerMap.get(ownerId) : null;
    const canPlay = isMyTurn && !isDrawn && !submitting;
    const isHovered =
      canPlay && hoveredEdge?.orientation === orientation && hoveredEdge?.row === r && hoveredEdge?.col === c;
    const hover = () => canPlay && setHoveredEdge({ orientation, row: r, col: c });

    const strokeClass = isDrawn
      ? ownerInfo?.palette.stroke || 'stroke-ink'
      : isHovered
      ? myInfo?.palette.stroke || 'stroke-ink'
      : 'stroke-muted';

    return (
      <g
        key={`${orientation}-${r}-${c}`}
        role="button"
        tabIndex={canPlay ? 0 : -1}
        aria-disabled={!canPlay}
        aria-label={`${isH ? 'Horizontal' : 'Vertical'} line, row ${r + 1}, column ${c + 1}${
          isDrawn ? `, drawn by ${ownerInfo?.name || 'a player'}` : ', open'
        }${isLastEdge(orientation, r, c) ? ', last move' : ''}`}
        onClick={() => canPlay && handleEdgeClick(orientation, r, c)}
        onKeyDown={(e) => canPlay && handleEdgeKeyDown(e, orientation, r, c)}
        onMouseEnter={hover}
        onMouseLeave={() => setHoveredEdge(null)}
        onFocus={hover}
        onBlur={() => setHoveredEdge(null)}
        className={canPlay ? 'cursor-pointer' : 'pointer-events-none'}
      >
        <rect
          x={isH ? x1 + 4 : x1 - HIT_WIDTH / 2}
          y={isH ? y1 - HIT_WIDTH / 2 : y1 + 4}
          width={isH ? CELL - 8 : HIT_WIDTH}
          height={isH ? HIT_WIDTH : CELL - 8}
          fill="transparent"
        />
        {isLastEdge(orientation, r, c) && (
          <line x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-last" strokeWidth="16" strokeLinecap="round" opacity="0.55" />
        )}
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          className={strokeClass}
          strokeWidth={isDrawn ? 6 : isHovered ? 5 : 2}
          strokeDasharray={!isDrawn && !isHovered ? '3 7' : undefined}
          strokeLinecap="round"
          opacity={isDrawn ? 1 : isHovered ? 0.7 : 0.45}
        />
      </g>
    );
  }

  const rail = room.players.map((p) => {
    const info = playerMap.get(p.id);
    const boxes = view.boxCounts?.[p.id] ?? 0;
    const wins = view.scores?.[p.id] ?? 0;
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={isPlaying && view.turnPlayerId === p.id}
        token={
          <span
            className={`w-9 h-9 rounded-tile flex items-center justify-center flex-shrink-0 font-bold text-sm ${
              info?.palette.token || 'bg-surface-2'
            }`}
            aria-label={`Marks boxes with ${info?.letter}`}
          >
            {info?.letter}
          </span>
        }
        stat={`${boxes} ${boxes === 1 ? 'box' : 'boxes'}, ${wins} ${wins === 1 ? 'win' : 'wins'}`}
      />
    );
  });

  return (
    <GameFrame
      room={room}
      status={statusText}
      tone={tone}
      round={view.roundNumber}
      rail={rail}
      announce={announce}
      announceKey={announceKey}
      sound={view.lastMove?.completedBoxes?.length ? 'score' : 'pen'}
      overlay={
        <ResultModal isOpen={view.status === 'RESULT' || view.phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Next Round">
          <ResultHeadline
            tone={view.abortedReason ? 'warn' : view.isTie ? 'neutral' : isWinner ? 'win' : 'loss'}
            icon={view.abortedReason ? '⚠️' : view.isTie ? '🤝' : isWinner ? '🏆' : '🪶'}
          >
            {statusText}
          </ResultHeadline>

          <div className="flex flex-wrap justify-center gap-1.5" aria-label="Boxes this round">
            {room.players.map((p) => {
              const info = playerMap.get(p.id);
              return (
                <span key={p.id} className="chip bg-surface border border-line text-ink py-1">
                  <span className={`w-5 h-5 rounded flex items-center justify-center text-[0.7rem] ${info?.palette.token}`}>
                    {info?.letter}
                  </span>
                  <span className="truncate max-w-[7rem]">{p.name}</span>
                  {p.isBot && <BotBadge />}
                  <span className="tabular-nums">{view.boxCounts?.[p.id] ?? 0}</span>
                </span>
              );
            })}
          </div>

          <Scoreboard players={enrichedPlayers} badges={letterBadges} unitLabel="wins" title="Match score" />
        </ResultModal>
      }
    >
      <div className="fit-square p-1">
        <div className="w-full h-full panel shadow-tray p-[2%]">
          <svg
            viewBox={`0 0 ${svgSize} ${svgSize}`}
            className="w-full h-full select-none touch-manipulation"
            role="group"
            aria-label={`Dots and Boxes, ${n} by ${n} boxes`}
          >
            {view.boxes.map((rowArr, r) =>
              rowArr.map((ownerId, c) => {
                if (!ownerId) return null;
                const info = playerMap.get(ownerId);
                const x = PADDING + c * CELL;
                const y = PADDING + r * CELL;
                return (
                  <g key={`box-${r}-${c}`} className="animate-box-pop">
                    <rect x={x + 4} y={y + 4} width={CELL - 8} height={CELL - 8} rx="6" className={info?.palette.box || 'fill-ink/10'} />
                    {isLastBox(r, c) && (
                      <rect x={x + 7} y={y + 7} width={CELL - 14} height={CELL - 14} rx="5" fill="none" className="stroke-last" strokeWidth="3" />
                    )}
                    <text
                      x={x + CELL / 2}
                      y={y + CELL / 2 + 7}
                      textAnchor="middle"
                      fontSize="22"
                      fontWeight="800"
                      className={info?.palette.text || 'fill-ink'}
                      style={{ fontFamily: '"Alegreya Sans", system-ui, sans-serif' }}
                    >
                      {info?.letter || '?'}
                    </text>
                  </g>
                );
              })
            )}

            {view.horizontal.map((rowArr, r) => rowArr.map((ownerId, c) => renderEdge('h', r, c, ownerId)))}
            {view.vertical.map((rowArr, r) => rowArr.map((ownerId, c) => renderEdge('v', r, c, ownerId)))}

            {Array.from({ length: n + 1 }).map((_, r) =>
              Array.from({ length: n + 1 }).map((__, c) => (
                <circle key={`dot-${r}-${c}`} cx={PADDING + c * CELL} cy={PADDING + r * CELL} r="5.5" className="fill-ink" />
              ))
            )}
          </svg>
        </div>
      </div>
    </GameFrame>
  );
}
