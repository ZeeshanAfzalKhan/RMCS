import React, { useState } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import useGameAction from '../shared/useGameAction.js';

const SIZE = 8;
const COLS = 'ABCDEFGH';

// Dark ('B') discs are lacquer, light ('W') discs are brass: both tokens stay
// distinct from each other and from the peacock felt in day and evening themes.
const DISC = {
  B: { name: 'Lacquer', fill: 'bg-lacquer', ghost: 'bg-lacquer/45' },
  W: { name: 'Brass', fill: 'bg-brass', ghost: 'bg-brass/50' },
};

// Flip: the disc turns edge-on and back. Placed: a small drop-in.
const ANIMATIONS = `
@keyframes rv-flip {
  0% { transform: perspective(240px) rotateY(0deg) scale(1); }
  50% { transform: perspective(240px) rotateY(90deg) scale(1.08); }
  100% { transform: perspective(240px) rotateY(0deg) scale(1); }
}
@keyframes rv-place {
  0% { transform: scale(0.4); opacity: 0; }
  70% { transform: scale(1.08); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
.rv-flip { animation: rv-flip 0.42s cubic-bezier(0.45, 0, 0.25, 1) both; }
.rv-place { animation: rv-place 0.28s cubic-bezier(0.22, 1, 0.36, 1) both; }
`;

function Disc({ color, className = '', animClass = '' }) {
  return (
    <span
      className={`block rounded-full ${DISC[color].fill} shadow-lift ring-1 ring-inset ring-ink/20 ${animClass} ${className}`}
      aria-hidden="true"
    />
  );
}

function ColorToken({ color }) {
  if (!color) return null;
  return (
    <span
      className="w-9 h-9 rounded-tile flex items-center justify-center flex-shrink-0 border border-line bg-peacock/15"
      aria-label={`Plays ${DISC[color].name}`}
      title={DISC[color].name}
    >
      <Disc color={color} className="w-6 h-6" />
    </span>
  );
}

function squareName(idx) {
  return `${COLS[idx % SIZE]}${Math.floor(idx / SIZE) + 1}`;
}

/** One sentence about the latest placement, for the screen-reader move log. */
function describeLastMove(view, nameOf) {
  const idx = view.lastMove;
  if (idx == null) return '';
  const color = view.board[idx];
  const mover = Object.keys(view.colors || {}).find((pid) => view.colors[pid] === color);
  const n = view.lastFlipped?.length ?? 0;
  let text = `${nameOf(mover)} placed a ${DISC[color]?.name.toLowerCase() ?? ''} disc on ${squareName(idx)} and flipped ${n} ${n === 1 ? 'disc' : 'discs'}`;
  if (view.phase === 'PLAYING' && view.passed) text += `; ${nameOf(view.passed)} had no move and passed`;
  else if (view.phase === 'RESULT' && !view.abortedReason) {
    const c = view.counts || { B: 0, W: 0 };
    text += view.isDraw
      ? `; game over, a draw ${c.B}–${c.W}`
      : `; game over, ${nameOf(view.winnerId)} won ${Math.max(c.B, c.W)}–${Math.min(c.B, c.W)}`;
  }
  return `${text}.`;
}

