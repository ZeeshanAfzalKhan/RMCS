import React, { useEffect, useMemo, useState } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import useGameAction from '../shared/useGameAction.js';

const SIZE = 10;
const CELLS = SIZE * SIZE;
const ROWS = 'ABCDEFGHIJ';
const DEFAULT_FLEET = [
  { name: 'Flagship', length: 5 },
  { name: 'Frigate', length: 4 },
  { name: 'Corvette', length: 3 },
  { name: 'Submarine', length: 3 },
  { name: 'Patrol', length: 2 },
];

const coord = (i) => `${ROWS[Math.floor(i / SIZE)]}${(i % SIZE) + 1}`;

function shipCells(row, col, length, horizontal) {
  const endRow = horizontal ? row : row + length - 1;
  const endCol = horizontal ? col + length - 1 : col;
  if (row < 0 || col < 0 || endRow >= SIZE || endCol >= SIZE) return null;
  return Array.from({ length }, (_, k) => (horizontal ? row * SIZE + col + k : (row + k) * SIZE + col));
}

/** Random legal fleet: draft[i] = { row, col, horizontal } for fleet[i]. */
function randomDraft(fleet) {
  for (;;) {
    const used = new Set();
    const draft = [];
    for (const { length } of fleet) {
      let placed = null;
      for (let t = 0; t < 200 && !placed; t++) {
        const horizontal = Math.random() < 0.5;
        const row = Math.floor(Math.random() * (horizontal ? SIZE : SIZE - length + 1));
        const col = Math.floor(Math.random() * (horizontal ? SIZE - length + 1 : SIZE));
        const cells = shipCells(row, col, length, horizontal);
        if (cells.some((c) => used.has(c))) continue;
        cells.forEach((c) => used.add(c));
        placed = { row, col, horizontal };
      }
      if (!placed) break;
      draft.push(placed);
    }
    if (draft.length === fleet.length) return draft;
  }
}

// 8-point burst for hits.
const BURST = Array.from({ length: 16 }, (_, k) => {
  const r = k % 2 ? 4.2 : 9.5;
  const a = (Math.PI / 8) * k - Math.PI / 2;
  return `${(10 + r * Math.cos(a)).toFixed(2)},${(10 + r * Math.sin(a)).toFixed(2)}`;
}).join(' ');

// Layout: the stage is a size container. Tall stages stack the grids, wide
// stages put them side by side. Everything fits without scrolling.
const STYLES = `
.sb-wrap { width: 100cqw; height: 100cqh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.6rem; overflow: hidden; }
.sb-main { width: min(100cqw, calc(60cqh - 1.5rem)); }
.sb-side { display: flex; gap: 0.75rem; align-items: flex-start; justify-content: center; width: min(100cqw, calc(60cqh - 1.5rem)); }
.sb-mini { width: min(52cqw, calc(30cqh - 1.5rem)); flex-shrink: 0; }
.sb-setup-grid { width: min(100cqw, calc(100cqh - 9.5rem)); }
.sb-setup-controls { width: min(100cqw, calc(100cqh - 9.5rem)); min-width: min(100cqw, 20rem); }
@container (min-aspect-ratio: 5/4) {
  .sb-wrap { flex-direction: row; gap: clamp(0.75rem, 3cqw, 2rem); }
  .sb-main { width: min(60cqw, calc(100cqh - 1.75rem)); }
  .sb-side { flex-direction: column; width: min(36cqw, calc(62cqh - 1.75rem)); }
  .sb-mini { width: 100%; }
  .sb-setup-grid { width: min(62cqw, calc(100cqh - 1rem)); }
  .sb-setup-controls { width: min(34cqw, 20rem); min-width: 0; max-height: 100%; overflow-y: auto; }
}
@keyframes sb-pop { 0% { transform: scale(0.2); opacity: 0; } 70% { transform: scale(1.18); opacity: 1; } 100% { transform: scale(1); } }
.sb-pop { animation: sb-pop 0.36s cubic-bezier(0.22, 1, 0.36, 1) both; }
@media (prefers-reduced-motion: reduce) { .sb-pop { animation: none; } }
`;

function Burst({ small = false, pop = false }) {
  return (
    <svg viewBox="0 0 20 20" className={`${small ? 'w-[62%] h-[62%]' : 'w-[78%] h-[78%]'} ${pop ? 'sb-pop' : ''}`} aria-hidden="true">
      <polygon points={BURST} className="fill-lacquer" />
      <circle cx="10" cy="10" r="2.6" className="fill-brass" />
    </svg>
  );
}

