import React, { useState } from 'react';
import RoomHeader from '../../components/RoomHeader.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal from '../../components/ResultModal.jsx';
import BotBadge, { BotThinking } from '../../components/BotBadge.jsx';

function InkMark({ symbol, isWinning }) {
  if (symbol === 'X') {
    return (
      <svg
        viewBox="0 0 80 80"
        className="w-12 h-12 sm:w-14 sm:h-14"
        aria-hidden="true"
      >
        <line
          x1="18"
          y1="18"
          x2="62"
          y2="62"
          stroke={isWinning ? '#b45309' : '#6b1515'}
          strokeWidth="8"
          strokeLinecap="round"
          className="ink-stroke"
        />
        <line
          x1="62"
          y1="18"
          x2="18"
          y2="62"
          stroke={isWinning ? '#b45309' : '#6b1515'}
          strokeWidth="8"
          strokeLinecap="round"
          className="ink-stroke"
        />
      </svg>
    );
  }

  if (symbol === 'O') {
    return (
      <svg
        viewBox="0 0 80 80"
        className="w-12 h-12 sm:w-14 sm:h-14"
        aria-hidden="true"
      >
        <circle
          cx="40"
          cy="40"
          r="23"
          fill="none"
          stroke={isWinning ? '#b45309' : '#1e3a5f'}
          strokeWidth="8"
          strokeLinecap="round"
          className="ink-stroke"
        />
      </svg>
    );
  }

  return null;
}

export default function TicTacToeBoard({ view, me, send, room }) {
  const [submitting, setSubmitting] = useState(false);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const isMyTurn = view.phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const opponent = room.players.find((p) => p.id !== me?.id);
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const winSet = new Set(view.winLine || []);

  let statusText = '';
  if (room.paused) {
    statusText = '⏸ Match paused — waiting for opponent to reconnect…';
  } else if (view.phase === 'PLAYING') {
    statusText = isMyTurn
      ? `Your turn (${view.mySymbol})`
      : turnPlayer?.isBot
      ? <BotThinking name={turnPlayer.name} />
      : `${opponent?.name || 'Opponent'}'s turn…`;
  } else if (view.abortedReason) {
    statusText = view.abortedReason;
  } else if (view.isDraw) {
    statusText = "It's a draw!";
  } else if (view.winnerId === me?.id) {
    statusText = 'You won this round!';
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
  for (const p of room.players) {
    if (view.symbols?.[p.id]) {
      symbolBadges[p.id] = view.symbols[p.id];
    }
  }

  const isWin = view.phase === 'RESULT' && view.winnerId === me?.id;
  const isLoss = view.phase === 'RESULT' && view.winnerId && view.winnerId !== me?.id;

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
        <p className="font-display font-bold text-sm tracking-wide">
          Round {view.roundNumber} · {statusText}
        </p>
      </div>

      <div className="flex-1 flex flex-col items-center px-4 py-6 gap-6 max-w-lg mx-auto w-full">
        <RoomHeader gameMeta={room.gameMeta} roomCode={room.code} />

        {/* Player Matchup Pill */}
        <div className="w-full grid grid-cols-2 gap-3">
          {room.players.map((p) => {
            const sym = view.symbols?.[p.id];
            const active = view.phase === 'PLAYING' && view.turnPlayerId === p.id;
            const isMe = p.id === me?.id;
            return (
              <div
                key={p.id}
                className={`card-parchment p-3 flex items-center justify-between gap-2 transition-all ${
                  active ? 'border-gold-500 ring-2 ring-gold-400 ring-opacity-50' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="font-body font-bold text-maroon-800 text-sm truncate">
                    {p.name} {isMe && <span className="text-xs font-normal text-parchment-500">(you)</span>}
                  </p>
                  {p.isBot && <BotBadge difficulty={p.difficulty} className="mt-0.5" />}
                  <p className="font-display text-xs text-parchment-500">
                    {view.scores?.[p.id] ?? 0} {(view.scores?.[p.id] ?? 0) === 1 ? 'win' : 'wins'}
                  </p>
                </div>
                <span
                  className={`font-display font-black text-xl w-9 h-9 rounded-lg flex items-center justify-center border ${
                    sym === 'X'
                      ? 'bg-maroon-700 text-parchment-100 border-maroon-800'
                      : 'bg-parchment-200 text-maroon-800 border-parchment-400'
                  }`}
                >
                  {sym}
                </span>
              </div>
            );
          })}
        </div>

        {/* 3x3 Paper Board */}
        <div
          className="card-parchment p-4 sm:p-6 w-full max-w-xs sm:max-w-sm aspect-square"
          role="grid"
          aria-label="Tic-Tac-Toe board"
        >
          <div className="grid grid-cols-3 grid-rows-3 gap-2 sm:gap-3 w-full h-full">
            {view.board.map((cell, idx) => {
              const row = Math.floor(idx / 3) + 1;
              const col = (idx % 3) + 1;
              const isWinningCell = winSet.has(idx);
              const canPlay = isMyTurn && cell === null && !submitting;

              return (
                <button
                  key={idx}
                  type="button"
                  role="gridcell"
                  disabled={!canPlay}
                  onClick={() => handleCellClick(idx)}
                  aria-label={`Row ${row}, Column ${col}: ${cell || 'empty'}`}
                  className={`rounded-xl border-2 flex items-center justify-center transition-all duration-150 select-none ${
                    isWinningCell
                      ? 'bg-gold-400 bg-opacity-30 border-gold-500 shadow-md scale-[1.02]'
                      : cell !== null
                      ? 'bg-parchment-50 border-parchment-300'
                      : canPlay
                      ? 'bg-parchment-50 border-parchment-300 hover:bg-parchment-200 hover:border-gold-500 cursor-pointer active:scale-95'
                      : 'bg-parchment-50 border-parchment-200 cursor-default opacity-80'
                  }`}
                >
                  <InkMark symbol={cell} isWinning={isWinningCell} />
                </button>
              );
            })}
          </div>
        </div>

        <Scoreboard players={enrichedPlayers} badges={symbolBadges} unitLabel="wins" />
      </div>

      {/* Result Modal */}
      <ResultModal
        isOpen={view.phase === 'RESULT'}
        isHost={isHost}
        rematchLabel="Rematch"
      >
        <div
          className={`rounded-xl p-6 mb-4 text-center border-4 ${
            view.abortedReason
              ? 'bg-amber-50 border-amber-500'
              : isWin
              ? 'bg-green-50 border-green-500'
              : isLoss
              ? 'bg-red-50 border-red-500'
              : 'bg-parchment-100 border-gold-500'
          }`}
        >
          <div className="text-5xl mb-3" aria-hidden="true">
            {view.abortedReason ? '⚠️' : isWin ? '🏆' : isLoss ? '😔' : '🤝'}
          </div>
          <p className="font-display font-bold text-xl text-maroon-800">{statusText}</p>
        </div>

        <Scoreboard players={enrichedPlayers} badges={symbolBadges} unitLabel="wins" />
      </ResultModal>
    </div>
  );
}
