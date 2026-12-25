import React from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import useGameAction from '../shared/useGameAction.js';

/** Parlour motifs; the server deals face ids 0–17 into this list. */
const MOTIFS = [
  { emoji: '🪔', name: 'Lamp' },
  { emoji: '🐘', name: 'Elephant' },
  { emoji: '🦚', name: 'Peacock' },
  { emoji: '🪷', name: 'Lotus' },
  { emoji: '🥭', name: 'Mango' },
  { emoji: '🌶️', name: 'Chilli' },
  { emoji: '🪁', name: 'Kite' },
  { emoji: '🥁', name: 'Drum' },
  { emoji: '🐅', name: 'Tiger' },
  { emoji: '🌙', name: 'Moon' },
  { emoji: '⭐', name: 'Star' },
  { emoji: '🌸', name: 'Blossom' },
  { emoji: '🍵', name: 'Tea' },
  { emoji: '🐪', name: 'Camel' },
  { emoji: '🛕', name: 'Temple' },
  { emoji: '🎺', name: 'Trumpet' },
  { emoji: '🐟', name: 'Fish' },
  { emoji: '🌴', name: 'Palm' },
];
const motif = (face) => MOTIFS[face] ?? { emoji: '❔', name: 'Card' };

/** Seat colours: p1–p4, then lacquer and peacock (literal classes for Tailwind). */
const SEAT_COLOURS = [
  { card: 'bg-p1/20 border-p1', token: 'bg-p1/20 text-ink border-p1' },
  { card: 'bg-p2/20 border-p2', token: 'bg-p2/20 text-ink border-p2' },
  { card: 'bg-p3/20 border-p3', token: 'bg-p3/20 text-ink border-p3' },
  { card: 'bg-p4/20 border-p4', token: 'bg-p4/20 text-ink border-p4' },
  { card: 'bg-lacquer/20 border-lacquer', token: 'bg-lacquer/20 text-ink border-lacquer' },
  { card: 'bg-peacock/20 border-peacock', token: 'bg-peacock/20 text-ink border-peacock' },
];

// Card flip and board sizing. The stage is a size container: in a portrait
// stage a 4×6 board stands on its side so the cards stay large.
const STYLES = `
.mm-board {
  display: grid;
  gap: clamp(3px, 1.2cqmin, 10px);
  width: min(100cqw, calc(100cqh * var(--mm-c) / var(--mm-r)));
  aspect-ratio: var(--mm-c) / var(--mm-r);
  grid-template-columns: repeat(var(--mm-c), minmax(0, 1fr));
  grid-template-rows: repeat(var(--mm-r), minmax(0, 1fr));
}
@container (orientation: portrait) {
  .mm-board {
    width: min(100cqw, calc(100cqh * var(--mm-r) / var(--mm-c)));
    aspect-ratio: var(--mm-r) / var(--mm-c);
    grid-template-columns: repeat(var(--mm-r), minmax(0, 1fr));
    grid-template-rows: repeat(var(--mm-c), minmax(0, 1fr));
  }
}
.mm-card { perspective: 700px; container-type: size; }
.mm-inner {
  position: absolute; inset: 0;
  transform-style: preserve-3d;
  transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
}
.mm-card[data-up='true'] .mm-inner { transform: rotateY(180deg); }
.mm-side {
  position: absolute; inset: 0;
  backface-visibility: hidden; -webkit-backface-visibility: hidden;
  display: flex; align-items: center; justify-content: center;
}
.mm-face { transform: rotateY(180deg); }
.mm-emoji { font-size: 58cqmin; line-height: 1; }
.mm-back {
  background-color: rgb(var(--lacquer));
  background-image:
    repeating-linear-gradient(45deg, rgb(var(--brass) / 0.38) 0 2px, transparent 2px 9px),
    repeating-linear-gradient(-45deg, rgb(var(--brass) / 0.38) 0 2px, transparent 2px 9px);
}
.mm-back::after {
  content: ''; width: 34%; aspect-ratio: 1; transform: rotate(45deg);
  border: 2px solid rgb(var(--brass) / 0.9); border-radius: 18%;
  background: rgb(var(--lacquer));
}
@keyframes mm-shake {
  0%, 100% { transform: rotateY(180deg) translateX(0); }
  25% { transform: rotateY(180deg) translateX(-4%); }
  75% { transform: rotateY(180deg) translateX(4%); }
}
.mm-card[data-miss='true'] .mm-inner { animation: mm-shake 0.32s ease-in-out 0.42s 1; }
@media (prefers-reduced-motion: reduce) {
  .mm-inner { transition: none; }
  .mm-card[data-miss='true'] .mm-inner { animation: none; }
}
`;

