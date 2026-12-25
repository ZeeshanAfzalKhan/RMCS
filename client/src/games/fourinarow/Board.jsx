import React, { useId, useRef, useState } from 'react';
import useGameAction from '../shared/useGameAction.js';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';

// Colour 1 is lacquer, colour 2 peacock: theme tokens, so both themes work.
const DISC = {
  1: { name: 'Lacquer', fill: 'fill-lacquer', token: 'bg-lacquer', ring: 'stroke-on-lacquer/30' },
  2: { name: 'Peacock', fill: 'fill-peacock', token: 'bg-peacock', ring: 'stroke-on-lacquer/30' },
};

const CELL = 40;
const PAD = 10;
const HOLE = 15.5;

const STYLES = `
@keyframes fiar-drop {
  0% { transform: translateY(var(--fiar-from)); animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45); }
  72% { transform: translateY(0); animation-timing-function: cubic-bezier(0, 0.55, 0.45, 1); }
  86% { transform: translateY(-5px); animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45); }
  100% { transform: translateY(0); }
}
.fiar-drop { animation: fiar-drop var(--fiar-time) both; }
@keyframes fiar-ring { 0%, 100% { stroke-opacity: 1; } 50% { stroke-opacity: 0.45; } }
.fiar-ring { animation: fiar-ring 1.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .fiar-drop, .fiar-ring { animation: none; }
}
`;

function landingRow(board, cols, rows, col) {
  for (let r = rows - 1; r >= 0; r--) if (board[r * cols + col] === null) return r;
  return -1;
}

function DiscToken({ color }) {
  const disc = DISC[color];
  if (!disc) return <span className="w-9 h-9 flex-shrink-0" aria-hidden="true" />;
  return (
    <span
      className={`w-9 h-9 rounded-full flex-shrink-0 ${disc.token} ring-2 ring-inset ring-on-lacquer/25 shadow-lift`}
      role="img"
      aria-label={`Plays ${disc.name} discs`}
    />
  );
}

/** One sentence about the latest drop, for the screen-reader move log. */
function describeLastMove(view, me, room) {
  const last = view.lastMove;
  if (!last) return '';
  const who = last.playerId === me?.id ? 'You' : room.players.find((p) => p.id === last.playerId)?.name ?? 'Opponent';
  const disc = DISC[view.colors?.[last.playerId]]?.name.toLowerCase();
  let tail = '';
  if (view.phase === 'RESULT' && !view.abortedReason) {
    if (view.winnerId === last.playerId) tail = ' and connected four';
    else if (view.isDraw) tail = '; the board is full, a draw';
  }
  return `${who} dropped ${disc ? `a ${disc} disc` : 'a disc'} in column ${last.col + 1}${tail}.`;
}

