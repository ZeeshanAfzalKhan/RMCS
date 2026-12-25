import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import Die from '../../components/Die.jsx';
import useGameAction from '../shared/useGameAction.js';
import useFreshRoll from '../shared/useFreshRoll.js';
import { playSfx } from '../../audio/sfx.js';

/** First letter of a player's name (without a bot's "Bot " prefix). */
const initialOf = (name) => (name || '?').replace(/^Bot\s+/, '').trim().charAt(0).toUpperCase() || '?';

/*
 * Board geometry on a 15×15 grid (column, row; row 0 at the top), matching
 * server/src/games/ludo/engine.js. Seats sit clockwise: 0 bottom-left,
 * 1 top-left, 2 top-right, 3 bottom-right; seat s is drawn in --p(s+1).
 */
const BASE = -1;
const LAST_LOOP = 50;
const HOME = 56;

// The 52 loop squares clockwise, starting on the top-left seat's start square.
const LOOP_FROM_TOP_LEFT = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [7, 0],
  [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
  [14, 7],
  [14, 8], [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
  [7, 14],
  [6, 14], [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  [0, 7],
  [0, 6],
];
// Absolute square a (seat 0's start is 0) → grid cell.
const LOOP = Array.from({ length: 52 }, (_, a) => LOOP_FROM_TOP_LEFT[(a + 39) % 52]);
const START_SQUARES = [0, 13, 26, 39];
const STAR_SQUARES = [8, 21, 34, 47];

const HOME_COLUMNS = [
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
];
const BASE_ORIGINS = [[0, 9], [0, 0], [9, 0], [9, 9]];
const PADS = [[2, 2], [4, 2], [2, 4], [4, 4]];
const PADS_FOR_TWO = [[2, 2], [4, 4]];
// Centre triangles (one per seat, pointing at the middle) and where finished tokens rest.
const HOME_TRIANGLES = [
  '6,9 9,9 7.5,7.5',
  '6,6 6,9 7.5,7.5',
  '6,6 9,6 7.5,7.5',
  '9,6 9,9 7.5,7.5',
];
const HOME_SPOTS = [[7.5, 8.72], [6.28, 7.5], [7.5, 6.28], [8.72, 7.5]];

// Literal class names so Tailwind keeps them. Player colours are theme tokens.
const SEAT_STYLES = [
  { fill: 'fill-p1', soft: 'fill-p1/15', tint: 'fill-p1/35', column: 'fill-p1/55', stroke: 'stroke-p1', bg: 'bg-p1' },
  { fill: 'fill-p2', soft: 'fill-p2/15', tint: 'fill-p2/35', column: 'fill-p2/55', stroke: 'stroke-p2', bg: 'bg-p2' },
  { fill: 'fill-p3', soft: 'fill-p3/15', tint: 'fill-p3/35', column: 'fill-p3/55', stroke: 'stroke-p3', bg: 'bg-p3' },
  { fill: 'fill-p4', soft: 'fill-p4/15', tint: 'fill-p4/35', column: 'fill-p4/55', stroke: 'stroke-p4', bg: 'bg-p4' },
];
const SEAT_NAMES = ['red', 'blue', 'green', 'gold'];

const absoluteSquare = (seat, p) => (p >= 0 && p <= LAST_LOOP ? (seat * 13 + p) % 52 : null);

/** Centre point (grid units) and a stack key for a token. */
function placeOf(seat, progress, index, tokensEach) {
  if (progress === BASE) {
    const [ox, oy] = BASE_ORIGINS[seat];
    const [px, py] = (tokensEach === 2 ? PADS_FOR_TWO : PADS)[index] ?? PADS[index % 4];
    return { x: ox + px, y: oy + py, key: `base-${seat}-${index}` };
  }
  if (progress >= HOME) {
    const [x, y] = HOME_SPOTS[seat];
    return { x, y, key: `home-${seat}` };
  }
  if (progress > LAST_LOOP) {
    const [c, r] = HOME_COLUMNS[seat][progress - LAST_LOOP - 1];
    return { x: c + 0.5, y: r + 0.5, key: `col-${seat}-${progress}` };
  }
  const a = absoluteSquare(seat, progress);
  const [c, r] = LOOP[a];
  return { x: c + 0.5, y: r + 0.5, key: `loop-${a}` };
}

function describePlace(progress) {
  if (progress === BASE) return 'base';
  if (progress >= HOME) return 'home';
  if (progress > LAST_LOOP) return `home column square ${progress - LAST_LOOP}`;
  return `square ${progress + 1}`;
}

/**
 * The latest roll or move for the screen-reader move log: one sentence plus a
 * key that changes per event. Places use the same wording as token labels.
 */
function describeLastEvent(view, me, nameOf) {
  const ev = view.lastEvent;
  if (view.phase === 'MOVE' && view.dice) {
    return {
      text: `${nameOf(view.turnPlayerId)} rolled a ${view.dice}.`,
      key: `roll-${view.roundNumber}-${view.rollCount}`,
    };
  }
  if (!ev) return { text: '', key: null };
  const mine = ev.playerId === me?.id;
  const who = nameOf(ev.playerId);
  let text;
  if (ev.type === 'forfeit') text = `${who} rolled a third 6 in a row: turn forfeited`;
  else if (ev.type === 'pass') text = `${who} rolled a ${ev.roll}: no moves, turn passes`;
  else {
    text =
      ev.from === BASE
        ? `${who} rolled a ${ev.roll} and brought token ${ev.token + 1} out to ${describePlace(ev.to)}`
        : `${who} rolled a ${ev.roll} and moved token ${ev.token + 1} from ${describePlace(ev.from)} to ${describePlace(ev.to)}`;
    if (ev.captured?.length) {
      const sent = ev.captured
        .map((c) => `${c.playerId === me?.id ? 'your' : `${nameOf(c.playerId)}'s`} token ${c.token + 1}`)
        .join(' and ');
      text += `, sending ${sent} back to base`;
    }
    if (view.phase === 'RESULT' && view.winners?.[0] === ev.playerId) text += `; every token is home, ${mine ? 'you win' : `${who} wins`}`;
    else if (ev.bonus) text += `; ${mine ? 'roll' : 'rolls'} again`;
  }
  return { text: `${text}.`, key: `${ev.type}-${view.roundNumber}-${view.rollCount}` };
}

/** Five-pointed star path centred on (cx, cy). */
function starPoints(cx, cy, outer = 0.34, inner = 0.15) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + r * Math.cos(ang)).toFixed(3)},${(cy + r * Math.sin(ang)).toFixed(3)}`);
  }
  return pts.join(' ');
}

// Static board drawing (paths, bases, centre); tokens are layered on top.
function BoardArt({ seatsInPlay }) {
  return (
    <g aria-hidden="true">
      {/* Bases */}
      {BASE_ORIGINS.map(([ox, oy], seat) => {
        const st = SEAT_STYLES[seat];
        const used = seatsInPlay.has(seat);
        return (
          <g key={`base-${seat}`} opacity={used ? 1 : 0.45}>
            <rect x={ox} y={oy} width="6" height="6" className={`${st.tint}`} />
            <rect x={ox + 0.75} y={oy + 0.75} width="4.5" height="4.5" rx="0.45" className={`fill-surface ${st.stroke}`} strokeWidth="0.08" />
            {PADS.map(([px, py], i) => (
              <circle key={i} cx={ox + px} cy={oy + py} r="0.58" className={`${st.soft} ${st.stroke}`} strokeWidth="0.06" />
            ))}
          </g>
        );
      })}

      {/* Loop squares */}
      {LOOP.map(([c, r], a) => {
        const startSeat = START_SQUARES.indexOf(a);
        return (
          <rect
            key={`sq-${a}`}
            x={c}
            y={r}
            width="1"
            height="1"
            className={`${startSeat >= 0 ? SEAT_STYLES[startSeat].tint : 'fill-surface'} stroke-line`}
            strokeWidth="0.04"
          />
        );
      })}
      {/* Home columns */}
      {HOME_COLUMNS.map((cells, seat) =>
        cells.map(([c, r], i) => (
          <rect
            key={`hc-${seat}-${i}`}
            x={c}
            y={r}
            width="1"
            height="1"
            className={`${SEAT_STYLES[seat].column} stroke-line`}
            strokeWidth="0.04"
          />
        ))
      )}
      {/* Stars on the safe squares, arrows on the start squares */}
      {STAR_SQUARES.map((a) => {
        const [c, r] = LOOP[a];
        return <polygon key={`star-${a}`} points={starPoints(c + 0.5, r + 0.5)} className="fill-brass/70" />;
      })}
      {START_SQUARES.map((a, seat) => {
        const [c, r] = LOOP[a];
        const [nc, nr] = LOOP[(a + 1) % 52];
        const angle = (Math.atan2(nr - r, nc - c) * 180) / Math.PI;
        return (
          <path
            key={`start-${a}`}
            d="M -0.22 -0.2 L 0.2 0 L -0.22 0.2"
            transform={`translate(${c + 0.5} ${r + 0.5}) rotate(${angle})`}
            className={`${SEAT_STYLES[seat].stroke} fill-none`}
            strokeWidth="0.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}

      {/* Centre home */}
      {HOME_TRIANGLES.map((pts, seat) => (
        <polygon key={`tri-${seat}`} points={pts} className={`${SEAT_STYLES[seat].fill} stroke-surface`} strokeWidth="0.05" opacity="0.85" />
      ))}
      <rect x="0" y="0" width="15" height="15" className="fill-none stroke-line" strokeWidth="0.08" />
    </g>
  );
}

// ── Token walking ─────────────────────────────────────────────────
const STEP_MS = 150; // one square per step
const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * The token positions to draw. A token that moves forward walks there one
 * square at a time; a token sent back to base (captured) waits until the
 * capturing token arrives; anything else (a new round) jumps.
 */
function useTokenWalk(tokens) {
  const [shown, setShown] = useState(tokens ?? {});
  const shownRef = useRef(shown);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Layout effect: the hold on the old square applies before the browser paints.
  useLayoutEffect(() => {
    if (!tokens) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const from = shownRef.current;
    const reduce = reducedMotion();
    const start = {};
    const walks = [];
    const sentBack = [];
    for (const [pid, target] of Object.entries(tokens)) {
      start[pid] = target.map((t, i) => {
        const p = from[pid]?.[i];
        if (p === undefined || p === t || reduce) return t;
        if (t > p && (p >= 0 || t === 0)) {
          walks.push({ pid, i, p, t });
          return p;
        }
        if (t === BASE && p >= 0 && p <= LAST_LOOP) {
          sentBack.push({ pid, i });
          return p;
        }
        return t;
      });
    }
    shownRef.current = start;
    setShown(start);

    const place = (pid, i, progress) => {
      const row = [...shownRef.current[pid]];
      row[i] = progress;
      shownRef.current = { ...shownRef.current, [pid]: row };
      setShown(shownRef.current);
      // A hop per square, a chime on reaching home, a thud when sent back to base.
      playSfx(progress === BASE ? 'capture' : progress >= HOME ? 'score' : 'hop', { minGapMs: 60 });
    };
    let walkMs = 0;
    for (const { pid, i, p, t } of walks) {
      let k = 0;
      for (let q = p + 1; q <= t; q++) {
        k++;
        timers.current.push(setTimeout(() => place(pid, i, q), k * STEP_MS));
      }
      walkMs = Math.max(walkMs, k * STEP_MS);
    }
    for (const { pid, i } of sentBack) {
      timers.current.push(setTimeout(() => place(pid, i, BASE), walkMs + 120));
    }
  }, [tokens]);

  return shown;
}

export default function LudoBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);
  const shownTokens = useTokenWalk(view?.tokens);

  // The die tumbles only for a new roll, not when it remounts (e.g. the Roll
  // button appearing); until it lands, the result stays hidden.
  const freshRoll = useFreshRoll(view?.rollCount);

  const playersById = useMemo(() => new Map((room?.players ?? []).map((p) => [p.id, p])), [room?.players]);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const phase = view.phase;
  const playing = phase === 'ROLL' || phase === 'MOVE';
  const isMyTurn = playing && view.turnPlayerId === me?.id && !room.paused;
  const canRoll = isMyTurn && phase === 'ROLL' && !submitting;
  const canMove = isMyTurn && phase === 'MOVE' && !submitting && !freshRoll;
  const movable = new Set(canMove ? view.movable ?? [] : []);
  const turnPlayer = playersById.get(view.turnPlayerId);
  const nameOf = (id) => (id === me?.id ? 'You' : playersById.get(id)?.name ?? 'Someone');
  const tokensEach = view.tokensEach ?? 4;
  const colors = view.colors ?? {};
  const seatsInPlay = new Set(Object.values(colors));
  const ev = view.lastEvent;
  const { text: announce, key: announceKey } = describeLastEvent(view, me, nameOf);
  const homeCount = (pid) => (view.tokens?.[pid] ?? []).filter((p) => p >= HOME).length;

  // ── Status line ────────────────────────────────────────────────
  let status = '';
  let tone = 'neutral';
  const winnerId = view.winners?.[0];
  const capturedMe = ev?.type === 'move' && ev.playerId !== me?.id && ev.captured?.some((c) => c.playerId === me?.id);
  const iCaptured = ev?.type === 'move' && ev.playerId === me?.id && ev.captured?.length > 0;

  if (room.paused) {
    status = 'Paused while a player reconnects';
    tone = 'paused';
  } else if (freshRoll && playing) {
    const roller = phase === 'MOVE' ? view.turnPlayerId : ev?.playerId ?? view.turnPlayerId;
    status = roller === me?.id ? 'Rolling…' : `${nameOf(roller)} is rolling…`;
    tone = roller === me?.id ? 'turn' : 'neutral';
  } else if (phase === 'RESULT') {
    if (view.abortedReason) status = view.abortedReason;
    else if (winnerId === me?.id) {
      status = 'All your tokens are home. You won!';
      tone = 'win';
    } else status = `${nameOf(winnerId)} brought every token home`;
  } else if (isMyTurn && phase === 'MOVE') {
    const fromBase = (view.movable ?? []).some((t) => view.tokens?.[me.id]?.[t] === BASE);
    status = fromBase ? `Rolled ${view.dice}: bring a token out or move` : `Rolled ${view.dice}: tap a glowing token`;
    tone = 'turn';
  } else if (isMyTurn) {
    tone = 'turn';
    if (capturedMe) status = `${nameOf(ev.playerId)} captured your token! Your roll`;
    else if (ev?.playerId === me?.id && ev.bonus) {
      status = iCaptured ? 'Captured! Roll again' : ev.to >= HOME ? 'Token home! Roll again' : 'Rolled a 6! Roll again';
    } else if (ev && ev.type !== 'move' && ev.playerId !== me?.id) {
      status = `${nameOf(ev.playerId)} rolled ${ev.roll}, no move. Your roll`;
    } else status = 'Your turn: tap the die to roll';
  } else if (ev?.playerId === me?.id && ev.type === 'pass') {
    status = `Rolled ${ev.roll}: no moves, turn passes`;
  } else if (ev?.playerId === me?.id && ev.type === 'forfeit') {
    status = 'Third 6 in a row: turn forfeited';
  } else if (capturedMe) {
    status = `${nameOf(ev.playerId)} captured your token!`;
  } else if (turnPlayer?.isBot) {
    status = <BotThinking name={turnPlayer.name} />;
  } else if (phase === 'MOVE') {
    status = `${turnPlayer?.name ?? 'Next player'} rolled ${view.dice} and is moving…`;
  } else {
    status = `${turnPlayer?.name ?? 'Next player'} is rolling…`;
  }

  // ── Actions ────────────────────────────────────────────────────
  async function roll() {
    if (!canRoll) return;
    await act('roll');
  }

  async function move(token) {
    if (!canMove || !movable.has(token)) return;
    await act('move', { token });
  }

  // ── Tokens, grouped by the square they share ───────────────────
  const order = (view.playerOrder ?? []).filter((pid) => colors[pid] != null);
  const groups = new Map();
  for (const pid of order) {
    const seat = colors[pid];
    (shownTokens[pid] ?? view.tokens?.[pid] ?? []).forEach((p, i) => {
      const place = placeOf(seat, p, i, tokensEach);
      if (!groups.has(place.key)) groups.set(place.key, []);
      groups.get(place.key).push({ pid, seat, index: i, progress: p, x: place.x, y: place.y });
    });
  }
  const tokens = [];
  for (const group of groups.values()) {
    const n = group.length;
    const spread = n > 1 ? Math.min(0.2, 0.62 / (n - 1)) : 0;
    group.forEach((t, j) => {
      tokens.push({ ...t, x: t.x + (j - (n - 1) / 2) * spread, y: t.y - (n > 1 ? 0.06 : 0), stack: n, top: j === n - 1 });
    });
  }
  // Movable tokens last so they sit on top and catch taps.
  tokens.sort((a, b) => Number(a.pid === me?.id && movable.has(a.index)) - Number(b.pid === me?.id && movable.has(b.index)));
  // The latest token move stays marked while later players roll without moving.
  const lastEv = ev?.type === 'move' ? ev : [...(view.log ?? [])].reverse().find((e) => e.type === 'move');
  const lastSeat = lastEv ? colors[lastEv.playerId] : null;
  const lastMoved = lastSeat != null ? `${lastEv.playerId}-${lastEv.token}` : null;
  const lastSquares =
    lastSeat != null
      ? [lastEv.from, lastEv.to]
          .map((p, k) => ({ p, isTo: k === 1, ...placeOf(lastSeat, p, lastEv.token, tokensEach) }))
          .filter(({ p }) => p < HOME) // the centre is under the die
      : [];
  // Written last move: the previous one stays up while a player is still moving,
  // and a roll that ends the turn isn't given away before the die lands.
  const lastMoveText =
    freshRoll && phase !== 'MOVE' && ev?.type !== 'move' ? 'Rolling…' : describeLastEvent({ ...view, phase: 'ROLL' }, me, nameOf).text;
  const tokenRadius = tokensEach === 2 ? 0.36 : 0.33;

  // ── Player rail ────────────────────────────────────────────────
  const rail = room.players.map((p) => {
    const seat = colors[p.id];
    const st = seat != null ? SEAT_STYLES[seat] : null;
    const home = homeCount(p.id);
    const wins = view.scores?.[p.id] ?? 0;
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={playing && view.turnPlayerId === p.id}
        token={
          <span
            className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-display font-black text-sm ring-[3px] ring-surface shadow-lift ${
              st ? `${st.bg} text-surface` : 'bg-surface-2 text-muted border border-line'
            }`}
            aria-label={seat != null ? `Plays ${SEAT_NAMES[seat]}` : 'Not seated'}
          >
            {seat != null ? home : '–'}
          </span>
        }
        stat={seat != null ? `${home} of ${tokensEach} home, ${wins} ${wins === 1 ? 'win' : 'wins'}` : `${wins} ${wins === 1 ? 'win' : 'wins'}`}
      />
    );
  });

  // ── Result sheet ───────────────────────────────────────────────
  const isWinner = winnerId === me?.id;
  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const overlay = (
    <ResultModal isOpen={phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Next Round">
      <ResultHeadline tone={view.abortedReason ? 'warn' : isWinner ? 'win' : 'loss'} icon={view.abortedReason ? '⚠️' : isWinner ? '🎉' : '🏁'}>
        {view.abortedReason ? `${nameOf(winnerId)} won: ${view.abortedReason}` : status}
      </ResultHeadline>
      <Scoreboard players={enrichedPlayers} unitLabel="wins" title="Match score" />
    </ResultModal>
  );

  const mySeat = colors[me?.id];
  const dieLabel = view.dice ? `Last roll: ${view.dice}${canRoll ? '. Roll the die' : ''}` : canRoll ? 'Roll the die' : 'No roll yet';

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
      lastMove={lastMoveText}
    >
      <style>{`
        @keyframes ludo-glow { 0%, 100% { transform: scale(1); opacity: 0.85; } 50% { transform: scale(1.35); opacity: 0.25; } }
        .ludo-glow { transform-box: fill-box; transform-origin: center; animation: ludo-glow 1.1s ease-in-out infinite; }
        @keyframes ludo-ready { 0%, 100% { box-shadow: 0 0 0 0 rgb(var(--brass) / 0.55); } 50% { box-shadow: 0 0 0 0.45rem rgb(var(--brass) / 0); } }
        .ludo-ready { animation: ludo-ready 1.4s ease-in-out infinite; }
        .ludo-token { transition: transform ${STEP_MS}ms cubic-bezier(0.3, 0.7, 0.4, 1); }
        .ludo-token.ludo-far { transition-duration: 450ms; transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
        @keyframes ludo-hop { 0% { transform: translateY(0) scale(1); } 45% { transform: translateY(-0.16px) scale(1.2); } 100% { transform: translateY(0) scale(1); } }
        .ludo-hop { transform-box: fill-box; transform-origin: center; animation: ludo-hop ${STEP_MS}ms ease-out; }
        @media (prefers-reduced-motion: reduce) { .ludo-glow, .ludo-ready, .ludo-hop { animation: none; } .ludo-token { transition: none; } }
      `}</style>
      <div className="fit-square p-1">
        <div className="w-full h-full panel shadow-tray p-[2%]">
          <div className="relative w-full h-full">
            <svg viewBox="0 0 15 15" className="w-full h-full block select-none" role="group" aria-label="Ludo board">
              <BoardArt seatsInPlay={seatsInPlay} />

              {/* Last move: dashed where the token left, solid where it landed. */}
              {lastSquares.map(({ p, isTo, x, y }) => (
                <rect
                  key={isTo ? 'last-to' : 'last-from'}
                  x={x - 0.44}
                  y={y - 0.44}
                  width="0.88"
                  height="0.88"
                  rx={p === BASE ? 0.44 : 0.1}
                  className="fill-last/25 stroke-last"
                  strokeWidth="0.12"
                  strokeDasharray={isTo ? undefined : '0.2 0.13'}
                  aria-hidden="true"
                />
              ))}

              {tokens.map((t) => {
                const st = SEAT_STYLES[t.seat];
                const mine = t.pid === me?.id;
                const canTap = mine && movable.has(t.index);
                const isLast = lastMoved === `${t.pid}-${t.index}`;
                const label = `${mine ? 'Your' : `${nameOf(t.pid)}'s`} token ${t.index + 1}, ${describePlace(t.progress)}`;
                return (
                  <g
                    key={`${t.pid}-${t.index}`}
                    className={`ludo-token ${t.progress === BASE || t.progress >= HOME ? 'ludo-far' : ''} ${canTap ? 'cursor-pointer' : 'pointer-events-none'}`}
                    style={{ transform: `translate(${t.x}px, ${t.y}px)` }}
                    role={canTap ? 'button' : 'img'}
                    tabIndex={canTap ? 0 : undefined}
                    aria-label={canTap ? `Move token ${t.index + 1} from ${describePlace(t.progress)}` : label}
                    onClick={canTap ? () => move(t.index) : undefined}
                    onKeyDown={
                      canTap
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              move(t.index);
                            }
                          }
                        : undefined
                    }
                  >
                    <g key={t.progress} className="ludo-hop">
                    {/* Hit area: ~43px across on a 360px phone. */}
                    {canTap && <circle r="0.9" fill="transparent" />}
                    {canTap && <circle r={tokenRadius + 0.14} className="fill-brass ludo-glow" />}
                    {isLast && (
                      <circle r={tokenRadius + 0.13} className="fill-none stroke-last" strokeWidth="0.11" />
                    )}
                    <circle cy="0.05" r={tokenRadius} className="fill-ink/25" />
                    <circle r={tokenRadius} className={`${st.fill} stroke-surface`} strokeWidth="0.09" />
                    {/* Initial, so seats aren't told apart by colour alone (red/green). */}
                    <text
                      y={tokenRadius * 0.36}
                      textAnchor="middle"
                      fontSize={tokenRadius * 1.05}
                      className="fill-surface font-bold"
                      aria-hidden="true"
                    >
                      {initialOf(playersById.get(t.pid)?.name)}
                    </text>
                    {t.stack > 1 && t.top && (
                      <g transform={`translate(${tokenRadius * 0.85} ${-tokenRadius * 0.85})`}>
                        <circle r="0.2" className="fill-ink stroke-surface" strokeWidth="0.04" />
                        <text y="0.075" textAnchor="middle" fontSize="0.24" className="fill-surface font-bold">
                          {t.stack}
                        </text>
                      </g>
                    )}
                    </g>
                  </g>
                );
              })}
            </svg>

            {/* Die in the centre home; it is the Roll button on your turn. */}
            <div className="absolute left-[40%] top-[40%] w-[20%] h-[20%] flex items-center justify-center pointer-events-none">
              {canRoll ? (
                <button
                  type="button"
                  onClick={roll}
                  className="ludo-ready pointer-events-auto w-full h-full rounded-tile bg-surface border-2 border-brass shadow-lift flex flex-col items-center justify-center gap-[4%] hover:bg-surface-2 active:scale-95 transition"
                  aria-label={dieLabel}
                >
                  <Die key={view.rollCount} value={view.dice} rolling={freshRoll} className="w-[58%] h-[58%]" label="" />
                  <span className="font-display font-black text-lacquer leading-none text-[clamp(0.6rem,3.2cqmin,1.15rem)] tracking-wide">
                    ROLL
                  </span>
                </button>
              ) : (
                <div
                  className={`w-[56%] h-[56%] rounded-tile bg-surface/90 shadow-lift flex items-center justify-center ${
                    playing && turnPlayer ? '' : 'opacity-80'
                  }`}
                >
                  <Die
                    key={view.rollCount}
                    value={view.dice}
                    rolling={freshRoll}
                    highlight={isMyTurn && phase === 'MOVE'}
                    className="w-[88%] h-[88%]"
                    label={view.dice ? `${ev?.playerId && phase === 'ROLL' ? `${nameOf(ev.playerId)} rolled` : 'Rolled'} ${view.dice}` : 'No roll yet'}
                  />
                </div>
              )}
            </div>
            {mySeat != null && playing && (
              <span className="sr-only">You play {SEAT_NAMES[mySeat]}.</span>
            )}
          </div>
        </div>
      </div>
    </GameFrame>
  );
}
