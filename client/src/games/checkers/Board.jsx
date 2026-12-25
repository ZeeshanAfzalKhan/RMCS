import React, { useEffect, useState } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import useGameAction from '../shared/useGameAction.js';

const SIZE = 8;
const COLS = 'abcdefgh';

// Dark men are lacquer with a brass crown when kinged; light men are brass
// with a deep-lacquer crown. Both pairs contrast in day and evening themes.
const PIECE = {
  dark: { name: 'Lacquer', fill: 'bg-lacquer', rim: 'border-on-lacquer/35', crown: 'fill-brass' },
  light: { name: 'Brass', fill: 'bg-brass', rim: 'border-lacquer-deep/30', crown: 'fill-lacquer-deep' },
};

const ANIMATIONS = `
@keyframes ck-land {
  0% { transform: scale(1.18); }
  100% { transform: scale(1); }
}
.ck-land { animation: ck-land 0.22s cubic-bezier(0.22, 1, 0.36, 1) both; }
`;

function Crown({ className }) {
  return (
    <svg viewBox="0 0 24 24" className="absolute inset-[22%]" aria-hidden="true">
      <path d="M3 18 L4.5 7 L9 11.5 L12 5 L15 11.5 L19.5 7 L21 18 Z" className={className} />
    </svg>
  );
}

function Piece({ piece, className = '', animClass = '' }) {
  const look = PIECE[piece.color];
  return (
    <span
      className={`relative block rounded-full ${look.fill} shadow-lift ring-1 ring-inset ring-ink/20 ${animClass} ${className}`}
      aria-hidden="true"
    >
      <span className={`absolute inset-[16%] rounded-full border-2 ${look.rim}`} />
      {piece.king && <Crown className={look.crown} />}
    </span>
  );
}

function ColorToken({ color }) {
  if (!color) return null;
  return (
    <span
      className="w-9 h-9 rounded-tile flex items-center justify-center flex-shrink-0 border border-line bg-peacock/15"
      aria-label={`Plays ${PIECE[color].name}`}
      title={PIECE[color].name}
    >
      <Piece piece={{ color, king: false }} className="w-6 h-6" />
    </span>
  );
}

/** Algebraic-style name from the dark player's side: a1 is bottom-left. */
function squareName(idx) {
  return `${COLS[idx % SIZE]}${SIZE - Math.floor(idx / SIZE)}`;
}

/** One sentence about the latest step, for the screen-reader move log. */
function describeLastMove(view, me, room) {
  const last = view.lastMove;
  if (!last) return '';
  const nameOf = (id) => (id === me?.id ? 'You' : room.players.find((p) => p.id === id)?.name || 'Opponent');
  const who = nameOf(last.by);
  const path = last.path ?? [last.from, last.to];
  const captures = last.captures ?? [last.captured];
  let text =
    last.captured != null
      ? `${who} jumped from ${path.map(squareName).join(' to ')}, capturing ${
          captures.length > 1 ? `${captures.length} pieces` : `the piece on ${squareName(last.captured)}`
        }`
      : `${who} moved from ${squareName(last.from)} to ${squareName(last.to)}`;
  if (last.crowned) text += ' and was crowned king';
  if (view.phase === 'PLAYING' && view.mustContinueFrom != null) text += '; the jump continues';
  else if (view.phase === 'RESULT' && !view.abortedReason) {
    text += view.isDraw ? "; it's a draw" : `; ${nameOf(view.winnerId)} won`;
  }
  return `${text}.`;
}

