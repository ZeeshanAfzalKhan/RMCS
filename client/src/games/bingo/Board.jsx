import React, { useEffect, useMemo, useState } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import useGameAction from '../shared/useGameAction.js';

const WORD = 'BINGO';
const SIZE = 5;
const CELLS = SIZE * SIZE;

// Same 12 lines as the server: 5 rows, 5 columns, 2 diagonals.
const LINES = (() => {
  const lines = [];
  for (let r = 0; r < SIZE; r++) lines.push(Array.from({ length: SIZE }, (_, c) => r * SIZE + c));
  for (let c = 0; c < SIZE; c++) lines.push(Array.from({ length: SIZE }, (_, r) => r * SIZE + c));
  lines.push(Array.from({ length: SIZE }, (_, i) => i * SIZE + i));
  lines.push(Array.from({ length: SIZE }, (_, i) => i * SIZE + (SIZE - 1 - i)));
  return lines;
})();

const emptyDraft = () => Array(CELLS).fill(null);

function shuffled() {
  const g = Array.from({ length: CELLS }, (_, i) => i + 1);
  for (let i = g.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [g[i], g[j]] = [g[j], g[i]];
  }
  return g;
}

/** B-I-N-G-O letters, lit one per completed line, trimmed to the target. */
function Letters({ count, target, size = 'lg' }) {
  return (
    <div className="flex justify-center gap-[2%] w-full" aria-label={`${Math.min(count, target)} of ${target} lines`}>
      {WORD.slice(0, target)
        .split('')
        .map((ch, i) => (
          <span
            key={ch}
            className={`flex-1 max-w-[3.25rem] aspect-square rounded-tile flex items-center justify-center font-display font-black transition-colors ${
              size === 'lg' ? 'text-[clamp(0.9rem,5cqmin,1.75rem)]' : 'text-[0.65rem]'
            } ${i < count ? 'bg-lacquer text-on-lacquer' : 'bg-surface-2 text-muted/60 border border-line'}`}
            aria-hidden="true"
          >
            {ch}
          </span>
        ))}
    </div>
  );
}

/** Small read-only grid for the result sheet. */
function MiniGrid({ grid, lines, called }) {
  const lineCells = new Set(lines.flatMap((idx) => LINES[idx]));
  const calledSet = new Set(called);
  return (
    <div className="grid grid-cols-5 gap-0.5" aria-hidden="true">
      {grid.map((n, i) => (
        <span
          key={i}
          className={`aspect-square rounded-[0.3rem] flex items-center justify-center text-[0.7rem] font-bold tabular-nums ${
            lineCells.has(i)
              ? 'bg-brass/30 text-ink'
              : calledSet.has(n)
              ? 'bg-surface-2 text-muted line-through'
              : 'bg-surface text-ink border border-line/60'
          }`}
        >
          {n}
        </span>
      ))}
    </div>
  );
}

/** One sentence about the latest call, for the screen-reader move log. */
function describeLastCall(view, me, nameOf) {
  const last = view.lastCall;
  if (!last) return '';
  const who = last.playerId === me?.id ? 'You' : nameOf(last.playerId);
  const onMine = view.myGrid?.includes(last.number);
  return `${who} called ${last.number}${view.myGrid ? (onMine ? ', marked on your grid' : '') : ''}.`;
}

