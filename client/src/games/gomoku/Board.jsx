import React, { useRef, useState } from 'react';
import useGameAction from '../shared/useGameAction.js';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';

// Go stones are black and white in either theme; the board, lines and
// highlights use the parlour tokens.
const STONE = {
  black: { name: 'Black', fill: 'fill-black', edge: 'stroke-white/15', shine: 'fill-white/20', token: 'bg-black ring-white/20' },
  white: { name: 'White', fill: 'fill-white', edge: 'stroke-black/35', shine: 'fill-black/10', token: 'bg-white ring-black/25' },
};

const CELL = 10;
const PAD = 7;
const STONE_R = 4.55;

const STYLES = `
@keyframes gomoku-place { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.gomoku-place { transform-box: fill-box; transform-origin: center; animation: gomoku-place 0.18s cubic-bezier(0.22, 1, 0.36, 1) both; }
@media (prefers-reduced-motion: reduce) { .gomoku-place { animation: none; } }
`;

function starPoints(size) {
  const edge = 3;
  const mid = (size - 1) / 2;
  const far = size - 1 - edge;
  const pts = [
    [edge, edge],
    [edge, far],
    [far, edge],
    [far, far],
    [mid, mid],
  ];
  if (size >= 19) pts.push([edge, mid], [mid, edge], [mid, far], [far, mid]);
  return pts;
}

const COLUMN_LETTERS = 'ABCDEFGHJKLMNOPQRST'; // go convention: no I

function pointName(index, size) {
  const r = Math.floor(index / size);
  const c = index % size;
  return `${COLUMN_LETTERS[c]}${size - r}`;
}

function StoneToken({ stone }) {
  const s = STONE[stone];
  if (!s) return <span className="w-9 h-9 flex-shrink-0" aria-hidden="true" />;
  return (
    <span
      className={`w-9 h-9 rounded-full flex-shrink-0 ring-1 ring-inset shadow-lift ${s.token}`}
      role="img"
      aria-label={`Plays ${s.name.toLowerCase()} stones`}
    />
  );
}

/** One sentence about the latest stone, for the screen-reader move log. */
function describeLastMove(view, me, room) {
  const last = view.lastMove;
  if (!last) return '';
  const who = last.playerId === me?.id ? 'You' : room.players.find((p) => p.id === last.playerId)?.name ?? 'Opponent';
  const stone = STONE[view.stones?.[last.playerId]]?.name.toLowerCase() ?? '';
  let tail = '';
  if (view.phase === 'RESULT' && !view.abortedReason) {
    if (view.winnerId === last.playerId) tail = ', five in a row';
    else if (view.isDraw) tail = '; the board is full, a draw';
  }
  return `${who} placed a ${stone} stone at ${pointName(last.index, view.size)}${tail}.`;
}