/**
 * The latest card turn for the screen-reader move log: one sentence plus a
 * key that changes per flip. Only faces this view already shows are named.
 */
function describeLastEvent(view, me, nameOf) {
  const flipped = view.flipped ?? [];
  const ev = view.lastEvent;
  const pairsFound = Object.keys(view.matched ?? {}).length / 2;
  if (view.phase === 'PLAYING' && flipped.length === 1) {
    const i = flipped[0];
    return {
      text: `${nameOf(view.turnPlayerId)} turned card ${i + 1}: ${motif(view.faces[i]).name}.`,
      key: `flip-${view.roundNumber}-${pairsFound}-${view.turnPlayerId}-${i}`,
    };
  }
  if (!ev) return { text: '', key: null };
  const [a, b] = ev.indices;
  const who = nameOf(ev.playerId);
  const mine = ev.playerId === me?.id;
  let text;
  if (ev.type === 'match') {
    text = `${who} turned card ${b + 1}: ${motif(view.faces[b]).name}, a match with card ${a + 1}${
      view.phase === 'PLAYING' ? `; ${mine ? 'go' : 'goes'} again` : ''
    }.`;
  } else {
    const faceB = view.mismatch?.faces?.[1] ?? view.faces[b];
    text = `${who} turned card ${b + 1}: ${motif(faceB).name}, no match with card ${a + 1}.`;
  }
  return { text, key: `${ev.type}-${view.roundNumber}-${pairsFound}-${ev.playerId}-${a}-${b}` };
}

