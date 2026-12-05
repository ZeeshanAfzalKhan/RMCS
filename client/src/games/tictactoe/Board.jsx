import React, { useState } from 'react';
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

export default function TicTacToeBoard({ view, me, send, room }) {
  const [submitting, setSubmitting] = useState(false);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const isMyTurn = view.phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const opponent = room.players.find((p) => p.id !== me?.id);
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const winSet = new Set(view.winLine || []);
  const size = view.size ?? Math.round(Math.sqrt(view.board.length));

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
    setSubmitting(true);
    await send('move', { index });
    setSubmitting(false);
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
      overlay={
        <ResultModal isOpen={view.phase === 'RESULT'} isHost={isHost} rematchLabel="Rematch">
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
          className={`w-full h-full panel shadow-tray grid ${size === 4 ? 'p-[3%] gap-[2.25%]' : 'p-[4%] gap-[3%]'}`}
          style={{
            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
          }}
          role="grid"
          aria-label={`Tic-Tac-Toe board, ${size} by ${size}, ${size} in a row wins`}
        >
          {view.board.map((cell, idx) => {
            const row = Math.floor(idx / size) + 1;
            const col = (idx % size) + 1;
            const isWinningCell = winSet.has(idx);
            const canPlay = isMyTurn && cell === null && !submitting;

            return (
              <button
                key={idx}
                type="button"
                role="gridcell"
                disabled={!canPlay}
                onClick={() => handleCellClick(idx)}
                aria-label={`Row ${row}, column ${col}: ${cell || 'empty'}`}
                className={`rounded-tile border flex items-center justify-center transition select-none ${
                  isWinningCell
                    ? 'bg-brass/20 border-brass'
                    : cell !== null
                    ? 'bg-surface-2/60 border-line'
                    : canPlay
                    ? 'bg-surface-2/40 border-line hover:bg-surface-2 hover:border-brass cursor-pointer active:scale-[0.97]'
                    : 'bg-surface-2/30 border-line/60 cursor-default'
                }`}
              >
                <InkMark symbol={cell} isWinning={isWinningCell} />
              </button>
            );
          })}
        </div>
      </div>
    </GameFrame>
  );
}