export default function GomokuBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);
  const [hover, setHover] = useState(null);
  const [pendingAt, setPendingAt] = useState(null); // touch: first tap previews, second places
  const [cursor, setCursor] = useState(null); // keyboard roving focus
  const pointerType = useRef('mouse');
  const cellRefs = useRef([]);

  if (!view || !room) return null;

  const { size, board } = view;
  const isHost = me?.isHost ?? false;
  const isMyTurn = view.phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const canAct = isMyTurn && !submitting;
  const opponent = room.players.find((p) => p.id !== me?.id);
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const myStone = STONE[view.myStone];
  // Index order runs end to end along any line, so first/last are the tips.
  const winLine = [...(view.winLine || [])].sort((a, b) => a - b);
  const winSet = new Set(winLine);
  const lastIndex = view.lastMove?.index ?? null;
  const announce = describeLastMove(view, me, room);
  const announceKey = view.lastMove ? `${view.roundNumber}-${view.moveCount}` : null;
  const center = Math.floor((size * size) / 2);
  // A touch preview only counts for the position it was made on.
  const pending =
    pendingAt && pendingAt.moveCount === view.moveCount && board[pendingAt.index] === null ? pendingAt.index : null;
  const focusIndex = cursor ?? (board[center] === null ? center : board.indexOf(null));

  const span = (size - 1) * CELL + PAD * 2;
  const px = (c) => PAD + c * CELL;

  let statusText = '';
  let tone = 'neutral';
  if (room.paused) {
    statusText = 'Paused while your opponent reconnects';
    tone = 'paused';
  } else if (view.phase === 'PLAYING') {
    if (isMyTurn) {
      statusText =
        pending !== null
          ? `Tap ${pointName(pending, size)} again to place`
          : `Your turn, place a ${myStone?.name.toLowerCase() ?? ''} stone`;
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
    statusText = 'You made five in a row';
    tone = 'win';
  } else {
    statusText = `${opponent?.name || 'Opponent'} made five in a row`;
  }

  async function place(index) {
    if (!canAct || board[index] !== null) return;
    setPendingAt(null);
    setHover(null);
    await act('place', { index });
  }

  function handleClick(index) {
    if (!canAct || board[index] !== null) return;
    if (pointerType.current === 'touch' && pending !== index) {
      setPendingAt({ index, moveCount: view.moveCount }); // small targets on phones: confirm with a second tap
      return;
    }
    place(index);
  }

  function handleKeyDown(e, index) {
    const r = Math.floor(index / size);
    const c = index % size;
    const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dr, dc] = moves[e.key];
      const nr = Math.min(size - 1, Math.max(0, r + dr));
      const nc = Math.min(size - 1, Math.max(0, c + dc));
      const next = nr * size + nc;
      setCursor(next);
      cellRefs.current[next]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      place(index);
    }
  }

  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const stoneBadges = {};
  for (const p of room.players) if (STONE[view.stones?.[p.id]]) stoneBadges[p.id] = STONE[view.stones[p.id]].name;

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
        token={<StoneToken stone={view.stones?.[p.id]} />}
        stat={`${wins} ${wins === 1 ? 'win' : 'wins'}`}
      />
    );
  });

  const preview = canAct ? pending ?? hover : null;
  const lines = [];
  for (let k = 0; k < size; k++) {
    lines.push(<line key={`h${k}`} x1={px(0)} y1={px(k)} x2={px(size - 1)} y2={px(k)} />);
    lines.push(<line key={`v${k}`} x1={px(k)} y1={px(0)} x2={px(k)} y2={px(size - 1)} />);
  }

  function renderStone(index, stoneKey, { ghost = false } = {}) {
    const s = STONE[stoneKey];
    if (!s) return null;
    const x = px(index % size);
    const y = px(Math.floor(index / size));
    return (
      <g
        key={ghost ? 'ghost' : `stone-${index}`}
        className={index === lastIndex && !ghost ? 'gomoku-place' : undefined}
        opacity={ghost ? 0.5 : view.phase === 'RESULT' && winSet.size && !winSet.has(index) ? 0.7 : 1}
      >
        {!ghost && <circle cx={x + 0.45} cy={y + 0.6} r={STONE_R} className="fill-black/25" />}
        <circle cx={x} cy={y} r={STONE_R} className={`${s.fill} ${s.edge}`} strokeWidth="0.45" />
        {!ghost && <circle cx={x - 1.4} cy={y - 1.5} r={1.3} className={s.shine} />}
      </g>
    );
  }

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
          <Scoreboard players={enrichedPlayers} badges={stoneBadges} unitLabel="wins" title="Match score" />
        </ResultModal>
      }
    >
      <style>{STYLES}</style>
      <div className="fit-square p-1">
        <div className="w-full h-full panel shadow-tray overflow-hidden">
          <svg
            viewBox={`0 0 ${span} ${span}`}
            className="w-full h-full block select-none touch-manipulation"
            role="grid"
            aria-label={`Gomoku board, ${size} by ${size}`}
            onPointerDown={(e) => (pointerType.current = e.pointerType || 'mouse')}
            onMouseLeave={() => setHover(null)}
          >
            {/* Wood-toned board */}
            <rect width={span} height={span} className="fill-brass/30" />
            <g className="stroke-ink/50" strokeWidth="0.35">
              {lines}
            </g>
            <rect
              x={px(0)}
              y={px(0)}
              width={(size - 1) * CELL}
              height={(size - 1) * CELL}
              fill="none"
              className="stroke-ink/70"
              strokeWidth="0.6"
            />
            {starPoints(size).map(([r, c]) => (
              <circle key={`star-${r}-${c}`} cx={px(c)} cy={px(r)} r="0.95" className="fill-ink/75" />
            ))}

            {board.map((owner, i) => (owner ? renderStone(i, view.stones?.[owner]) : null))}
            {preview !== null && board[preview] === null && myStone && renderStone(preview, view.myStone, { ghost: true })}

            {winLine.length >= 2 && (
              <line
                x1={px(winLine[0] % size)}
                y1={px(Math.floor(winLine[0] / size))}
                x2={px(winLine[winLine.length - 1] % size)}
                y2={px(Math.floor(winLine[winLine.length - 1] / size))}
                pathLength="100"
                className="stroke-lacquer/85 win-strike"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            )}
            {winLine.map((i) => (
              <circle
                key={`win-${i}`}
                cx={px(i % size)}
                cy={px(Math.floor(i / size))}
                r={STONE_R + 0.6}
                fill="none"
                className="stroke-lacquer"
                strokeWidth="0.8"
              />
            ))}
            {lastIndex !== null && view.phase === 'PLAYING' && (
              <g className="fill-none stroke-last" pointerEvents="none">
                <circle cx={px(lastIndex % size)} cy={px(Math.floor(lastIndex / size))} r={STONE_R} strokeWidth="1.3" />
              </g>
            )}
            {lastIndex !== null && view.phase === 'RESULT' && !view.abortedReason && (
              <circle
                cx={px(lastIndex % size)}
                cy={px(Math.floor(lastIndex / size))}
                r={STONE_R + 2}
                fill="none"
                className="stroke-last last-move-pulse"
                strokeWidth="0.7"
                strokeDasharray="1.4 1"
                pointerEvents="none"
              />
            )}

            {/* Invisible hit targets, one per intersection, in rows for the grid role. */}
            {Array.from({ length: size }, (_, r) => (
              <g key={`row-${r}`} role="row">
                {Array.from({ length: size }, (__, c) => {
                  const i = r * size + c;
                  const owner = board[i];
                  const playable = canAct && owner === null;
                  const label = `${pointName(i, size)}, ${
                    owner ? `${STONE[view.stones?.[owner]]?.name.toLowerCase() ?? ''} stone` : 'empty'
                  }${i === lastIndex ? ', last move' : ''}`;
                  return (
                    <rect
                      key={i}
                      ref={(el) => (cellRefs.current[i] = el)}
                      x={px(c) - CELL / 2}
                      y={px(r) - CELL / 2}
                      width={CELL}
                      height={CELL}
                      fill="transparent"
                      role="gridcell"
                      tabIndex={i === focusIndex ? 0 : -1}
                      aria-label={label}
                      aria-disabled={!playable}
                      strokeWidth="0.6"
                      className={`outline-none focus-visible:stroke-peacock ${playable ? 'cursor-pointer' : 'cursor-default'}`}
                      onMouseEnter={() => pointerType.current !== 'touch' && setHover(i)}
                      onFocus={() => {
                        setCursor(i);
                        setHover(i);
                      }}
                      onBlur={() => setHover((h) => (h === i ? null : h))}
                      onClick={() => handleClick(i)}
                      onKeyDown={(e) => handleKeyDown(e, i)}
                    />
                  );
                })}
              </g>
            ))}

          </svg>
        </div>
      </div>
    </GameFrame>
  );
}