export default function BingoBoard({ view, me, send, room }) {
  const [draft, setDraft] = useState(emptyDraft);
  const { submitting, act } = useGameAction(send);

  // Fresh, empty draft for each new round.
  useEffect(() => {
    if (view?.phase === 'SETUP' && !view?.myGrid) setDraft(emptyDraft());
  }, [view?.roundNumber, view?.phase, view?.myGrid]);

  const calledSet = useMemo(() => new Set(view?.called ?? []), [view?.called]);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const target = view.linesToWin ?? 5;
  const phase = view.phase;
  const inSetup = phase === 'SETUP';
  const locked = !!view.myGrid;
  const isMyTurn = phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const nameOf = (id) => room.players.find((p) => p.id === id)?.name ?? 'Someone';
  const myLineCount = view.myLines?.length ?? 0;
  const myLineCells = new Set((view.myLines ?? []).flatMap((idx) => LINES[idx]));
  const announce = describeLastCall(view, me, nameOf);
  const announceKey = view.lastCall ? `${view.roundNumber}-${view.called?.length ?? 0}` : null;

  // Grid shown on the tray: your draft while arranging, your locked grid after.
  const grid = locked ? view.myGrid : draft;
  const placed = draft.filter((n) => n !== null).length;
  const nextNumber = (() => {
    const used = new Set(draft);
    for (let n = 1; n <= CELLS; n++) if (!used.has(n)) return n;
    return null;
  })();

  // ── Status line ────────────────────────────────────────────────
  let status = '';
  let tone = 'neutral';
  const waitingFor = view.playerOrder.filter((pid) => !view.ready?.[pid]);
  if (room.paused) {
    status = 'Paused while a player reconnects';
    tone = 'paused';
  } else if (inSetup) {
    if (!locked) {
      status = placed < CELLS ? `Arrange your grid: tap a square to place ${nextNumber}` : 'Grid full. Lock it in when you are happy.';
      tone = 'turn';
    } else {
      status = `Locked in. Waiting for ${waitingFor.length} more player${waitingFor.length === 1 ? '' : 's'}…`;
    }
  } else if (phase === 'PLAYING') {
    if (isMyTurn) {
      status = 'Your turn: tap a number to call it';
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      status = <BotThinking name={turnPlayer.name} />;
    } else {
      status = `${turnPlayer?.name ?? 'Next player'} is calling…`;
    }
  } else if (view.abortedReason) {
    status = view.abortedReason;
  } else if (view.isTie) {
    const names = view.winners.map(nameOf);
    status = `Shared win: ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  } else if (view.winners?.includes(me?.id)) {
    status = 'BINGO! You won this round';
    tone = 'win';
  } else {
    status = `${nameOf(view.winners?.[0])} called BINGO`;
  }

  // ── Actions ────────────────────────────────────────────────────
  function handleSetupTap(i) {
    if (locked || submitting) return;
    setDraft((d) => {
      const next = [...d];
      if (next[i] !== null) next[i] = null; // tap again to take a number back
      else if (nextNumber !== null) next[i] = nextNumber;
      return next;
    });
  }

  async function lockIn() {
    if (placed < CELLS || submitting) return;
    await act('arrange', { grid: draft });
  }

  async function callNumber(n) {
    if (!isMyTurn || calledSet.has(n) || submitting) return;
    await act('call', { number: n });
  }

  // ── Player rail ────────────────────────────────────────────────
  const rail = room.players.map((p) => {
    const lines = view.lines?.[p.id] ?? 0;
    const wins = view.scores?.[p.id] ?? 0;
    const stat = inSetup
      ? view.ready?.[p.id]
        ? 'Ready'
        : 'Arranging…'
      : `${Math.min(lines, target)} of ${target} lines, ${wins} ${wins === 1 ? 'win' : 'wins'}`;
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={phase === 'PLAYING' && view.turnPlayerId === p.id}
        token={
          <span
            className={`w-9 h-9 rounded-tile flex items-center justify-center flex-shrink-0 font-display font-black text-sm ${
              lines >= target ? 'bg-lacquer text-on-lacquer' : 'bg-surface-2 text-ink border border-line'
            }`}
            aria-label={`${Math.min(lines, target)} letters of ${WORD.slice(0, target)}`}
          >
            {inSetup ? (view.ready?.[p.id] ? '✓' : '…') : WORD.slice(0, Math.min(lines, target)) || '–'}
          </span>
        }
        stat={stat}
      />
    );
  });

  // ── Result sheet ───────────────────────────────────────────────
  const isWinner = view.winners?.includes(me?.id);
  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));

  const overlay = (
    <ResultModal isOpen={phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Next Round">
      <ResultHeadline
        tone={view.abortedReason ? 'warn' : view.isTie ? 'neutral' : isWinner ? 'win' : 'loss'}
        icon={view.abortedReason ? '⚠️' : view.isTie ? '🤝' : isWinner ? '🎉' : '🎱'}
      >
        {status}
      </ResultHeadline>

      {view.revealed && (
        <section aria-label="Everyone's grids">
          <h3 className="font-display font-bold text-base mb-2">Everyone's grids</h3>
          <div className="grid grid-cols-2 gap-3">
            {view.playerOrder.map((pid) =>
              view.revealed[pid]?.grid ? (
                <div key={pid} className="panel p-2">
                  <p className="text-sm font-bold truncate mb-1.5">
                    {nameOf(pid)}
                    <span className="font-normal text-muted"> · {view.revealed[pid].lines.length} lines</span>
                  </p>
                  <MiniGrid grid={view.revealed[pid].grid} lines={view.revealed[pid].lines} called={view.called} />
                </div>
              ) : null
            )}
          </div>
        </section>
      )}

      <Scoreboard players={enrichedPlayers} unitLabel="wins" title="Match score" />
    </ResultModal>
  );

  // ── Tray ───────────────────────────────────────────────────────
  return (
    <GameFrame
      room={room}
      status={status}
      tone={tone}
      round={view.roundNumber}
      rail={rail}
      overlay={overlay}
      announce={announce}
      announceKey={announceKey}
    >
      <div className="fit-square p-1">
        <div className="w-full h-full panel shadow-tray p-[3%] flex flex-col gap-[2.5%]">
          {/* Top row: your letters, or set-up progress */}
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <Letters count={myLineCount} target={target} />
            </div>
            {!inSetup && view.lastCall && (
              <div className="flex-shrink-0 text-right leading-tight" aria-live="polite">
                <span className="block text-[0.7rem] text-muted">Last call</span>
                <span className="font-display font-black text-lacquer text-[clamp(1rem,6cqmin,2rem)] tabular-nums">
                  {view.lastCall.number}
                </span>
                <span className="sr-only"> called by {nameOf(view.lastCall.playerId)}</span>
              </div>
            )}
          </div>

          {/* 5×5 grid */}
          <div className="flex-1 min-h-0 grid grid-cols-5 grid-rows-5 gap-[1.5%]" role="group" aria-label="Your Bingo grid">
            {grid.map((n, i) => {
              const isCalled = n !== null && calledSet.has(n);
              const onLine = myLineCells.has(i);
              const isLast = view.lastCall?.number === n && n !== null;
              const canSetup = inSetup && !locked && !submitting && (n !== null || nextNumber !== null);
              const canCall = isMyTurn && !isCalled && !submitting;
              const row = Math.floor(i / SIZE) + 1;
              const col = (i % SIZE) + 1;

              let label = `Row ${row}, column ${col}: `;
              if (n === null) label += 'empty';
              else label += `${n}${isCalled ? ', called' : ''}${isLast ? ', last call' : ''}${onLine ? ', on a complete line' : ''}`;

              return (
                <button
                  key={i}
                  type="button"
                  // aria-disabled, not disabled: a disabled button drops keyboard
                  // focus to <body> the moment it is pressed.
                  aria-disabled={!(canSetup || canCall)}
                  onClick={() => {
                    if (!(canSetup || canCall)) return;
                    if (inSetup) handleSetupTap(i);
                    else callNumber(n);
                  }}
                  aria-label={label}
                  className={`relative rounded-tile border flex items-center justify-center font-bold tabular-nums select-none transition text-[clamp(0.85rem,5.5cqmin,1.9rem)] ${
                    onLine
                      ? 'bg-brass/25 border-brass text-ink'
                      : isCalled
                      ? 'bg-surface-2 border-line/60 text-muted'
                      : n === null
                      ? 'bg-surface-2/40 border-dashed border-line text-muted'
                      : 'bg-surface border-line text-ink'
                  } ${isLast ? 'ring-[3px] ring-last ring-offset-1 ring-offset-surface' : ''} ${
                    canCall || (canSetup && n === null)
                      ? 'cursor-pointer hover:border-brass hover:bg-surface-2 active:scale-[0.96]'
                      : canSetup
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  }`}
                >
                  {n}
                  {isCalled && (
                    <svg viewBox="0 0 40 40" className="absolute inset-[18%] pointer-events-none" aria-hidden="true">
                      <line x1="8" y1="32" x2="32" y2="8" className="stroke-lacquer/70 ink-stroke" strokeWidth="3.5" strokeLinecap="round" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>

          {/* Set-up controls, or call progress */}
          {inSetup && !locked ? (
            <div className="flex gap-2">
              <button type="button" className="btn-secondary flex-1 min-h-[40px] px-2" onClick={() => setDraft(shuffled())}>
                Shuffle
              </button>
              <button
                type="button"
                className="btn-secondary flex-1 min-h-[40px] px-2"
                onClick={() => setDraft(emptyDraft())}
                disabled={placed === 0}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn-primary flex-[1.4] min-h-[40px] px-2"
                onClick={lockIn}
                disabled={placed < CELLS || submitting}
              >
                {placed < CELLS ? `${placed} of 25` : 'Lock in'}
              </button>
            </div>
          ) : (
            <p className="text-xs sm:text-sm text-muted text-center tabular-nums">
              {inSetup ? 'Your grid is locked in.' : `${view.called.length} of 25 numbers called`}
            </p>
          )}
        </div>
      </div>
    </GameFrame>
  );
}
