import React from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import useGameAction from '../shared/useGameAction.js';

/*
 * Board layout. The carved board is a CSS grid that sits in its own size
 * container (.mc-area), so it can turn on its side when the space is tall:
 *
 *   wide   [their store][their pits 6←1][your store]     your pits along the bottom
 *          [           ][your pits 1→6 ][          ]
 *   tall   their store on top, your pits down the left, your store at the bottom
 *          (the wide board turned a quarter clockwise, so sowing still runs
 *          anticlockwise).
 *
 * Each cell carries both placements as CSS variables; the container query
 * picks one.
 */
const BOARD_CSS = `
.mc-area { container-type: size; container-name: mcarea; }
.mc-board {
  display: grid;
  grid-template-columns: 1.35fr repeat(6, 1fr) 1.35fr;
  grid-template-rows: repeat(2, 1fr);
  aspect-ratio: 9.6 / 2.75;
  width: min(100cqw, calc(100cqh * 9.6 / 2.75));
  gap: clamp(0.25rem, 1.2cqmin, 0.75rem);
  padding: clamp(0.4rem, 2cqmin, 1.1rem);
}
.mc-cell { grid-column: var(--hc); grid-row: var(--hr); min-width: 0; min-height: 0; }
@container mcarea (max-aspect-ratio: 1/1) {
  .mc-board {
    grid-template-columns: repeat(2, 1fr);
    grid-template-rows: 1.35fr repeat(6, 1fr) 1.35fr;
    aspect-ratio: 3 / 9.6;
    width: min(100cqw, calc(100cqh * 3 / 9.6));
  }
  .mc-cell { grid-column: var(--vc); grid-row: var(--vr); }
}
.mc-count { font-size: clamp(0.7rem, 3.4cqmin, 1.15rem); }
.mc-store-count { font-size: clamp(1rem, 6cqmin, 2rem); }
.mc-label { font-size: clamp(0.6rem, 2.4cqmin, 0.8rem); }
/* "Your side" tag: sits on the board's rim beside your row (bottom edge when
   wide, left edge when tall). Absolutely placed, so it never affects sizing;
   hidden when the area is so long or so narrow that there is no slack around
   the board for it to overhang into. */
.mc-side { position: absolute; left: 50%; bottom: 0; transform: translate(-50%, 50%); white-space: nowrap; }
@container mcarea (min-aspect-ratio: 3/1) { .mc-side { display: none; } }
@container mcarea (max-aspect-ratio: 1/1) {
  .mc-side { left: 0; top: 50%; bottom: auto; transform: translate(-50%, -50%) rotate(-90deg); }
}
@container mcarea (max-aspect-ratio: 2/5) { .mc-side { display: none; } }
@keyframes mc-sow {
  0% { opacity: 0; transform: scale(0.9); }
  18% { opacity: 1; transform: scale(1); }
  70% { opacity: 1; }
  100% { opacity: 0; }
}
.mc-sow { animation: mc-sow 1.6s ease-out both; }
@keyframes mc-take {
  0%, 100% { opacity: 0; }
  20%, 65% { opacity: 1; }
}
.mc-take { animation: mc-take 1.8s ease-out both; }
@media (prefers-reduced-motion: reduce) {
  .mc-sow, .mc-take { animation: none; opacity: 0; }
}
`;

const PEBBLE_CLASSES = ['fill-brass', 'fill-peacock', 'fill-lacquer', 'fill-p3', 'fill-p4'];
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Golden-angle heap of up to `max` pebbles inside a 100×100 box. */
function Pebbles({ count, max = 18, radius = 7, spread = 36 }) {
  const shown = Math.min(count, max);
  const slots = Math.max(shown, 6);
  const dots = [];
  for (let i = 0; i < shown; i++) {
    const r = spread * Math.sqrt((i + 0.5) / slots);
    const a = i * GOLDEN;
    dots.push(
      <circle
        key={i}
        cx={50 + r * Math.cos(a)}
        cy={50 + r * Math.sin(a)}
        r={radius}
        className={`${PEBBLE_CLASSES[(i * 3) % PEBBLE_CLASSES.length]} stroke-ink/25`}
        strokeWidth="1.2"
      />
    );
  }
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-[10%] w-[80%] h-[80%] pointer-events-none" aria-hidden="true">
      {dots}
    </svg>
  );
}

/** Brief highlight laid over a cell; keyed per move so it replays. */
function Flash({ kind, delay = 0 }) {
  const cls =
    kind === 'take'
      ? 'mc-take bg-lacquer/30 ring-2 ring-lacquer'
      : 'mc-sow bg-brass/30 ring-2 ring-brass';
  return (
    <span
      className={`absolute inset-0 rounded-[inherit] pointer-events-none ${cls}`}
      style={{ animationDelay: `${delay}ms` }}
      aria-hidden="true"
    />
  );
}