function MissDot({ pop = false }) {
  return <span className={`block w-[24%] aspect-square rounded-full bg-ink/45 ${pop ? 'sb-pop' : ''}`} aria-hidden="true" />;
}

/** A shot marker; the latest shot of the game is boxed so it can't be missed. */
function Shot({ hit, last, small = false }) {
  const mark = hit ? <Burst small={small} pop={last} /> : <MissDot pop={last} />;
  if (!last) return mark;
  return (
    <span className="w-full h-full flex items-center justify-center bg-last/25 ring-2 ring-inset ring-last">{mark}</span>
  );
}

/** A ship outline drawn over the water, from its cell list. */
function ShipShape({ cells, className }) {
  const rows = cells.map((c) => Math.floor(c / SIZE));
  const cols = cells.map((c) => c % SIZE);
  const r0 = Math.min(...rows);
  const c0 = Math.min(...cols);
  const h = Math.max(...rows) - r0 + 1;
  const w = Math.max(...cols) - c0 + 1;
  return (
    <span
      className={`absolute rounded-[999px] pointer-events-none ${className}`}
      style={{
        left: `calc(${c0 * 10}% + 2px)`,
        top: `calc(${r0 * 10}% + 2px)`,
        width: `calc(${w * 10}% - 4px)`,
        height: `calc(${h * 10}% - 4px)`,
      }}
      aria-hidden="true"
    />
  );
}

/**
 * 10×10 water grid. Ship shapes sit under a transparent cell layer, so
 * markers (hits, misses) draw on top of them.
 */
