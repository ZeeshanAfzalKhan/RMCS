import React from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import Die from '../../components/Die.jsx';
import useGameAction from '../shared/useGameAction.js';
import useFreshRoll from '../shared/useFreshRoll.js';

const SEAT_BG = ['bg-p1', 'bg-p2', 'bg-p3', 'bg-p4', 'bg-lacquer', 'bg-peacock'];
const SEAT_FAINT = ['bg-p1/35', 'bg-p2/35', 'bg-p3/35', 'bg-p4/35', 'bg-lacquer/35', 'bg-peacock/35'];

function SeatToken({ seat, total }) {
  return (
    <span
      className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-display font-black text-sm text-surface tabular-nums ${
        SEAT_BG[seat % SEAT_BG.length]
      }`}
      aria-label={`${total} points banked`}
    >
      {total}
    </span>
  );
}

/** Banked points (solid) plus the points at stake this turn (faint), out of the target. */
function ProgressBar({ seat, banked, atStake, target, name }) {
  const pct = (n) => `${Math.min(100, (n / target) * 100)}%`;
  return (
    <span
      className="relative inline-block w-14 h-2 rounded-full bg-surface-2 border border-line/70 overflow-hidden align-middle"
      role="progressbar"
      aria-label={`${name}: ${banked} of ${target}`}
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={banked}
    >
      {atStake > 0 && (
        <span
          className={`absolute inset-y-0 left-0 ${SEAT_FAINT[seat % SEAT_FAINT.length]} transition-[width] duration-300`}
          style={{ width: pct(banked + atStake) }}
        />
      )}
      <span
        className={`absolute inset-y-0 left-0 ${SEAT_BG[seat % SEAT_BG.length]} transition-[width] duration-300`}
        style={{ width: pct(banked) }}
      />
    </span>
  );
}

export default function PigBoard({ view, me, send, room }) {
  const { submitting, act: sendAction } = useGameAction(send);
  const rollingNow = useFreshRoll(view?.lastRoll?.n);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const target = view.target;
  const playing = view.phase === 'PLAYING';
  const isMyTurn = playing && view.turnPlayerId === me?.id && !room.paused;
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const nameOf = (id, fallback = 'A player') =>
    id === me?.id ? 'You' : room.players.find((p) => p.id === id)?.name ?? fallback;
  const seatOf = (id) => Math.max(0, view.playerOrder.indexOf(id));
  const myTotal = view.totals?.[me?.id] ?? 0;
  const turnTotal = view.turnTotal ?? 0;
  const rolls = view.rolls ?? [];
  const lastRoll = view.lastRoll;
  const lastTurn = view.lastTurn;
  const freshTurn = rolls.length === 0;

  // ── Status line ────────────────────────────────────────────────
  let status = '';
  let tone = 'neutral';
  if (room.paused) {
    status = 'Paused while a player reconnects';
    tone = 'paused';
  } else if (playing) {
    if (isMyTurn) {
      status =
        turnTotal > 0
          ? `Your turn: ${turnTotal} at stake. Roll again or hold to bank it`
          : 'Your turn: roll the die';
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      status = <BotThinking name={turnPlayer.name} />;
    } else {
      status = `${turnPlayer?.name ?? 'Next player'} is rolling…`;
    }
  } else if (view.abortedReason) {
    status = view.winnerId ? `${view.abortedReason} ${nameOf(view.winnerId)} ${view.winnerId === me?.id ? 'win' : 'wins'}.` : view.abortedReason;
  } else if (view.winnerId === me?.id) {
    status = `You reached ${view.totals[me.id]} and won the round`;
    tone = 'win';
  } else {
    status = `${nameOf(view.winnerId)} reached ${view.totals?.[view.winnerId] ?? target} and won the round`;
  }

  // ── What just happened (shown on the table) ───────────────────
  let caption = null;
  let captionTone = 'text-muted';
  if (rollingNow) {
    caption = 'Rolling…';
  } else if (!freshTurn && lastRoll) {
    caption = `${nameOf(lastRoll.playerId)} rolled a ${lastRoll.value}`;
  } else if (lastTurn) {
    const who = nameOf(lastTurn.playerId);
    if (lastTurn.outcome === 'bust') {
      caption =
        lastTurn.amount > 0 ? `${who} rolled a 1: bust, lost ${lastTurn.amount}` : `${who} rolled a 1: bust`;
      captionTone = 'text-danger';
    } else {
      caption = `${who} banked ${lastTurn.amount}`;
      captionTone = 'text-success';
    }
  } else if (playing) {
    caption = `First to ${target} wins`;
  }

  async function act(type) {
    if (!isMyTurn || submitting) return;
    if (type === 'hold' && turnTotal <= 0) return;
    await sendAction(type);
  }

  const canAct = isMyTurn && !submitting;
  const holdWins = myTotal + turnTotal >= target;

  // ── Log ───────────────────────────────────────────────────────
  function logText(e) {
    const who = e.playerId === me?.id ? 'You' : room.players.find((p) => p.id === e.playerId)?.name ?? e.name ?? 'A player';
    if (e.type === 'bust') return e.amount > 0 ? `${who} rolled a 1: bust, lost ${e.amount}` : `${who} rolled a 1 straight away`;
    if (e.type === 'hold') return `${who} banked ${e.amount}, now on ${e.total}`;
    if (e.type === 'win') return `${who} banked ${e.amount} and reached ${e.total}`;
    if (e.type === 'left') return `${who} left the table`;
    return '';
  }
  const LOG_TONE = { bust: 'bg-danger', hold: 'bg-success', win: 'bg-brass', left: 'bg-muted' };
  const log = [...(view.log ?? [])].reverse();

  // ── Screen-reader narration: the latest roll, or how the turn ended ──
  let announce = '';
  let announceKey = null;
  const latestLog = log[0];
  if (!freshTurn && lastRoll) {
    announce = `${nameOf(lastRoll.playerId)} rolled a ${lastRoll.value}; ${turnTotal} at stake.`;
    announceKey = `${view.roundNumber}-roll-${lastRoll.n}`;
  } else if (latestLog) {
    announce = `${logText(latestLog)}.`;
    announceKey = `${view.roundNumber}-log-${latestLog.seq}`;
  }

  // ── Rail ──────────────────────────────────────────────────────
  const rail = view.playerOrder.map((pid) => {
    const p = room.players.find((x) => x.id === pid) ?? { id: pid, name: 'Player' };
    const wins = view.scores?.[pid] ?? 0;
    const banked = view.totals?.[pid] ?? 0;
    const active = playing && view.turnPlayerId === pid;
    return (
      <PlayerChip
        key={pid}
        player={p}
        isMe={pid === me?.id}
        active={active}
        token={<SeatToken seat={seatOf(pid)} total={banked} />}
        stat={
          <span className="inline-flex items-center gap-1.5">
            <ProgressBar seat={seatOf(pid)} banked={banked} atStake={active ? turnTotal : 0} target={target} name={p.name} />
            <span>
              {wins} {wins === 1 ? 'win' : 'wins'}
            </span>
          </span>
        }
      />
    );
  });

  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const finalTotals = [...view.playerOrder].sort((a, b) => (view.totals[b] ?? 0) - (view.totals[a] ?? 0));
  const isWin = view.phase === 'RESULT' && view.winnerId === me?.id;
  const isLoss = view.phase === 'RESULT' && view.winnerId && view.winnerId !== me?.id;

  return (
    <GameFrame
      room={room}
      status={status}
      tone={tone}
      round={view.roundNumber}
      rail={rail}
      fill
      announce={announce}
      announceKey={announceKey}
      lastMove={null} // the caption above the die says it
      sound={announceKey?.includes('-roll-') ? null : latestLog?.type === 'bust' ? 'miss' : latestLog?.type === 'hold' ? 'score' : null}
      overlay={
        <ResultModal isOpen={view.phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Next Round">
          <ResultHeadline
            tone={view.abortedReason ? 'warn' : isWin ? 'win' : isLoss ? 'loss' : 'neutral'}
            icon={view.abortedReason ? '⚠️' : isWin ? '🏆' : isLoss ? '🐷' : '🎲'}
          >
            {status}
          </ResultHeadline>
          <section className="panel p-4" aria-label="Final totals">
            <h3 className="font-display font-bold text-base mb-2">Banked this round</h3>
            <ul className="flex flex-col gap-2">
              {finalTotals.map((pid) => (
                <li key={pid} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0 truncate font-bold">{nameOf(pid, 'Player')}</span>
                  <ProgressBar seat={seatOf(pid)} banked={view.totals[pid] ?? 0} atStake={0} target={target} name={nameOf(pid, 'Player')} />
                  <span className="w-14 text-right tabular-nums font-bold">
                    {view.totals[pid] ?? 0}
                    <span className="text-muted font-normal">/{target}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <Scoreboard players={enrichedPlayers} unitLabel="wins" title="Match score" />
        </ResultModal>
      }
    >
      <div
        className="w-full h-full max-w-2xl mx-auto min-h-0 grid gap-3 grid-rows-[minmax(0,auto)_auto_minmax(0,1fr)] short:grid-cols-2 short:grid-rows-[minmax(0,1fr)_auto]"
      >
        {/* Table: die, turn total and this turn's rolls */}
        <section
          className="panel shadow-tray min-h-0 p-[clamp(0.75rem,3cqmin,1.5rem)] flex flex-col items-center justify-center gap-[clamp(0.4rem,2cqmin,1rem)] bg-gradient-to-b from-surface to-surface-2 short:row-span-2"
          aria-label="Dice table"
        >
          <p className={`text-sm font-bold text-center leading-tight min-h-[1.25rem] ${captionTone}`} aria-live="polite">
            {caption}
          </p>
          <div className="flex items-center justify-center gap-[clamp(0.75rem,5cqmin,2.5rem)]">
            <Die
              key={lastRoll?.n ?? 'none'}
              value={lastRoll?.value ?? null}
              rolling={!!lastRoll}
              highlight={!!lastRoll && !lastRoll.bust && !freshTurn}
              dim={!!lastRoll && freshTurn && !lastRoll.bust}
              className="w-[clamp(4.5rem,24cqmin,9.5rem)] h-[clamp(4.5rem,24cqmin,9.5rem)] drop-shadow"
              label={lastRoll ? `Last roll: ${lastRoll.value}${lastRoll.bust ? ', bust' : ''}` : 'No roll yet'}
            />
            <div className="text-center">
              <p className="text-xs sm:text-sm font-bold text-muted uppercase tracking-wide">
                {isMyTurn ? 'Your turn' : playing ? `${turnPlayer?.name ?? 'Their'} turn` : 'Turn'}
              </p>
              <p
                className="font-display font-black tabular-nums leading-none text-[clamp(2.5rem,16cqmin,5.5rem)] text-ink"
                aria-label={`Turn total ${turnTotal}`}
              >
                {turnTotal}
              </p>
              <p className="text-xs text-muted mt-1">at stake</p>
            </div>
          </div>
          <div className="flex items-center justify-center gap-1 flex-wrap min-h-[1.75rem]" aria-label={`Rolls this turn: ${rolls.join(', ') || 'none'}`}>
            {rolls.slice(-10).map((v, i) => (
              <Die key={`${i}-${v}`} value={v} className="w-6 h-6 sm:w-7 sm:h-7" label={`Rolled ${v}`} />
            ))}
            {rolls.length > 10 && <span className="text-xs text-muted font-bold">+{rolls.length - 10}</span>}
          </div>
        </section>

        {/* Controls */}
        <div className="grid grid-cols-2 gap-3 short:col-start-2 short:row-start-2">
          <button
            type="button"
            className="btn-primary min-h-[3.5rem] text-lg"
            onClick={() => act('roll')}
            disabled={!canAct}
            aria-label="Roll the die"
          >
            <span aria-hidden="true">🎲</span> Roll
          </button>
          <button
            type="button"
            className={`btn-secondary min-h-[3.5rem] text-lg flex-col gap-0.5 ${holdWins && canAct && turnTotal > 0 ? 'border-brass ring-2 ring-brass/50' : ''}`}
            onClick={() => act('hold')}
            disabled={!canAct || turnTotal <= 0}
            aria-label={turnTotal > 0 ? `Hold and bank ${turnTotal} points` : 'Hold (roll first)'}
          >
            <span>Hold</span>
            {isMyTurn && turnTotal > 0 && (
              <span className="text-xs font-bold text-muted leading-none">
                {holdWins ? `bank ${turnTotal} and win` : `bank ${turnTotal} → ${myTotal + turnTotal}`}
              </span>
            )}
          </button>
        </div>

        {/* Recent turns */}
        <section className="panel min-h-0 p-3 flex flex-col short:col-start-2 short:row-start-1" aria-label="Recent turns">
          <h3 className="font-display font-bold text-sm mb-1.5 flex-shrink-0">
            Recent turns <span className="font-body font-normal text-muted">· first to {target}</span>
          </h3>
          {log.length === 0 ? (
            <p className="text-sm text-muted">No turns yet. Roll as often as you dare; a 1 wipes the turn.</p>
          ) : (
            <ol className="min-h-0 overflow-y-auto overscroll-contain flex flex-col gap-1 text-sm">
              {log.map((e, i) => (
                <li
                  key={e.seq}
                  className={`flex items-center gap-2 leading-snug animate-fade-in ${
                    i === 0 ? 'rounded-md border-l-4 border-last bg-last/15 px-2 py-0.5 font-bold' : ''
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${LOG_TONE[e.type] ?? 'bg-muted'}`} aria-hidden="true" />
                  <span className={e.type === 'win' ? 'font-bold' : ''}>{logText(e)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </GameFrame>
  );
}
