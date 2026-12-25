import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import Die, { DIE_ROLL_MS } from '../../components/Die.jsx';
import useGameAction from '../shared/useGameAction.js';
import useFreshRoll from '../shared/useFreshRoll.js';
import { playSfx } from '../../audio/sfx.js';

const N = 10;
const CELL = 100; // SVG user units per square
const SIZE = N * CELL;

// Pawn colours are theme tokens, so they follow the evening theme.
const PAWNS = [
  { fill: 'fill-p1', bg: 'bg-p1' },
  { fill: 'fill-p2', bg: 'bg-p2' },
  { fill: 'fill-p3', bg: 'bg-p3' },
  { fill: 'fill-p4', bg: 'bg-p4' },
  { fill: 'fill-lacquer', bg: 'bg-lacquer' },
  { fill: 'fill-peacock', bg: 'bg-peacock' },
];

const SNAKE_TONES = [
  { body: 'stroke-lacquer', head: 'fill-lacquer' },
  { body: 'stroke-peacock', head: 'fill-peacock' },
];

/** Square 1–100 → centre point; 1 is bottom-left, rows snake back and forth. */
function center(square) {
  const i = Math.max(1, square) - 1;
  const row = Math.floor(i / N);
  const offset = i % N;
  const col = row % 2 === 0 ? offset : N - 1 - offset;
  return { x: col * CELL + CELL / 2, y: (N - 1 - row) * CELL + CELL / 2 };
}

/** Small offsets so pawns sharing a square stay visible. */
function spread(count) {
  if (count <= 1) return { r: 27, offsets: [[0, 0]] };
  if (count === 2) return { r: 22, offsets: [[-20, 0], [20, 0]] };
  if (count <= 4) return { r: 19, offsets: [[-20, -20], [20, -20], [-20, 20], [20, 20]] };
  return { r: 15, offsets: [[-26, -18], [0, -18], [26, -18], [-26, 18], [0, 18], [26, 18]] };
}

const initialOf = (name) => (name || '?').replace(/^Bot\s+/, '').trim().charAt(0).toUpperCase() || '?';