export default function ReversiBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);
  const [hover, setHover] = useState(null);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const isPlaying = view.phase === 'PLAYING';
  const isMyTurn = isPlaying && view.turnPlayerId === me?.id && !room.paused;
  const myColor = view.myColor;
  const nameOf = (id) => (id === me?.id ? 'You' : room.players.find((p) => p.id === id)?.name || 'Opponent');
  const opponent = room.players.find((p) => p.id !== me?.id);
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const legal = new Set(isMyTurn ? view.legalMoves || [] : []);
  const flipped = new Set(view.lastFlipped || []);
  const counts = view.counts || { B: 0, W: 0 };
  const countOf = (pid) => counts[view.colors?.[pid]] ?? 0;
  const scoreLine = `${Math.max(counts.B, counts.W)}–${Math.min(counts.B, counts.W)}`;

  const passNote = isPlaying && view.passed ? `${nameOf(view.passed)} had no move and passed. ` : '';

  let statusText = '';
  let tone = 'neutral';
  if (room.paused) {
    statusText = 'Paused while your opponent reconnects';
    tone = 'paused';
  } else if (isPlaying) {
    if (isMyTurn) {
      statusText = view.passed && view.passed !== me?.id
        ? `${nameOf(view.passed)} had no move and passed. Your turn again`
        : `Your turn, place a ${DISC[myColor]?.name.toLowerCase()} disc`;
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      statusText = (
        <>
          {passNote}
          <BotThinking name={turnPlayer.name} />
        </>
      );
    } else {
      statusText = `${passNote}${turnPlayer?.name || 'Opponent'} is thinking…`;
    }
  } else if (view.abortedReason) {
    statusText = view.abortedReason;
  } else if (view.isDraw) {
    statusText = `It's a draw, ${counts.B}–${counts.W}`;
  } else if (view.winnerId === me?.id) {
    statusText = `You won ${scoreLine}`;
    tone = 'win';
  } else {
    statusText = `${opponent?.name || 'Opponent'} won ${scoreLine}`;
  }

  async function handlePlace(index) {
    if (!legal.has(index) || submitting) return;
    setHover(null);
    await act('place', { index });
  }

  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const colorBadges = {};
  for (const p of room.players) {
    const c = view.colors?.[p.id];
    if (c) colorBadges[p.id] = `${DISC[c].name} · ${countOf(p.id)}`;
  }

  const isWin = view.phase === 'RESULT' && view.winnerId === me?.id;
  const isLoss = view.phase === 'RESULT' && view.winnerId && view.winnerId !== me?.id;

  const rail = room.players.map((p) => {
    const wins = view.scores?.[p.id] ?? 0;
    const discs = countOf(p.id);
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={isPlaying && view.turnPlayerId === p.id}
        token={<ColorToken color={view.colors?.[p.id]} />}
        stat={`${discs} ${discs === 1 ? 'disc' : 'discs'} · ${wins} ${wins === 1 ? 'win' : 'wins'}`}
      />
    );
  });

  const rows = Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => r * SIZE + c));
  const announce = describeLastMove(view, nameOf);
  // Every placement adds exactly one disc, so the disc total counts moves.
  const announceKey = view.lastMove != null ? `${view.roundNumber}-${counts.B + counts.W}` : null;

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
      <style>{ANIMATIONS}</style>
      <div className="fit-square p-1">
        <div className="w-full h-full rounded-panel border-[3px] border-brass/80 bg-surface shadow-tray p-[2.5%]">
          <div
            className="w-full h-full grid grid-cols-8 grid-rows-8 gap-[0.35%] rounded-tile overflow-hidden bg-peacock/60 border border-peacock/60"
            role="grid"
            aria-label="Reversi board"
            onMouseLeave={() => setHover(null)}
          >
            {rows.map((row, r) => (
              <div key={r} role="row" className="contents">
                {row.map((idx) => {
                  const cell = view.board[idx];
                  const canPlay = legal.has(idx) && !submitting;
                  const isLast = view.lastMove === idx;
                  const isFlipped = flipped.has(idx);
                  const animClass = isLast ? 'rv-place' : isFlipped ? 'rv-flip' : '';
                  const label = `${squareName(idx)}: ${
                    cell ? `${DISC[cell].name} disc${isLast ? ', last move' : ''}` : canPlay ? 'empty, you can play here' : 'empty'
                  }`;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="gridcell"
                      // aria-disabled keeps keyboard focus on the square after a move.
                      aria-disabled={!canPlay}
                      onClick={() => canPlay && handlePlace(idx)}
                      onMouseEnter={() => canPlay && setHover(idx)}
                      onFocus={() => canPlay && setHover(idx)}
                      onBlur={() => setHover(null)}
                      aria-label={label}
                      className={`relative flex items-center justify-center bg-surface select-none ${
                        canPlay ? 'cursor-pointer' : 'cursor-default'
                      } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass`}
                    >
                      {/* Felt tint */}
                      <span className={`absolute inset-0 ${isLast ? 'bg-peacock/40' : 'bg-peacock/25'}`} aria-hidden="true" />
                      {isLast && (
                        <span className="absolute inset-0 bg-last/25 ring-[3px] ring-inset ring-last" aria-hidden="true" />
                      )}
                      {isFlipped && !isLast && <span className="absolute inset-0 bg-last/25" aria-hidden="true" />}
                      {cell ? (
                        <Disc
                          key={`${idx}-${cell}-${animClass ? view.lastMove : 'still'}`}
                          color={cell}
                          animClass={animClass}
                          className="relative w-[80%] h-[80%]"
                        />
                      ) : canPlay ? (
                        hover === idx ? (
                          <span className={`relative w-[80%] h-[80%] rounded-full ${DISC[myColor].ghost}`} aria-hidden="true" />
                        ) : (
                          <span className="relative w-[24%] h-[24%] rounded-full bg-ink/35" aria-hidden="true" />
                        )
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </GameFrame>
  );
}
