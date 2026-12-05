import React from 'react';
import useGameAction from '../shared/useGameAction.js';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';

function InkMark({ symbol, isWinning }) {
  const color = isWinning ? 'stroke-brass' : symbol === 'X' ? 'stroke-lacquer' : 'stroke-peacock';
  if (symbol === 'X') {
    return (
      <svg viewBox="0 0 80 80" className="w-[72%] h-[72%]" aria-hidden="true">
        <line x1="18" y1="18" x2="62" y2="62" className={`${color} ink-stroke`} strokeWidth="8" strokeLinecap="round" />
        <line x1="62" y1="18" x2="18" y2="62" className={`${color} ink-stroke`} strokeWidth="8" strokeLinecap="round" />
      </svg>
    );
  }
  if (symbol === 'O') {
    return (
      <svg viewBox="0 0 80 80" className="w-[72%] h-[72%]" aria-hidden="true">
        <circle cx="40" cy="40" r="23" fill="none" className={`${color} ink-stroke`} strokeWidth="8" strokeLinecap="round" />
      </svg>
    );
  }
  return null;
}

function SymbolToken({ symbol }) {
  return (
    <span
      className={`w-9 h-9 rounded-tile flex items-center justify-center flex-shrink-0 font-display font-black text-lg border ${
        symbol === 'X'
          ? 'bg-lacquer/10 text-lacquer border-lacquer/40'
          : 'bg-peacock/10 text-peacock border-peacock/40'
      }`}
      aria-label={`Plays ${symbol}`}
    >
      {symbol}
    </span>
  );
}

/** One sentence about the latest mark, for the screen-reader move log. */
function describeLastMove(view, me, room, size) {
  const last = view.lastMove;
  if (!last) return '';
  const mine = last.playerId === me?.id;
  const who = mine ? 'You' : room.players.find((p) => p.id === last.playerId)?.name ?? 'Opponent';
  const symbol = view.board[last.index] ?? view.symbols?.[last.playerId] ?? '';
  const row = Math.floor(last.index / size) + 1;
  const col = (last.index % size) + 1;
  let tail = '';
  if (view.phase === 'RESULT' && !view.abortedReason) {
    if (view.winnerId === last.playerId) tail = ' and won';
    else if (view.isDraw) tail = ", and it's a draw";
  }
  return `${who} placed ${symbol} in row ${row}, column ${col}${tail}.`;
}