function SeaGrid({ label, ships = [], renderCell, onCell, canTap, cellLabel, onHover, compact = false }) {
  return (
    <div
      className={`relative w-full aspect-square bg-peacock/10 border border-peacock/40 overflow-hidden ${
        compact ? 'rounded-[0.4rem]' : 'rounded-tile'
      }`}
      onMouseLeave={onHover ? () => onHover(null) : undefined}
    >
      {ships.map((s, k) => (
        <ShipShape key={k} cells={s.cells} className={s.className} />
      ))}
      <div className="absolute inset-0 grid grid-cols-10 grid-rows-10" role={onCell ? 'group' : 'img'} aria-label={label}>
        {Array.from({ length: CELLS }, (_, i) => {
          const edge = `${i % SIZE < SIZE - 1 ? 'border-r' : ''} ${i < CELLS - SIZE ? 'border-b' : ''}`;
          const inner = renderCell?.(i);
          if (!onCell) {
            return (
              <span key={i} className={`flex items-center justify-center border-peacock/15 ${edge}`}>
                {inner}
              </span>
            );
          }
          const enabled = canTap(i);
          return (
            <button
              key={i}
              type="button"
              // aria-disabled keeps keyboard focus on the cell after a shot.
              aria-disabled={!enabled}
              onClick={() => enabled && onCell(i)}
              onMouseEnter={onHover ? () => onHover(i) : undefined}
              onFocus={onHover ? () => onHover(i) : undefined}
              aria-label={cellLabel(i)}
              className={`flex items-center justify-center border-peacock/20 ${edge} transition-colors ${
                enabled ? 'cursor-crosshair hover:bg-brass/25 focus-visible:bg-brass/25' : 'cursor-default'
              }`}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GridCaption({ children, aside }) {
  return (
    <div className="flex items-baseline justify-between gap-2 mb-1 px-0.5">
      <h3 className="font-display font-bold text-xs sm:text-sm tracking-wide truncate">{children}</h3>
      {aside && <span className="text-[0.7rem] sm:text-xs text-muted tabular-nums flex-shrink-0">{aside}</span>}
    </div>
  );
}

/** Small read-only grid for the result sheet: a fleet and the shots against it. */
function FleetPreview({ fleet, shots }) {
  const hits = new Map((shots ?? []).map((s) => [s.index, s.hit]));
  return (
    <SeaGrid
      compact
      label="Fleet and shots"
      ships={(fleet ?? []).map((s) => ({
        cells: s.cells,
        className: s.sunk ? 'bg-lacquer/25 border border-lacquer' : 'bg-brass/30 border border-brass',
      }))}
      renderCell={(i) => (hits.has(i) ? hits.get(i) ? <Burst small /> : <MissDot /> : null)}
    />
  );
}

/**
 * The latest shot (or, during set-up, the latest fleet locked in) for the
 * screen-reader move log: one sentence plus a key that changes per event.
 * Only what this player's view already shows is named.
 */
function describeLastEvent(view, me, oppName) {
  if (view.phase === 'SETUP') {
    const oppReady = view.opponentId && view.ready?.[view.opponentId];
    return {
      text: oppReady ? `${oppName} has placed their fleet.` : '',
      key: oppReady ? `ready-${view.roundNumber}` : null,
    };
  }
  const last = view.lastShot;
  if (!last) return { text: '', key: null };
  const mine = last.by === me?.id;
  let result = last.hit ? 'hit' : 'miss';
  if (last.hit && last.sunkName) result = `hit, sunk ${mine ? 'their' : 'your'} ${last.sunkName}`;
  const end = view.phase === 'RESULT' && !view.abortedReason && view.winnerId === last.by ? `; ${mine ? 'their' : 'your'} whole fleet is sunk` : '';
  const shots = (view.myShots?.length ?? 0) + (view.incoming?.length ?? 0);
  return {
    text: `${mine ? 'You' : oppName} fired at ${coord(last.index)}: ${result}${end}.`,
    key: `shot-${view.roundNumber}-${shots}`,
  };
}

export default function SeaBattleBoard({ view, me, send, room }) {
  const fleetSpec = view?.fleetSpec ?? DEFAULT_FLEET;
  const [draft, setDraft] = useState(() => fleetSpec.map(() => null));
  const [selected, setSelected] = useState(0);
  const [horizontal, setHorizontal] = useState(true);
  const [hover, setHover] = useState(null);
  const { submitting, act } = useGameAction(send);

  // Fresh draft for each new round.
  useEffect(() => {
    if (view?.phase === 'SETUP' && !view?.myFleet) {
      setDraft(fleetSpec.map(() => null));
      setSelected(0);
      setHorizontal(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.roundNumber]);

  const draftCells = useMemo(
    () =>
      draft.map((d, k) => (d ? shipCells(d.row, d.col, fleetSpec[k].length, d.horizontal) : null)),
    [draft, fleetSpec]
  );

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const phase = view.phase;
  const inSetup = phase === 'SETUP';
  const ready = !!view.myFleet;
  const isMyTurn = phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const opponent = room.players.find((p) => p.id !== me?.id);
  const oppName = opponent?.name ?? 'Opponent';
  const last = view.lastShot;
  const { text: announce, key: announceKey } = describeLastEvent(view, me, oppName);

  // ── Placement helpers ─────────────────────────────────────────
  const occupiedBy = new Map();
  draftCells.forEach((cells, k) => cells?.forEach((c) => occupiedBy.set(c, k)));
  const placedCount = draft.filter(Boolean).length;
  const nextUnplaced = (d, from) => {
    for (let k = 0; k < fleetSpec.length; k++) {
      const idx = (from + k) % fleetSpec.length;
      if (!d[idx]) return idx;
    }
    return null;
  };

  /** Where the selected ship would go if its bow were at cell `i` (clamped into the grid). */
  function previewAt(i) {
    if (selected == null || i == null) return null;
    const { length } = fleetSpec[selected];
    let row = Math.floor(i / SIZE);
    let col = i % SIZE;
    if (horizontal) col = Math.min(col, SIZE - length);
    else row = Math.min(row, SIZE - length);
    const cells = shipCells(row, col, length, horizontal);
    const valid = cells.every((c) => !occupiedBy.has(c));
    return { row, col, cells, valid };
  }
  const preview = inSetup && !ready && hover != null && !occupiedBy.has(hover) ? previewAt(hover) : null;

  function handleSetupTap(i) {
    if (ready || submitting) return;
    if (occupiedBy.has(i)) {
      // Pick the ship back up, keeping its orientation.
      const k = occupiedBy.get(i);
      setHorizontal(draft[k].horizontal);
      setDraft((d) => d.map((x, j) => (j === k ? null : x)));
      setSelected(k);
      return;
    }
    const p = previewAt(i);
    if (!p || !p.valid) return;
    const next = draft.map((x, j) => (j === selected ? { row: p.row, col: p.col, horizontal } : x));
    setDraft(next);
    setSelected(nextUnplaced(next, selected + 1));
    setHover(null);
  }

  function selectShip(k) {
    if (ready) return;
    if (draft[k]) {
      setHorizontal(draft[k].horizontal);
      setDraft((d) => d.map((x, j) => (j === k ? null : x)));
    }
    setSelected(k);
  }

  async function submitFleet() {
    if (placedCount < fleetSpec.length || submitting) return;
    await act('place', {
      ships: draft.map((d, k) => ({ row: d.row, col: d.col, length: fleetSpec[k].length, horizontal: d.horizontal })),
    });
  }

  async function fire(index) {
    if (!isMyTurn || submitting) return;
    await act('fire', { index });
  }

  // ── Shot bookkeeping ──────────────────────────────────────────
  const myShots = new Map((view.myShots ?? []).map((s) => [s.index, s.hit]));
  const incoming = new Map((view.incoming ?? []).map((s) => [s.index, s.hit]));
  const sunkByCell = new Map();
  for (const s of view.enemySunk ?? []) for (const c of s.cells) sunkByCell.set(c, s.name);
  const myAfloat = (view.myFleet ?? []).filter((s) => !s.sunk).length;
  const sunkNames = new Set((view.enemySunk ?? []).map((s) => s.name));

  // ── Status line ───────────────────────────────────────────────
  let status = '';
  let tone = 'neutral';
  if (room.paused) {
    status = 'Paused while your opponent reconnects';
    tone = 'paused';
  } else if (inSetup) {
    if (!ready) {
      tone = 'turn';
      status =
        placedCount < fleetSpec.length
          ? `Place your ${fleetSpec[selected ?? 0]?.name ?? 'ships'}: tap the grid`
          : 'Fleet in position. Tap Ready when you are happy';
    } else {
      status = opponent?.isBot ? <BotThinking name={oppName} /> : `Ready. Waiting for ${oppName} to place their fleet…`;
    }
  } else if (phase === 'PLAYING') {
    let lead = '';
    if (last?.by === me?.id) lead = last.hit ? (last.sunkName ? `You sank their ${last.sunkName}!` : 'Hit!') : 'Miss.';
    else if (last) lead = last.hit ? (last.sunkName ? `They sank your ${last.sunkName}!` : `${oppName} hit you.`) : `${oppName} missed.`;
    if (isMyTurn) {
      tone = 'turn';
      status = `${lead ? `${lead} ` : ''}Your turn: fire at enemy waters`;
    } else if (opponent?.isBot) {
      status = (
        <>
          {lead ? `${lead} ` : ''}
          <BotThinking name={oppName} />
        </>
      );
    } else {
      status = `${lead ? `${lead} ` : ''}${oppName} is taking aim…`;
    }
  } else if (view.abortedReason) {
    status = view.abortedReason;
  } else if (view.winnerId === me?.id) {
    status = 'Victory! You sank their whole fleet';
    tone = 'win';
  } else {
    status = `${oppName} sank your whole fleet`;
  }

  // ── Player rail ───────────────────────────────────────────────
  const rail = room.players.map((p) => {
    const isMe = p.id === me?.id;
    const wins = view.scores?.[p.id] ?? 0;
    const afloat = isMe ? (view.myFleet ? myAfloat : fleetSpec.length) : view.enemyShipsRemaining ?? fleetSpec.length;
    const stat = inSetup
      ? view.ready?.[p.id]
        ? 'Ready'
        : 'Placing ships…'
      : `${afloat} ${afloat === 1 ? 'ship' : 'ships'} afloat, ${wins} ${wins === 1 ? 'win' : 'wins'}`;
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={isMe}
        active={phase === 'PLAYING' && view.turnPlayerId === p.id}
        token={
          <span
            className={`w-9 h-9 rounded-tile border flex items-center justify-center flex-shrink-0 font-display font-black text-base tabular-nums ${
              isMe ? 'bg-peacock/15 border-peacock/50 text-peacock' : 'bg-lacquer/10 border-lacquer/40 text-lacquer'
            }`}
            aria-label={`${afloat} ships afloat`}
          >
            {inSetup ? (view.ready?.[p.id] ? '✓' : '…') : afloat}
          </span>
        }
        stat={stat}
      />
    );
  });

  // ── Result sheet ──────────────────────────────────────────────
  const isWin = phase === 'RESULT' && view.winnerId === me?.id;
  const isLoss = phase === 'RESULT' && view.winnerId && view.winnerId !== me?.id;
  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const oppId = view.opponentId;

  const overlay = (
    <ResultModal isOpen={phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Rematch">
      <ResultHeadline
        tone={view.abortedReason ? 'warn' : isWin ? 'win' : isLoss ? 'loss' : 'neutral'}
        icon={view.abortedReason ? '⚠️' : isWin ? '🏆' : '⚓'}
      >
        {status}
      </ResultHeadline>
      {view.revealed && (view.revealed[me?.id] || view.revealed[oppId]) && (
        <section aria-label="Both fleets">
          <h3 className="font-display font-bold text-base mb-2">Both fleets</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="panel p-2">
              <p className="text-sm font-bold truncate mb-1.5">Your fleet</p>
              <FleetPreview fleet={view.revealed[me?.id]} shots={view.incoming} />
            </div>
            <div className="panel p-2">
              <p className="text-sm font-bold truncate mb-1.5">{oppName}'s fleet</p>
              <FleetPreview fleet={view.revealed[oppId]} shots={view.myShots} />
            </div>
          </div>
        </section>
      )}
      <Scoreboard players={enrichedPlayers} unitLabel="wins" title="Match score" />
    </ResultModal>
  );

  // ── Set-up screen ─────────────────────────────────────────────
  if (inSetup) {
    const shipsToDraw = ready
      ? view.myFleet.map((s) => ({ cells: s.cells, className: 'bg-brass/30 border-2 border-brass' }))
      : draftCells
          .map((cells, k) =>
            cells
              ? {
                  cells,
                  className: `border-2 ${k === selected ? 'bg-brass/45 border-lacquer' : 'bg-brass/30 border-brass'}`,
                }
              : null
          )
          .filter(Boolean);
    if (preview) {
      shipsToDraw.push({
        cells: preview.cells,
        className: preview.valid ? 'bg-peacock/30 border-2 border-dashed border-peacock' : 'bg-danger/25 border-2 border-dashed border-danger',
      });
    }

    return (
      <GameFrame
        room={room}
        status={status}
        tone={tone}
        round={view.roundNumber}
        rail={rail}
        overlay={overlay}
        fill
        announce={announce}
        announceKey={announceKey}
      sound={announceKey?.startsWith('shot') ? (view.lastShot?.hit ? 'boom' : 'splash') : null}
      >
        <style>{STYLES}</style>
        <div className="sb-wrap p-1">
          <div className="sb-setup-grid">
            <GridCaption aside={ready ? 'Locked in' : `${placedCount} of ${fleetSpec.length} placed`}>Your fleet</GridCaption>
            <SeaGrid
              label="Your fleet: placement grid"
              ships={shipsToDraw}
              onCell={handleSetupTap}
              canTap={(i) => !ready && !submitting && (occupiedBy.has(i) || selected != null)}
              cellLabel={(i) =>
                occupiedBy.has(i)
                  ? `${coord(i)}: ${fleetSpec[occupiedBy.get(i)].name}. Tap to pick it up`
                  : selected != null
                  ? `${coord(i)}: place ${fleetSpec[selected].name} here`
                  : `${coord(i)}: water`
              }
              onHover={ready ? undefined : setHover}
            />
          </div>

          {!ready ? (
            <div className="sb-setup-controls flex flex-col gap-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ships to place">
                {fleetSpec.map((ship, k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => selectShip(k)}
                    aria-pressed={selected === k}
                    aria-label={`${ship.name}, length ${ship.length}${draft[k] ? ', placed. Tap to pick it up' : ''}`}
                    className={`flex items-center gap-1.5 rounded-tile border px-2.5 min-h-[44px] text-xs font-bold transition ${
                      selected === k
                        ? 'border-lacquer bg-lacquer/10 text-ink ring-2 ring-lacquer/30'
                        : draft[k]
                        ? 'border-line bg-surface-2 text-muted'
                        : 'border-line bg-surface text-ink hover:border-brass'
                    }`}
                  >
                    <span className="flex gap-[2px]" aria-hidden="true">
                      {Array.from({ length: ship.length }, (_, j) => (
                        <span key={j} className={`w-1.5 h-2.5 rounded-[2px] ${draft[k] ? 'bg-brass/50' : 'bg-brass'}`} />
                      ))}
                    </span>
                    {ship.name}
                    {draft[k] && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 short:grid-cols-2 gap-1.5">
                <button
                  type="button"
                  className="btn-secondary min-h-[40px] px-2 text-sm"
                  onClick={() => setHorizontal((h) => !h)}
                  aria-label={`Rotate: ships go ${horizontal ? 'across' : 'down'}`}
                >
                  <span aria-hidden="true" className={`inline-block transition-transform ${horizontal ? '' : 'rotate-90'}`}>
                    ⟷
                  </span>
                  Rotate
                </button>
                <button
                  type="button"
                  className="btn-secondary min-h-[40px] px-2 text-sm"
                  onClick={() => {
                    setDraft(randomDraft(fleetSpec));
                    setSelected(null);
                  }}
                >
                  Random
                </button>
                <button
                  type="button"
                  className="btn-secondary min-h-[40px] px-2 text-sm"
                  disabled={placedCount === 0}
                  onClick={() => {
                    setDraft(fleetSpec.map(() => null));
                    setSelected(0);
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="btn-primary min-h-[40px] px-2 text-sm"
                  disabled={placedCount < fleetSpec.length || submitting}
                  onClick={submitFleet}
                >
                  Ready
                </button>
              </div>
            </div>
          ) : (
            <p className="sb-setup-controls text-sm text-muted text-center animate-pulse-soft" aria-live="polite">
              Your fleet is hidden and ready. Waiting for {oppName}…
            </p>
          )}
        </div>
      </GameFrame>
    );
  }

  // ── Battle screen ─────────────────────────────────────────────
  const enemyShips = (view.enemySunk ?? []).map((s) => ({ cells: s.cells, className: 'bg-lacquer/15 border-2 border-lacquer' }));
  const myShipsDrawn = (view.myFleet ?? []).map((s) => ({
    cells: s.cells,
    className: s.sunk ? 'bg-lacquer/20 border border-lacquer' : 'bg-brass/30 border border-brass',
  }));
  const lastMine = last?.by === me?.id ? last.index : null;
  const lastTheirs = last && last.by !== me?.id ? last.index : null;

  return (
    <GameFrame
      room={room}
      status={status}
      tone={tone}
      round={view.roundNumber}
      rail={rail}
      overlay={overlay}
      fill
      announce={announce}
      announceKey={announceKey}
      sound={announceKey?.startsWith('shot') ? (view.lastShot?.hit ? 'boom' : 'splash') : null}
    >
      <style>{STYLES}</style>
      <div className="sb-wrap p-1">
        <div className="sb-main">
          <GridCaption aside={`${view.enemyShipsRemaining} of ${fleetSpec.length} ships left`}>Enemy waters</GridCaption>
          <SeaGrid
            label={`Enemy waters${isMyTurn ? ': choose a cell to fire at' : ''}`}
            ships={enemyShips}
            onCell={fire}
            canTap={(i) => isMyTurn && !submitting && !myShots.has(i)}
            cellLabel={(i) => {
              if (!myShots.has(i)) return `${coord(i)}: not fired at`;
              if (!myShots.get(i)) return `${coord(i)}: miss`;
              return sunkByCell.has(i) ? `${coord(i)}: hit, ${sunkByCell.get(i)} sunk` : `${coord(i)}: hit`;
            }}
            renderCell={(i) =>
              myShots.has(i) ? <Shot hit={myShots.get(i)} last={i === lastMine} /> : null
            }
          />
        </div>

        <div className="sb-side">
          <div className="sb-mini">
            <GridCaption aside={`${myAfloat} afloat`}>Your fleet</GridCaption>
            <SeaGrid
              compact
              label={`Your fleet: ${myAfloat} of ${fleetSpec.length} ships afloat, ${view.incoming?.length ?? 0} shots taken`}
              ships={myShipsDrawn}
              renderCell={(i) =>
                incoming.has(i) ? <Shot small hit={incoming.get(i)} last={i === lastTheirs} /> : null
              }
            />
          </div>
          <ul className="flex-1 min-w-0 flex flex-col gap-1 text-xs" aria-label="Enemy fleet">
            <li className="font-display font-bold text-xs sm:text-sm mb-0.5 truncate">{oppName}'s fleet</li>
            {fleetSpec.map((ship, k) => {
              const sunk = sunkNames.has(ship.name);
              return (
                <li key={k} className={`flex items-center gap-1.5 ${sunk ? 'text-muted line-through' : 'text-ink'}`}>
                  <span className="flex gap-[2px] flex-shrink-0" aria-hidden="true">
                    {Array.from({ length: ship.length }, (_, j) => (
                      <span key={j} className={`w-1.5 h-2.5 rounded-[2px] ${sunk ? 'bg-lacquer/60' : 'bg-peacock/60'}`} />
                    ))}
                  </span>
                  <span className="truncate">{ship.name}</span>
                  <span className="sr-only">{sunk ? ', sunk' : ', afloat'}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </GameFrame>
  );
}