export default function FourInARowBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);
  const [hoverCol, setHoverCol] = useState(null);
  const colRefs = useRef([]);
  const maskId = `fiar-holes-${useId().replace(/:/g, '')}`;

  if (!view || !room) return null;

  const { cols, rows, board } = view;
  const isHost = me?.isHost ?? false;
  const isMyTurn = view.phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const canAct = isMyTurn && !submitting;
  const opponent = room.players.find((p) => p.id !== me?.id);
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const winSet = new Set(view.winLine || []);
  const myDisc = DISC[view.myColor];

  const W = cols * CELL + PAD * 2;
  const H = rows * CELL + PAD * 2;
  const cx = (c) => PAD + c * CELL + CELL / 2;
  const cy = (r) => PAD + r * CELL + CELL / 2;

  let statusText = '';
  let tone = 'neutral';
  if (room.paused) {
    statusText = 'Paused while your opponent reconnects';
    tone = 'paused';
  } else if (view.phase === 'PLAYING') {
    if (isMyTurn) {
      statusText = `Your turn, drop a ${myDisc?.name.toLowerCase() ?? ''} disc`;
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      statusText = <BotThinking name={turnPlayer.name} />;
    } else {
      statusText = `${opponent?.name || 'Opponent'} is thinking…`;
    }
  } else if (view.abortedReason) {
    statusText = view.abortedReason;
  } else if (view.isDraw) {
    statusText = 'The board is full, a draw';
  } else if (view.winnerId === me?.id) {
    statusText = 'You connected four';
    tone = 'win';
  } else {
    statusText = `${opponent?.name || 'Opponent'} connected four`;
  }

  async function drop(col) {
    if (!canAct || landingRow(board, cols, rows, col) < 0) return;
    setHoverCol(null);
    await act('drop', { col });
  }

  function handleKeyDown(e, col) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      drop(col);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (col + (e.key === 'ArrowLeft' ? -1 : 1) + cols) % cols;
      colRefs.current[next]?.focus();
    }
  }

  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const colorBadges = {};
  for (const p of room.players) if (DISC[view.colors?.[p.id]]) colorBadges[p.id] = DISC[view.colors[p.id]].name;

  const isWin = view.phase === 'RESULT' && view.winnerId === me?.id;
  const isLoss = view.phase === 'RESULT' && view.winnerId && view.winnerId !== me?.id;

  const rail = room.players.map((p) => {
    const wins = view.scores?.[p.id] ?? 0;
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={view.phase === 'PLAYING' && view.turnPlayerId === p.id}
        token={<DiscToken color={view.colors?.[p.id]} />}
        stat={`${wins} ${wins === 1 ? 'win' : 'wins'}${view.phase === 'PLAYING' && view.starterId === p.id ? ', went first' : ''}`}
      />
    );
  });

  const ghostRow = canAct && hoverCol !== null ? landingRow(board, cols, rows, hoverCol) : -1;
  const last = view.lastMove;
  const announce = describeLastMove(view, me, room);
  const announceKey = last ? `${view.roundNumber}-${view.moveCount}` : null;

  return (
    <GameFrame
      room={room}
      status={statusText}
      tone={tone}
      round={view.roundNumber}
      rail={rail}
      announce={announce}
      announceKey={announceKey}
      overlay={
        <ResultModal isOpen={view.phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Rematch">
          <ResultHeadline
            tone={view.abortedReason ? 'warn' : isWin ? 'win' : isLoss ? 'loss' : 'neutral'}
            icon={view.abortedReason ? '⚠️' : isWin ? '🏆' : isLoss ? '🪶' : '🤝'}
          >
            {statusText}
          </ResultHeadline>
          <Scoreboard players={enrichedPlayers} badges={colorBadges} unitLabel="wins" title="Match score" />
        </ResultModal>
      }
    >
      <style>{STYLES}</style>
      <div
        className="panel shadow-tray overflow-hidden"
        style={{
          width: `min(100cqw - 0.5rem, (100cqh - 0.5rem) * ${W / H})`,
          aspectRatio: `${W} / ${H}`,
        }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-full block select-none touch-manipulation"
          role="group"
          aria-label={`Drop Four board, ${cols} columns by ${rows} rows`}
          onMouseLeave={() => setHoverCol(null)}
        >
          <defs>
            <mask id={maskId}>
              <rect width={W} height={H} fill="white" />
              {board.map((_, i) => (
                <circle key={i} cx={cx(i % cols)} cy={cy(Math.floor(i / cols))} r={HOLE} fill="black" />
              ))}
            </mask>
          </defs>

          {/* Behind the frame: the hole interiors and the discs. */}
          <rect width={W} height={H} className="fill-bg-deep" />
          {canAct && hoverCol !== null && (
            <rect x={PAD + hoverCol * CELL} y={PAD} width={CELL} height={rows * CELL} className="fill-brass/15" />
          )}
          {ghostRow >= 0 && myDisc && (
            <circle cx={cx(hoverCol)} cy={cy(ghostRow)} r={HOLE - 1.5} className={myDisc.fill} opacity="0.4" />
          )}
          {board.map((owner, i) => {
            if (owner === null) return null;
            const r = Math.floor(i / cols);
            const c = i % cols;
            const disc = DISC[view.colors?.[owner]] ?? DISC[1];
            const dims = view.phase === 'RESULT' && winSet.size > 0 && !winSet.has(i);
            const falling = last?.index === i;
            return (
              <g
                key={`disc-${i}`}
                className={falling ? 'fiar-drop' : undefined}
                style={
                  falling
                    ? { '--fiar-from': `${-(cy(r) + HOLE)}px`, '--fiar-time': `${300 + r * 45}ms` }
                    : undefined
                }
                opacity={dims ? 0.55 : 1}
              >
                <circle cx={cx(c)} cy={cy(r)} r={HOLE - 0.5} className={disc.fill} />
                <circle cx={cx(c)} cy={cy(r)} r={HOLE - 5} fill="none" className={disc.ring} strokeWidth="2" />
              </g>
            );
          })}

          {/* The frame, with holes cut out, sits over the discs so drops fall behind it. */}
          <rect width={W} height={H} className="fill-surface" mask={`url(#${maskId})`} />
          {board.map((_, i) => (
            <circle
              key={`rim-${i}`}
              cx={cx(i % cols)}
              cy={cy(Math.floor(i / cols))}
              r={HOLE}
              fill="none"
              className="stroke-line"
              strokeWidth="1.5"
            />
          ))}

          {(() => {
            // Strike through the winning four (index order runs end to end).
            if (view.phase !== 'RESULT' || winSet.size < 2) return null;
            const line = [...winSet].sort((a, b) => a - b);
            const [a, b] = [line[0], line[line.length - 1]];
            const p = { x1: cx(a % cols), y1: cy(Math.floor(a / cols)), x2: cx(b % cols), y2: cy(Math.floor(b / cols)) };
            return (
              <g pointerEvents="none">
                <line {...p} pathLength="100" stroke="black" strokeOpacity="0.35" strokeWidth="11" strokeLinecap="round" className="win-strike" />
                <line {...p} pathLength="100" strokeWidth="6" strokeLinecap="round" className="stroke-brass win-strike" />
              </g>
            );
          })()}
          {last && view.phase === 'PLAYING' && (
            <circle
              key={`last-${last.index}`}
              cx={cx(last.col)}
              cy={cy(last.row)}
              r={HOLE}
              fill="none"
              className="stroke-last last-move-in"
              style={{ animationDelay: `${300 + last.row * 45}ms` }}
              strokeWidth="4.5"
              pointerEvents="none"
            />
          )}
          {last && view.phase === 'RESULT' && !view.abortedReason && (
            <circle
              cx={cx(last.col)}
              cy={cy(last.row)}
              r={HOLE + 6}
              fill="none"
              className="stroke-last last-move-pulse"
              strokeWidth="3"
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          )}
          {[...winSet].map((i) => (
            <circle
              key={`win-${i}`}
              cx={cx(i % cols)}
              cy={cy(Math.floor(i / cols))}
              r={HOLE + 1.5}
              fill="none"
              className="stroke-brass fiar-ring"
              strokeWidth="4"
            />
          ))}

          {/* Whole-column hit targets. */}
          {Array.from({ length: cols }, (_, c) => {
            const free = board.filter((cell, i) => i % cols === c && cell === null).length;
            const playable = canAct && free > 0;
            return (
              <rect
                key={`col-${c}`}
                ref={(el) => (colRefs.current[c] = el)}
                x={PAD + c * CELL}
                y={0}
                width={CELL}
                height={H}
                fill="transparent"
                role="button"
                tabIndex={playable ? 0 : -1}
                aria-disabled={!playable}
                aria-label={`Column ${c + 1}, ${free === 0 ? 'full' : `${free} ${free === 1 ? 'space' : 'spaces'} left`}`}
                strokeWidth="3"
                className={`outline-none focus-visible:stroke-peacock ${playable ? 'cursor-pointer' : 'cursor-default'}`}
                onMouseEnter={() => setHoverCol(c)}
                onFocus={() => setHoverCol(c)}
                onBlur={() => setHoverCol((h) => (h === c ? null : h))}
                onClick={() => drop(c)}
                onKeyDown={(e) => handleKeyDown(e, c)}
              />
            );
          })}
        </svg>
      </div>
    </GameFrame>
  );
}