export default function TicTacToeBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const isMyTurn = view.phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const opponent = room.players.find((p) => p.id !== me?.id);
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const winSet = new Set(view.winLine || []);
  const size = view.size ?? Math.round(Math.sqrt(view.board.length));
  const isOver = view.phase === 'RESULT';
  const lastIndex = view.lastMove?.index ?? null;
  const announce = describeLastMove(view, me, room, size);
  const announceKey = view.lastMove
    ? `${view.roundNumber}-${view.board.filter((c) => c !== null).length}-${lastIndex}`
    : null;

  // Strike-through across the winning line, in the board's 0–100 box. Cell
  // centres follow the grid's padding and gap (both are % of the board).
  let strike = null;
  if (isOver && view.winLine?.length >= 2) {
    const pad = size === 4 ? 3 : 4;
    const content = 100 - 2 * pad;
    const gap = (content * (size === 4 ? 2.25 : 3)) / 100;
    const cell = (content - (size - 1) * gap) / size;
    const centre = (k) => pad + k * (cell + gap) + cell / 2;
    const line = [...view.winLine].sort((a, b) => a - b);
    const [a, b] = [line[0], line[line.length - 1]];
    const x1 = centre(a % size);
    const y1 = centre(Math.floor(a / size));
    const x2 = centre(b % size);
    const y2 = centre(Math.floor(b / size));
    // Run a little past the outer marks.
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ext = cell * 0.32;
    const dx = ((x2 - x1) / len) * ext;
    const dy = ((y2 - y1) / len) * ext;
    strike = { x1: x1 - dx, y1: y1 - dy, x2: x2 + dx, y2: y2 + dy };
  }

  let statusText = '';
  let tone = 'neutral';
  if (room.paused) {
    statusText = 'Paused while your opponent reconnects';
    tone = 'paused';
  } else if (view.phase === 'PLAYING') {
    if (isMyTurn) {
      statusText = `Your turn, you play ${view.mySymbol}${size === 4 ? " · 4 in a row wins" : ""}`;
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      statusText = <BotThinking name={turnPlayer.name} />;
    } else {
      statusText = `${opponent?.name || 'Opponent'} is thinking…`;
    }
  } else if (view.abortedReason) {
    statusText = view.abortedReason;
  } else if (view.isDraw) {
    statusText = "It's a draw";
  } else if (view.winnerId === me?.id) {
    statusText = 'You won this round';
    tone = 'win';
  } else {
    statusText = `${opponent?.name || 'Opponent'} won this round`;
  }

  async function handleCellClick(index) {
    if (!isMyTurn || view.board[index] !== null || submitting) return;
    await act('move', { index });
  }

  const enrichedPlayers = room.players.map((p) => ({
    ...p,
    score: view.scores?.[p.id] ?? p.score ?? 0,
  }));
  const symbolBadges = {};
  for (const p of room.players) if (view.symbols?.[p.id]) symbolBadges[p.id] = view.symbols[p.id];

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
        token={<SymbolToken symbol={view.symbols?.[p.id]} />}
        stat={`${wins} ${wins === 1 ? 'win' : 'wins'}`}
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
      overlay={
        <ResultModal isOpen={view.phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Rematch">
          <ResultHeadline
            tone={view.abortedReason ? 'warn' : isWin ? 'win' : isLoss ? 'loss' : 'neutral'}
            icon={view.abortedReason ? '⚠️' : isWin ? '🏆' : isLoss ? '🪶' : '🤝'}
          >
            {statusText}
          </ResultHeadline>
          <Scoreboard players={enrichedPlayers} badges={symbolBadges} unitLabel="wins" title="Match score" />
        </ResultModal>
      }
    >
      <div className="fit-square p-1">
        <div
          className={`relative w-full h-full panel shadow-tray grid ${size === 4 ? 'p-[3%] gap-[2.25%]' : 'p-[4%] gap-[3%]'}`}
          style={{
            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
          }}
          role="group"
          aria-label={`Tic-Tac-Toe board, ${size} by ${size}, ${size} in a row wins`}
        >
          {view.board.map((cell, idx) => {
            const row = Math.floor(idx / size) + 1;
            const col = (idx % size) + 1;
            const isWinningCell = winSet.has(idx);
            const isLastMove = idx === lastIndex;
            const canPlay = isMyTurn && cell === null && !submitting;

            return (
              <button
                key={idx}
                type="button"
                // aria-disabled keeps keyboard focus on the cell after a move.
                aria-disabled={!canPlay}
                onClick={() => canPlay && handleCellClick(idx)}
                aria-label={`Row ${row}, column ${col}: ${cell || 'empty'}${isLastMove ? ', last move' : ''}${isWinningCell ? ', winning line' : ''}`}
                className={`rounded-tile border flex items-center justify-center transition select-none ${
                  isWinningCell
                    ? 'bg-brass/20 border-brass'
                    : cell !== null
                    ? 'bg-surface-2/60 border-line'
                    : canPlay
                    ? 'bg-surface-2/40 border-line hover:bg-surface-2 hover:border-brass cursor-pointer active:scale-[0.97]'
                    : 'bg-surface-2/30 border-line/60 cursor-default'
                } ${
                  isLastMove && isOver
                    ? 'ring-[3px] ring-lacquer ring-offset-2 ring-offset-surface'
                    : isLastMove
                    ? 'ring-2 ring-lacquer/40'
                    : ''
                } ${isOver && cell !== null && winSet.size > 0 && !isWinningCell ? 'opacity-55' : ''}`}
              >
                <InkMark symbol={cell} isWinning={isWinningCell} />
              </button>
            );
          })}
          {strike && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
              <line {...strike} pathLength="100" className="stroke-lacquer win-strike" strokeWidth={size === 4 ? 2.2 : 2.8} strokeLinecap="round" opacity="0.85" />
            </svg>
          )}
        </div>
      </div>
    </GameFrame>
  );
}