export default function MemoryBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const phase = view.phase;
  const isMyTurn = phase === 'PLAYING' && view.turnPlayerId === me?.id && !room.paused;
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const nameOf = (id) => (id === me?.id ? 'You' : room.players.find((p) => p.id === id)?.name ?? 'Someone');
  const flipped = view.flipped ?? [];
  const mismatch = new Set(view.mismatch?.indices ?? []);
  const matched = view.matched ?? {};

  // Stable colour per seat; anyone who left keeps a colour for their pairs.
  const seats = [...view.playerOrder];
  for (const pid of Object.values(matched)) if (!seats.includes(pid)) seats.push(pid);
  const colourOf = (pid) => SEAT_COLOURS[Math.max(0, seats.indexOf(pid)) % SEAT_COLOURS.length];

  const ev = view.lastEvent;
  const matchedCount = Object.keys(matched).length / 2;
  const { text: announce, key: announceKey } = describeLastEvent(view, me, nameOf);

  // ── Status line ────────────────────────────────────────────────
  let status = '';
  let tone = 'neutral';
  if (room.paused) {
    status = 'Paused while a player reconnects';
    tone = 'paused';
  } else if (phase === 'PLAYING') {
    if (isMyTurn) {
      tone = 'turn';
      if (flipped.length === 1) status = `${motif(view.faces[flipped[0]]).name}! Now find its pair`;
      else if (ev?.type === 'match' && ev.playerId === me?.id) status = 'Match! Go again';
      else if (ev?.type === 'mismatch') status = `${nameOf(ev.playerId)} missed. Your turn: turn a card`;
      else status = 'Your turn: turn over a card';
    } else if (ev?.type === 'mismatch' && ev.playerId === me?.id) {
      status = `No match. ${turnPlayer?.name ?? 'Next player'} is up`;
    } else if (ev?.type === 'match' && ev.playerId === view.turnPlayerId && flipped.length === 0) {
      status = `${turnPlayer?.name ?? 'They'} found a pair and goes again`;
    } else if (turnPlayer?.isBot) {
      status = <BotThinking name={turnPlayer.name} />;
    } else {
      status = `${turnPlayer?.name ?? 'Next player'} is turning cards…`;
    }
  } else if (view.abortedReason) {
    status = view.abortedReason;
  } else if (view.isTie) {
    const names = view.winners.map((id) => room.players.find((p) => p.id === id)?.name ?? 'Someone');
    status = `Shared win: ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  } else if (view.winners?.includes(me?.id)) {
    status = 'You collected the most pairs!';
    tone = 'win';
  } else {
    status = `${nameOf(view.winners?.[0])} collected the most pairs`;
  }

  async function flip(index) {
    if (!isMyTurn || submitting) return;
    await act('flip', { index });
  }

  // ── Player rail ────────────────────────────────────────────────
  const rail = room.players.map((p) => {
    const pairs = view.pairs?.[p.id] ?? 0;
    const wins = view.scores?.[p.id] ?? 0;
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={phase === 'PLAYING' && view.turnPlayerId === p.id}
        token={
          <span
            className={`w-9 h-9 rounded-tile border-2 flex items-center justify-center flex-shrink-0 font-display font-black text-base tabular-nums ${
              colourOf(p.id).token
            }`}
            aria-label={`${pairs} ${pairs === 1 ? 'pair' : 'pairs'}`}
          >
            {pairs}
          </span>
        }
        stat={`${pairs} ${pairs === 1 ? 'pair' : 'pairs'}, ${wins} ${wins === 1 ? 'win' : 'wins'}`}
      />
    );
  });

  // ── Result sheet ───────────────────────────────────────────────
  const isWinner = view.winners?.includes(me?.id);
  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const pairBadges = {};
  for (const p of room.players) pairBadges[p.id] = `${view.pairs?.[p.id] ?? 0} pairs`;

  const overlay = (
    <ResultModal isOpen={phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Next Round">
      <ResultHeadline
        tone={view.abortedReason ? 'warn' : view.isTie ? 'neutral' : isWinner ? 'win' : 'loss'}
        icon={view.abortedReason ? '⚠️' : view.isTie ? '🤝' : isWinner ? '🎉' : '🃏'}
      >
        {status}
      </ResultHeadline>
      <Scoreboard players={enrichedPlayers} badges={pairBadges} unitLabel="wins" title="Match score" />
    </ResultModal>
  );

  // ── Table ──────────────────────────────────────────────────────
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
      sound={announceKey?.startsWith('flip') ? 'flip' : announceKey?.startsWith('match') ? 'match' : announceKey ? 'miss' : null}
    >
      <style>{STYLES}</style>
      <div className="w-full h-full grid place-items-center p-1">
        <div
          className="mm-board"
          style={{ '--mm-c': view.cols, '--mm-r': view.rows }}
          role="group"
          aria-label={`Memory cards, ${matchedCount} of ${view.pairCount} pairs found`}
        >
          {view.faces.map((face, i) => {
            const up = face !== null && face !== undefined;
            const owner = matched[i];
            const isMatched = owner !== undefined;
            const isMiss = mismatch.has(i);
            const isFlipped = flipped.includes(i);
            // The latest card turned, or the latest pair (matched or not).
            const isLast = flipped.length ? isFlipped : up && !!ev?.indices.includes(i);
            const canFlip = isMyTurn && !submitting && !isMatched && !isFlipped;
            const m = up ? motif(face) : null;

            let label = `Card ${i + 1}: `;
            if (isMatched) label += `${m.name}, matched by ${nameOf(owner)}`;
            else if (isFlipped) label += `${m.name}, face up`;
            else if (isMiss) label += `${m.name}, no match`;
            else label += 'face down';

            return (
              <button
                key={i}
                type="button"
                data-up={up}
                data-miss={isMiss}
                // aria-disabled keeps keyboard focus on the card after a flip.
                aria-disabled={!canFlip}
                onClick={() => canFlip && flip(i)}
                aria-label={label}
                className={`mm-card relative rounded-tile select-none ${
                  canFlip ? 'cursor-pointer hover:-translate-y-0.5 active:scale-[0.97] transition-transform' : 'cursor-default'
                } ${isMatched && !isLast ? 'opacity-75' : ''}`}
              >
                <span className="mm-inner">
                  <span className="mm-side mm-back rounded-tile border border-brass/60 shadow-lift" aria-hidden="true" />
                  <span
                    className={`mm-side mm-face rounded-tile border-2 ${
                      isMatched
                        ? colourOf(owner).card
                        : isMiss
                        ? 'bg-surface border-danger/70'
                        : 'bg-surface border-brass'
                    } ${isLast ? 'ring-[3px] ring-last' : ''}`}
                    aria-hidden="true"
                  >
                    {m && <span className="mm-emoji">{m.emoji}</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </GameFrame>
  );
}