function Ladder({ from, to }) {
  const a = center(from);
  const b = center(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const px = (-dy / len) * 15;
  const py = (dx / len) * 15;
  const rungs = Math.max(2, Math.floor(len / 46));
  return (
    <g aria-hidden="true">
      {[1, -1].map((s) => (
        <line
          key={s}
          x1={a.x + px * s}
          y1={a.y + py * s}
          x2={b.x + px * s}
          y2={b.y + py * s}
          className="stroke-brass"
          strokeWidth="7"
          strokeLinecap="round"
        />
      ))}
      {Array.from({ length: rungs }, (_, k) => {
        const t = (k + 0.5) / rungs;
        const cx = a.x + dx * t;
        const cy = a.y + dy * t;
        return (
          <line
            key={k}
            x1={cx + px}
            y1={cy + py}
            x2={cx - px}
            y2={cy - py}
            className="stroke-brass"
            strokeWidth="5"
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

function Snake({ head, tail, tone }) {
  const a = center(head);
  const b = center(tail);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const amp = Math.min(80, len * 0.28);
  const px = (-dy / len) * amp;
  const py = (dx / len) * amp;
  const d = `M ${a.x} ${a.y} C ${a.x + dx * 0.33 + px} ${a.y + dy * 0.33 + py}, ${a.x + dx * 0.66 - px} ${
    a.y + dy * 0.66 - py
  }, ${b.x} ${b.y}`;
  // Head faces away from the body.
  const angle = (Math.atan2(-(dy * 0.33 + py), -(dx * 0.33 + px)) * 180) / Math.PI;
  return (
    <g aria-hidden="true">
      <path d={d} className={tone.body} strokeWidth="20" strokeLinecap="round" fill="none" opacity="0.92" />
      <path d={d} className="stroke-brass" strokeWidth="5" strokeLinecap="round" strokeDasharray="2 18" fill="none" opacity="0.8" />
      <g transform={`translate(${a.x} ${a.y}) rotate(${angle})`}>
        <path d="M 20 0 L 34 -5 M 20 0 L 34 5" className="stroke-danger" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="2" cy="0" rx="22" ry="17" className={tone.head} />
        <circle cx="9" cy="-7" r="4" className="fill-surface" />
        <circle cx="9" cy="7" r="4" className="fill-surface" />
        <circle cx="10" cy="-7" r="1.8" className="fill-ink" />
        <circle cx="10" cy="7" r="1.8" className="fill-ink" />
      </g>
    </g>
  );
}

/** One sentence about the latest roll, for the screen-reader move log. */
function describeRoll(e, nameOf, me) {
  if (!e) return '';
  const who = nameOf(e.playerId);
  const mine = e.playerId === me?.id;
  const sq = (n) => (n === 0 ? 'the start' : `square ${n}`);
  if (e.forfeited) return `${who} rolled a third 6: turn forfeited, back to ${sq(e.to)}.`;
  const landing = e.from + e.value;
  let text;
  if (e.bounced) text = `${who} rolled a ${e.value}: ${mine ? 'need' : 'needs'} an exact roll, ${mine ? 'stay' : 'stays'} on ${sq(e.from)}`;
  else if (e.via === 'ladder') text = `${who} rolled a ${e.value} and moved to square ${landing}, ladder up to ${e.to}`;
  else if (e.via === 'snake') text = `${who} rolled a ${e.value} and moved to square ${landing}, snake down to ${e.to}`;
  else text = `${who} rolled a ${e.value} and moved to ${sq(e.to)}`;
  if (e.to === 100) text += ' and won';
  else if (e.rollAgain) text += `; ${mine ? 'roll' : 'rolls'} again`;
  return `${text}.`;
}

export default function SnakesLaddersBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);
  const rollingNow = useFreshRoll(view?.rollCount);
  const [override, setOverride] = useState(null); // { pid, pos } while a pawn waits for the die or pauses at a snake/ladder
  const lastSeen = useRef(view?.rollCount ?? 0);

  // Animate a roll: the pawn waits on its square while the die tumbles, moves
  // to the square it landed on, then slides along any snake or ladder.
  // Layout effect, so the new position never flashes before the hold applies.
  useLayoutEffect(() => {
    if (!view) return undefined;
    if (view.rollCount === lastSeen.current) return undefined;
    lastSeen.current = view.rollCount;
    const lr = view.lastRoll;
    if (!lr) {
      setOverride(null);
      return undefined;
    }
    const pid = lr.playerId;
    const landing = lr.via ? Math.min(100, lr.from + lr.value) : null;
    setOverride({ pid, pos: lr.from });
    const timers = [];
    if (landing !== null) {
      timers.push(
        setTimeout(() => {
          setOverride({ pid, pos: landing });
          playSfx('hop');
        }, DIE_ROLL_MS)
      );
      timers.push(
        setTimeout(() => {
          setOverride(null);
          playSfx(lr.via === 'ladder' ? 'ladder' : 'snake');
        }, DIE_ROLL_MS + 650)
      );
    } else {
      timers.push(
        setTimeout(() => {
          setOverride(null);
          playSfx(lr.forfeited ? 'miss' : lr.bounced ? 'error' : 'hop');
        }, DIE_ROLL_MS)
      );
    }
    return () => {
      timers.forEach(clearTimeout);
      setOverride(null);
    };
  }, [view?.rollCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const order = view?.playerOrder ?? [];
  const colorOf = useMemo(() => {
    const m = {};
    order.forEach((pid, i) => (m[pid] = PAWNS[i % PAWNS.length]));
    return m;
  }, [order.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const playing = view.phase === 'PLAYING';
  const isMyTurn = playing && view.turnPlayerId === me?.id && !room.paused;
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const nameOf = (id) => (id === me?.id ? 'You' : room.players.find((p) => p.id === id)?.name ?? 'A player');
  const ladders = view.board?.ladders ?? {};
  const snakes = view.board?.snakes ?? {};

  function describe(e) {
    if (!e) return '';
    const who = nameOf(e.playerId);
    const sq = (n) => (n === 0 ? 'start' : n);
    if (e.forfeited) return `${who} rolled a third 6: turn forfeited, back to ${sq(e.to)}.`;
    if (e.to === 100) return `${who} rolled ${e.value} and reached 100!`;
    let text;
    if (e.bounced) text = `${who} rolled ${e.value}: needs an exact roll, stays on ${sq(e.from)}.`;
    else if (e.via === 'ladder') text = `${who} rolled ${e.value} and climbed a ladder ${e.from + e.value} → ${e.to}.`;
    else if (e.via === 'snake') text = `${who} rolled ${e.value}, bitten by a snake ${e.from + e.value} → ${e.to}.`;
    else text = `${who} rolled ${e.value}: ${sq(e.from)} → ${e.to}.`;
    return e.rollAgain ? `${text} Rolls again!` : text;
  }

  // ── Status line ────────────────────────────────────────────────
  let status = '';
  let tone = 'neutral';
  if (room.paused) {
    status = 'Paused while a player reconnects';
    tone = 'paused';
  } else if (playing) {
    const again = view.sixes > 0 ? ' Rolled a 6, roll again!' : '';
    if (isMyTurn) {
      status = `Your turn: roll the die.${again}`;
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      status = <BotThinking name={turnPlayer.name} />;
    } else {
      status = `${turnPlayer?.name ?? 'Next player'} is rolling…`;
    }
  } else if (view.abortedReason) {
    status = view.abortedReason;
  } else if (view.winnerId === me?.id) {
    status = 'You reached 100 first!';
    tone = 'win';
  } else {
    status = `${nameOf(view.winnerId)} reached 100 first`;
  }

  async function roll() {
    if (!isMyTurn || submitting) return;
    await act('roll');
  }

  // ── Pawns ──────────────────────────────────────────────────────
  const shown = {};
  for (const pid of order) shown[pid] = override?.pid === pid ? override.pos : view.positions?.[pid] ?? 0;
  const bySquare = {};
  for (const pid of order) (bySquare[Math.max(1, shown[pid])] ??= []).push(pid);
  const pawnPlace = {};
  for (const [sq, pids] of Object.entries(bySquare)) {
    const { r, offsets } = spread(pids.length);
    const c = center(Number(sq));
    pids.forEach((pid, i) => {
      const [ox, oy] = offsets[i % offsets.length];
      pawnPlace[pid] = { x: c.x + ox, y: c.y + oy, r };
    });
  }

  // ── Player rail ────────────────────────────────────────────────
  const rail = [
    ...room.players.map((p) => {
      const pos = view.positions?.[p.id];
      const wins = view.scores?.[p.id] ?? 0;
      const pal = colorOf[p.id] ?? PAWNS[0];
      return (
        <PlayerChip
          key={p.id}
          player={p}
          isMe={p.id === me?.id}
          active={playing && view.turnPlayerId === p.id}
          token={
            <span
              className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-display font-black text-sm text-surface border-2 border-surface shadow-lift ${pal.bg}`}
              aria-hidden="true"
            >
              {initialOf(p.name)}
            </span>
          }
          stat={`${pos == null ? 'Out' : pos === 0 ? 'At start' : `Square ${pos}`}, ${wins} ${wins === 1 ? 'win' : 'wins'}`}
        />
      );
    }),
    view.log?.length ? (
      <section
        key="log"
        className="hidden [@media(min-aspect-ratio:6/5)]:block panel p-3 text-xs text-muted"
        aria-label="Recent moves"
      >
        <h3 className="font-display font-bold text-sm text-ink mb-1.5">Recent moves</h3>
        <ol className="space-y-1">
          {[...view.log].reverse().map((e, i) => (
            <li key={`${view.rollCount}-${i}`} className={i === 0 ? 'text-ink font-bold' : ''}>
              {describe(e)}
            </li>
          ))}
        </ol>
      </section>
    ) : null,
  ];

  // ── Result sheet ───────────────────────────────────────────────
  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const isWinner = view.winnerId === me?.id;
  const overlay = (
    <ResultModal isOpen={view.phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Next Round">
      <ResultHeadline tone={view.abortedReason ? 'warn' : isWinner ? 'win' : 'loss'} icon={view.abortedReason ? '⚠️' : isWinner ? '🎉' : '🐍'}>
        {status}
      </ResultHeadline>
      <Scoreboard players={enrichedPlayers} unitLabel="wins" title="Match score" />
    </ResultModal>
  );

  const boardWidth = { width: 'min(100cqw, calc(100cqh - 5rem), 46rem)' };
  const lr = view.lastRoll;
  // Marked once the pawn has arrived, so the squares don't give the roll away.
  const lastShown = lr && !rollingNow && !override ? lr : null;
  const lastTrail = lastShown
    ? [lastShown.from, ...(lastShown.via ? [Math.min(100, lastShown.from + lastShown.value)] : []), lastShown.to].map(center)
    : [];
  const announce = describeRoll(lr, nameOf, me);
  const announceKey = lr ? `${view.roundNumber}-${view.rollCount}` : null;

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
      lastMove={null} // the caption beside the die says it
    >
      <div className="w-full h-full flex flex-col items-center justify-center gap-2">
        <div className="aspect-square panel shadow-tray p-[1.2%]" style={boardWidth}>
          <svg
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="w-full h-full rounded-tile"
            role="img"
            aria-label={`Snakes and Ladders board. ${order
              .map((pid) => `${nameOf(pid)} on ${view.positions?.[pid] ? `square ${view.positions[pid]}` : 'start'}`)
              .join(', ')}.`}
          >
            {/* Squares */}
            {Array.from({ length: N * N }, (_, i) => {
              const sq = i + 1;
              const { x, y } = center(sq);
              const parity = (Math.floor(x / CELL) + Math.floor(y / CELL)) % 2;
              const tint = sq === 100 ? 'fill-brass/30' : parity === 0 ? 'fill-surface' : 'fill-surface-2';
              return (
                <g key={sq}>
                  <rect x={x - CELL / 2} y={y - CELL / 2} width={CELL} height={CELL} className={`${tint} stroke-line`} strokeWidth="1.5" />
                  <text x={x - CELL / 2 + 8} y={y - CELL / 2 + 24} className="fill-muted font-bold" fontSize="21">
                    {sq}
                  </text>
                </g>
              );
            })}
            <text x={center(100).x} y={center(100).y + 22} textAnchor="middle" className="fill-brass font-display font-black" fontSize="20">
              HOME
            </text>

            {/* Last move: dashed where the pawn left, solid where it ended. */}
            {lastShown &&
              [lastShown.from, lastShown.to]
                .filter((sq, k) => sq > 0 && (k === 1 || sq !== lastShown.to))
                .map((sq) => (
                  <rect
                    key={`last-${sq}`}
                    x={center(sq).x - CELL / 2 + 5}
                    y={center(sq).y - CELL / 2 + 5}
                    width={CELL - 10}
                    height={CELL - 10}
                    rx="10"
                    className="fill-last/20 stroke-last"
                    strokeWidth="8"
                    strokeDasharray={sq === lastShown.to ? undefined : '16 10'}
                    aria-hidden="true"
                  />
                ))}

            {Object.entries(ladders).map(([a, b]) => (
              <Ladder key={`l${a}`} from={Number(a)} to={b} />
            ))}
            {Object.entries(snakes).map(([a, b], i) => (
              <Snake key={`s${a}`} head={Number(a)} tail={b} tone={SNAKE_TONES[i % 2]} />
            ))}

            {lastShown && lastShown.from !== lastShown.to && (
              <polyline
                points={lastTrail.map((p) => `${p.x},${p.y}`).join(' ')}
                className="fill-none stroke-last"
                strokeWidth="7"
                strokeDasharray="2 15"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              />
            )}

            {/* Pawns */}
            {order.map((pid) => {
              const place = pawnPlace[pid];
              if (!place) return null;
              const pal = colorOf[pid] ?? PAWNS[0];
              const atStart = (shown[pid] ?? 0) === 0;
              const active = playing && view.turnPlayerId === pid;
              return (
                <g
                  key={pid}
                  style={{
                    transform: `translate(${place.x}px, ${place.y}px)`,
                    transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  opacity={atStart ? 0.75 : 1}
                  aria-hidden="true"
                >
                  {active && <circle r={place.r + 8} className="fill-brass/35 animate-pulse-soft" />}
                  <circle r={place.r} className={`${pal.fill} stroke-surface`} strokeWidth="5" strokeDasharray={atStart ? '6 5' : undefined} />
                  <text y={place.r * 0.38} textAnchor="middle" className="fill-surface font-display font-black" fontSize={place.r * 1.05}>
                    {initialOf(room.players.find((p) => p.id === pid)?.name)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Die, roll button and last event */}
        <div className="flex items-center gap-3 min-h-[4.25rem]" style={boardWidth}>
          <Die
            key={view.rollCount}
            value={lr?.value ?? null}
            rolling={!!lr}
            className="w-14 h-14"
            label={lr ? `Last roll: ${lr.value}` : 'No roll yet'}
          />
          <p className="flex-1 min-w-0 text-sm leading-snug text-ink line-clamp-2" aria-live="polite">
            {lr ? (rollingNow ? 'Rolling…' : describe(lr)) : view.exactFinish ? 'Race to 100. An exact roll is needed to finish.' : 'Race to 100. Any roll that reaches it wins.'}
          </p>
          <button
            type="button"
            className="btn-primary min-h-[52px] px-6 text-lg flex-shrink-0"
            onClick={roll}
            disabled={!isMyTurn || submitting}
            aria-label={isMyTurn ? 'Roll the die' : 'Roll (not your turn)'}
          >
            Roll
          </button>
        </div>
      </div>
    </GameFrame>
  );
}