const pitIdx = (side, rel) => side * 7 + rel;
const storeIdx = (side) => (side === 0 ? 6 : 13);

/** Grid placement (wide and tall) for every absolute board index, seen from `near`. */
function placements(near) {
  const far = 1 - near;
  const pos = {};
  for (let r = 0; r < 6; r++) {
    pos[pitIdx(near, r)] = { hc: `${r + 2}`, hr: '2', vc: '1', vr: `${r + 2}` };
    pos[pitIdx(far, r)] = { hc: `${7 - r}`, hr: '1', vc: '2', vr: `${7 - r}` };
  }
  pos[storeIdx(near)] = { hc: '8', hr: '1 / span 2', vc: '1 / span 2', vr: '8' };
  pos[storeIdx(far)] = { hc: '1', hr: '1 / span 2', vc: '1 / span 2', vr: '1' };
  return pos;
}

function StoreToken({ count, mine }) {
  return (
    <span
      className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-display font-black text-sm border tabular-nums ${
        mine ? 'bg-lacquer/10 text-lacquer border-lacquer/40' : 'bg-peacock/10 text-peacock border-peacock/40'
      }`}
      aria-label={`${count} seeds in store`}
    >
      {count}
    </span>
  );
}

/** One sentence about the latest sowing, for the screen-reader move log. */
function describeLastMove(view, me, nameOf) {
  const last = view.lastMove;
  if (!last) return '';
  const mine = last.playerId === me?.id;
  const parts = [`${mine ? 'You' : nameOf(last.playerId)} sowed ${last.seeds} ${last.seeds === 1 ? 'seed' : 'seeds'} from ${mine ? 'your' : 'their'} pit ${last.pit + 1}`];
  if (last.capture) parts.push(`captured ${last.capture.seeds} ${last.capture.seeds === 1 ? 'seed' : 'seeds'}`);
  if (last.extraTurn && view.phase === 'PLAYING') parts.push(`${mine ? 'get' : 'gets'} an extra turn`);
  if (last.sweep && (last.sweep[0] > 0 || last.sweep[1] > 0)) parts.push('the board was swept');
  const text = parts.length > 2 ? `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}` : parts.join(' and ');
  return `${text}.`;
}

export default function MancalaBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const seated = view.mySide === 0 || view.mySide === 1;
  const near = seated ? view.mySide : 0;
  const far = 1 - near;
  const pits = view.pits;
  const isMyTurn = seated && view.phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const nameOf = (id) => room.players.find((p) => p.id === id)?.name ?? 'Opponent';
  const nearId = view.playerOrder.find((pid) => view.sides[pid] === near);
  const farId = view.playerOrder.find((pid) => view.sides[pid] === far);
  const nearName = seated ? 'You' : nameOf(nearId);
  const farName = nameOf(farId);
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const last = view.lastMove;
  const announce = describeLastMove(view, me, nameOf);
  const announceKey = last ? `${view.roundNumber}-${view.moveCount}` : null;
  const myStore = pits[storeIdx(near)];
  const theirStore = pits[storeIdx(far)];

  // ── Status line ────────────────────────────────────────────────
  let status = '';
  let tone = 'neutral';
  if (room.paused) {
    status = 'Paused while your opponent reconnects';
    tone = 'paused';
  } else if (view.phase === 'PLAYING') {
    if (isMyTurn) {
      status =
        last?.extraTurn && last.playerId === me?.id
          ? 'Extra turn! Your last seed reached your store, so sow again'
          : 'Your turn: pick a pit on your side to sow';
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      status = <BotThinking name={turnPlayer.name} />;
    } else {
      status = `${turnPlayer?.name ?? 'Opponent'} is choosing a pit…`;
    }
  } else if (view.abortedReason) {
    status = view.abortedReason;
  } else if (view.isDraw) {
    status = `Draw: ${myStore} seeds each`;
  } else if (seated && view.winnerId === me?.id) {
    status = `You won, ${myStore} to ${theirStore}`;
    tone = 'win';
  } else {
    const winStore = pits[storeIdx(view.sides[view.winnerId])];
    const loseStore = pits[storeIdx(1 - view.sides[view.winnerId])];
    status = `${nameOf(view.winnerId)} won, ${winStore} to ${loseStore}`;
  }

  // ── Last move caption ─────────────────────────────────────────
  let caption = null;
  if (last) {
    const who = last.playerId === me?.id ? 'You' : nameOf(last.playerId);
    caption = (
      <>
        <span>
          {who} sowed {last.seeds} {last.seeds === 1 ? 'seed' : 'seeds'}
        </span>
        {last.capture && (
          <span className="chip bg-lacquer/15 text-lacquer border border-lacquer/30">
            captured {last.capture.seeds}
          </span>
        )}
        {last.extraTurn && <span className="chip bg-brass/20 text-ink border border-brass/50">extra turn</span>}
        {last.sweep && (last.sweep[0] > 0 || last.sweep[1] > 0) && (
          <span className="chip bg-surface-2 text-muted border border-line">board swept</span>
        )}
      </>
    );
  } else if (view.phase === 'PLAYING' && !view.moveCount) {
    caption = (
      <span>
        {view.seeds} seeds per pit · {nameOf(view.playerOrder.find((pid) => view.sides[pid] === 0))} moves first
      </span>
    );
  }

  async function handleSow(rel) {
    if (!isMyTurn || submitting || pits[pitIdx(near, rel)] === 0) return;
    await act('sow', { pit: rel });
  }

  // ── Board cells ───────────────────────────────────────────────
  const pos = placements(near);
  const pathOrder = new Map((last?.path ?? []).map((idx, i) => [idx, i]));
  const landing = last?.path?.[last.path.length - 1];
  const taken = new Set(last?.capture ? [last.capture.pit, last.capture.opposite] : []);
  const moveKey = view.moveCount;

  const cellStyle = (idx) => ({ '--hc': pos[idx].hc, '--hr': pos[idx].hr, '--vc': pos[idx].vc, '--vr': pos[idx].vr });

  const overlays = (idx) => (
    <>
      {pathOrder.has(idx) && <Flash key={`s${moveKey}`} delay={pathOrder.get(idx) * 90} />}
      {taken.has(idx) && <Flash key={`t${moveKey}`} kind="take" delay={(last.path.length + 1) * 90} />}
    </>
  );

  const cupBase =
    'relative w-full h-full rounded-full border transition shadow-[inset_0_4px_10px_rgb(var(--shadow)/0.45)]';

  function pitCell(side, rel) {
    const idx = pitIdx(side, rel);
    const count = pits[idx];
    const mine = side === near;
    const canPlay = mine && isMyTurn && !submitting && count > 0;
    const isSource = last?.from === idx;
    const isLanding = landing === idx;
    const isCaptured = !isLanding && taken.has(idx);
    const owner = mine ? (seated ? 'Your' : `${nearName}'s`) : `${farName}'s`;
    const label = `${owner} pit ${rel + 1}: ${count} ${count === 1 ? 'seed' : 'seeds'}`;
    const ring = isLanding || isCaptured
      ? 'border-last border-[3px]'
      : isSource
      ? 'border-last border-dashed border-[3px]'
      : pathOrder.has(idx)
      ? 'border-last/60 border-2'
      : 'border-line';
    const content = (
      <>
        <Pebbles count={count} />
        <span className="mc-count absolute bottom-[8%] left-1/2 -translate-x-1/2 min-w-[1.6em] px-1 rounded-full bg-surface/90 text-ink font-bold tabular-nums leading-tight text-center">
          {count}
        </span>
        {overlays(idx)}
      </>
    );

    return (
      <div key={idx} className="mc-cell" style={cellStyle(idx)}>
        {mine && seated ? (
          <button
            type="button"
            // aria-disabled keeps keyboard focus on the pit after sowing.
            onClick={() => canPlay && handleSow(rel)}
            aria-disabled={!canPlay}
            aria-label={label}
            className={`${cupBase} ${ring} ${
              canPlay
                ? 'bg-bg-deep cursor-pointer ring-2 ring-brass/50 hover:ring-brass hover:bg-surface-2 active:scale-[0.97]'
                : 'bg-bg-deep/80 cursor-default'
            } disabled:opacity-100`}
          >
            {content}
          </button>
        ) : (
          <div role="img" aria-label={label} className={`${cupBase} ${ring} bg-bg-deep/80`}>
            {content}
          </div>
        )}
      </div>
    );
  }

  function storeCell(side) {
    const idx = storeIdx(side);
    const count = pits[idx];
    const mine = side === near;
    // The last move put seeds in this store, by sowing or by a capture.
    const gained = pathOrder.has(idx) || (!!last?.capture && last.side === side);
    const name = mine ? (seated ? 'Your store' : `${nearName}'s store`) : `${farName}'s store`;
    return (
      <div key={idx} className="mc-cell" style={cellStyle(idx)}>
        <div
          role="img"
          aria-label={`${name}: ${count} ${count === 1 ? 'seed' : 'seeds'}`}
          className={`${cupBase} rounded-[999px] flex flex-col items-center justify-between py-[8%] px-1 ${
            mine ? 'bg-lacquer/10' : 'bg-peacock/10'
          } ${gained ? 'border-[3px] border-last' : mine ? 'border-lacquer/40' : 'border-peacock/40'}`}
        >
          <Pebbles count={count} max={36} radius={5} spread={40} />
          <span className="mc-label relative font-bold text-muted truncate max-w-full px-1 bg-surface/80 rounded-full">
            {mine && seated ? 'You' : (mine ? nearName : farName)}
          </span>
          <span
            className={`mc-store-count relative font-display font-black tabular-nums leading-none px-1.5 rounded-tile bg-surface/85 ${
              mine ? 'text-lacquer' : 'text-peacock'
            }`}
          >
            {count}
          </span>
          {overlays(idx)}
        </div>
      </div>
    );
  }

  // ── Rail & result ─────────────────────────────────────────────
  const rail = view.playerOrder.map((pid) => {
    const p = room.players.find((x) => x.id === pid) ?? { id: pid, name: 'Player' };
    const wins = view.scores?.[pid] ?? 0;
    const side = view.sides[pid];
    return (
      <PlayerChip
        key={pid}
        player={p}
        isMe={pid === me?.id}
        active={view.phase === 'PLAYING' && view.turnPlayerId === pid}
        token={<StoreToken count={pits[storeIdx(side)]} mine={side === near} />}
        stat={`${wins} ${wins === 1 ? 'win' : 'wins'}${side === 0 ? ' · moved first' : ''}`}
      />
    );
  });

  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const isWin = view.phase === 'RESULT' && seated && view.winnerId === me?.id;
  const isLoss = view.phase === 'RESULT' && seated && view.winnerId && view.winnerId !== me?.id;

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
      lastMove={null} // the caption above the board says it
      sound={view.lastMove?.capture ? 'capture' : 'seeds'}
      overlay={
        <ResultModal isOpen={view.phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Rematch">
          <ResultHeadline
            tone={view.abortedReason ? 'warn' : isWin ? 'win' : isLoss ? 'loss' : 'neutral'}
            icon={view.abortedReason ? '⚠️' : isWin ? '🏆' : isLoss ? '🪶' : '🤝'}
          >
            {status}
          </ResultHeadline>
          {!view.abortedReason && (
            <div className="grid grid-cols-2 gap-2 text-center" aria-label="Final stores">
              {[
                [nearName === 'You' ? 'Your store' : `${nearName}`, myStore, 'text-lacquer'],
                [farName, theirStore, 'text-peacock'],
              ].map(([label, n, cls]) => (
                <div key={label} className="panel p-3">
                  <p className="text-xs font-bold text-muted truncate">{label}</p>
                  <p className={`font-display font-black text-3xl tabular-nums ${cls}`}>{n}</p>
                </div>
              ))}
            </div>
          )}
          <Scoreboard players={enrichedPlayers} unitLabel="wins" title="Match score" />
        </ResultModal>
      }
    >
      <style>{BOARD_CSS}</style>
      <div className="w-full h-full flex flex-col gap-2 min-h-0">
        <p
          className="flex-shrink-0 min-h-[1.75rem] flex items-center justify-center gap-1.5 flex-wrap text-sm text-muted font-bold text-center"
          aria-live="polite"
        >
          {caption}
        </p>
        <div className="mc-area flex-1 min-h-0 grid place-items-center">
          <div
            className="mc-board relative rounded-[2.5rem] border-2 border-brass/60 bg-surface-2 shadow-tray bg-gradient-to-br from-brass/25 via-surface-2 to-brass/15"
            role="group"
            aria-label={`Mancala board. ${seated ? 'Your' : `${nearName}'s`} pits are along the near side, ${farName}'s along the far side.`}
          >
            {storeCell(far)}
            {Array.from({ length: 6 }, (_, r) => pitCell(far, r))}
            {Array.from({ length: 6 }, (_, r) => pitCell(near, r))}
            {storeCell(near)}
            {seated && (
              <span
                className="mc-side pointer-events-none px-2 py-0.5 rounded-full bg-surface-2 border border-brass/60 text-xs leading-none font-bold uppercase tracking-wide text-muted"
                aria-hidden="true"
              >
                Your side
              </span>
            )}
          </div>
        </div>
      </div>
    </GameFrame>
  );
}