export default function CheckersBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);
  const [picked, setPicked] = useState(null);

  const turnKey = `${view?.turnPlayerId}-${view?.mustContinueFrom}-${view?.lastMove?.to}`;
  useEffect(() => setPicked(null), [turnKey]);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const isPlaying = view.phase === 'PLAYING';
  const isMyTurn = isPlaying && view.turnPlayerId === me?.id && !room.paused;
  const myColor = view.myColor;
  const flip = myColor === 'light'; // your own pieces always sit at the bottom
  const opponent = room.players.find((p) => p.id !== me?.id);
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);

  const myMoves = isMyTurn ? view.legalMoves || [] : [];
  const mustCapture = myMoves.some((m) => m.capture);
  const movable = new Set(myMoves.map((m) => m.from));
  // A continuing jump, or a lone movable piece, is picked automatically.
  const autoPick = view.mustContinueFrom ?? (movable.size === 1 ? [...movable][0] : null);
  const selected = isMyTurn ? (movable.has(picked) ? picked : autoPick) : null;
  const targets = new Map(myMoves.filter((m) => m.from === selected).map((m) => [m.to, m]));
  const last = view.lastMove;
  // A multi-jump is one move: mark every square it touched, not only the last hop.
  const lastPath = last ? last.path ?? [last.from, last.to] : [];
  const lastTaken = new Set(last ? last.captures ?? (last.captured != null ? [last.captured] : []) : []);
  const announce = describeLastMove(view, me, room);
  const capturedTotal = Object.values(view.captured || {}).reduce((a, b) => a + b, 0);
  const announceKey = last
    ? `${view.roundNumber}-${last.by}-${last.from}-${last.to}-${view.quietPlies ?? 0}-${capturedTotal}`
    : null;

  let statusText = '';
  let tone = 'neutral';
  const quietLeft = Math.ceil(((view.quietPlyLimit ?? 80) - (view.quietPlies ?? 0)) / 2);
  const drawNote = isPlaying && quietLeft <= 10 ? ` · draw in ${quietLeft} quiet ${quietLeft === 1 ? 'move' : 'moves'}` : '';
  if (room.paused) {
    statusText = 'Paused while your opponent reconnects';
    tone = 'paused';
  } else if (isPlaying) {
    if (isMyTurn) {
      statusText = view.mustContinueFrom != null
        ? 'Keep jumping with the same piece'
        : mustCapture
        ? 'Your turn, a capture is required'
        : 'Your turn, pick a piece to move';
      statusText += drawNote;
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      statusText = <BotThinking name={turnPlayer.name} />;
    } else {
      statusText = `${turnPlayer?.name || 'Opponent'} is ${view.mustContinueFrom != null ? 'jumping' : 'thinking'}…${drawNote}`;
    }
  } else if (view.abortedReason) {
    statusText = view.abortedReason;
  } else if (view.isDraw) {
    statusText = "It's a draw: 40 moves each without a capture";
  } else if (view.winnerId === me?.id) {
    statusText = 'You won this round';
    tone = 'win';
  } else {
    statusText = `${opponent?.name || 'Opponent'} won this round`;
  }

  async function handleSquare(idx) {
    if (!isMyTurn || submitting) return;
    const move = targets.get(idx);
    if (move) {
      await act('move', { from: move.from, to: move.to });
      setPicked(null);
      return;
    }
    if (movable.has(idx) && view.mustContinueFrom == null) {
      setPicked(idx === picked ? null : idx);
      return;
    }
    if (view.mustContinueFrom == null) setPicked(null);
  }

  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const colorBadges = {};
  for (const p of room.players) if (view.colors?.[p.id]) colorBadges[p.id] = PIECE[view.colors[p.id]].name;

  const isWin = view.phase === 'RESULT' && view.winnerId === me?.id;
  const isLoss = view.phase === 'RESULT' && view.winnerId && view.winnerId !== me?.id;

  const rail = room.players.map((p) => {
    const wins = view.scores?.[p.id] ?? 0;
    const taken = view.captured?.[p.id] ?? 0;
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={isPlaying && view.turnPlayerId === p.id}
        token={<ColorToken color={view.colors?.[p.id]} />}
        stat={`${taken} captured · ${wins} ${wins === 1 ? 'win' : 'wins'}`}
      />
    );
  });

  // Display order: row-major from the viewer's side.
  const rows = Array.from({ length: SIZE }, (_, r) =>
    Array.from({ length: SIZE }, (_, c) => {
      const idx = r * SIZE + c;
      return flip ? SIZE * SIZE - 1 - idx : idx;
    })
  );

  return (
    <GameFrame
      room={room}
      status={statusText}
      tone={tone}
      round={view.roundNumber}
      rail={rail}
      announce={announce}
      announceKey={announceKey}
      sound={last?.captured != null ? 'capture' : last?.crowned ? 'score' : 'stone'}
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
            className="w-full h-full grid grid-cols-8 grid-rows-8 rounded-tile overflow-hidden border border-line"
            role="grid"
            aria-label={`Checkers board, ${flip ? 'brass' : 'lacquer'} side at the bottom`}
          >
            {rows.map((row, r) => (
              <div key={r} role="row" className="contents">
                {row.map((idx) => {
                  const playable = Math.floor(idx / SIZE) % 2 !== (idx % SIZE) % 2;
                  const piece = view.board[idx];
                  const isSelected = selected === idx;
                  const target = targets.get(idx);
                  const canPick = movable.has(idx) && view.mustContinueFrom == null && !submitting;
                  const isLastTo = last?.to === idx;
                  const isLastFrom = !isLastTo && lastPath.includes(idx);
                  const isLastTaken = lastTaken.has(idx) && !piece;
                  const interactive = !!target || canPick;
                  const forcedGlow = isMyTurn && mustCapture && movable.has(idx) && !isSelected;

                  let label = `${squareName(idx)}: `;
                  if (piece) label += `${PIECE[piece.color].name} ${piece.king ? 'king' : 'man'}`;
                  else label += playable ? 'empty' : 'unused square';
                  if (isLastTo) label += ', last move';
                  if (isSelected) label += ', selected';
                  else if (canPick) label += mustCapture ? ', can capture' : ', can move';
                  if (target) label += target.capture ? ', jump here to capture' : ', move here';

                  if (!playable) {
                    return <div key={idx} role="gridcell" aria-label={label} className="bg-surface-2" />;
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="gridcell"
                      // aria-disabled keeps keyboard focus on the square after a move.
                      aria-disabled={!interactive || submitting}
                      onClick={() => interactive && !submitting && handleSquare(idx)}
                      aria-label={label}
                      aria-pressed={canPick ? isSelected : undefined}
                      className={`relative flex items-center justify-center select-none bg-surface ${
                        interactive ? 'cursor-pointer' : 'cursor-default'
                      } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass`}
                    >
                      <span className="absolute inset-0 bg-peacock/40" aria-hidden="true" />
                      {isLastTo && (
                        <span className="absolute inset-0 bg-last/25 ring-[3px] ring-inset ring-last" aria-hidden="true" />
                      )}
                      {isLastFrom && (
                        <span className="absolute inset-0 bg-last/20 border-[3px] border-dashed border-last" aria-hidden="true" />
                      )}
                      {isLastTaken && (
                        <svg viewBox="0 0 40 40" className="absolute inset-[28%]" aria-hidden="true">
                          <path d="M8 8 L32 32 M32 8 L8 32" className="stroke-last" strokeWidth="6" strokeLinecap="round" />
                        </svg>
                      )}
                      {piece && (
                        <span
                          className={`relative w-[80%] h-[80%] rounded-full transition ${
                            isSelected
                              ? 'ring-[3px] ring-ink ring-offset-2 ring-offset-transparent scale-105'
                              : forcedGlow
                              ? 'ring-[3px] ring-warn animate-pulse-soft'
                              : canPick
                              ? 'hover:scale-105'
                              : ''
                          }`}
                        >
                          <Piece
                            key={last?.to === idx ? `land-${last.from}` : 'still'}
                            piece={piece}
                            animClass={last?.to === idx ? 'ck-land' : ''}
                            className="w-full h-full"
                          />
                        </span>
                      )}
                      {target && (
                        <span
                          className={`relative rounded-full ${
                            target.capture
                              ? 'w-[46%] h-[46%] border-[3px] border-ink/70 bg-ink/10'
                              : 'w-[30%] h-[30%] bg-ink/45'
                          }`}
                          aria-hidden="true"
                        />
                      )}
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
