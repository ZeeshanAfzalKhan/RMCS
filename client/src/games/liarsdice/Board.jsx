import React, { useEffect, useState } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import { BotThinking } from '../../components/BotBadge.jsx';
import Die from '../../components/Die.jsx';
import useGameAction from '../shared/useGameAction.js';

const isRaise = (bid, cur) => !cur || bid.quantity > cur.quantity || (bid.quantity === cur.quantity && bid.face > cur.face);
const matches = (v, face, wild) => v === face || (wild && v === 1 && face !== 1);
const diceWord = (n) => `${n} ${n === 1 ? 'die' : 'dice'}`;

/** "4 × [die]" bid label. */
function BidLabel({ bid, size = 'w-6 h-6', className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 font-display font-black tabular-nums ${className}`}>
      {bid.quantity}
      <span className="font-body font-normal text-muted" aria-hidden="true">
        ×
      </span>
      <Die value={bid.face} className={size} label={`${bid.face}s`} />
    </span>
  );
}

/** Everyone's dice from the last call, with the dice that counted highlighted. */
function Reveal({ reveal, nameOf, compact = false }) {
  const { bid, actual, callerId, loserId, eliminatedId, onesWild } = reveal;
  const holds = actual >= bid.quantity;
  return (
    <section className="rounded-tile border border-brass/50 bg-brass/10 p-2.5" aria-label={`Hand ${reveal.hand} reveal`}>
      <p className="text-sm leading-snug">
        <span className="font-bold">{nameOf(callerId)}</span> called {nameOf(bid.playerId)}'s bid of{' '}
        <BidLabel bid={bid} size="w-5 h-5" className="align-middle" />. There {actual === 1 ? 'was' : 'were'}{' '}
        <span className="font-bold">{actual}</span>, so the bid {holds ? 'held' : 'failed'}.{' '}
        <span className="font-bold text-lacquer">
          {nameOf(loserId)} {eliminatedId ? 'lost their last die and is out' : 'lost a die'}.
        </span>
      </p>
      <ul className={`mt-2 grid gap-1.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {Object.entries(reveal.dice).map(([pid, dice]) => (
          <li key={pid} className="flex items-center gap-2 min-w-0">
            <span className={`text-xs font-bold truncate w-16 flex-shrink-0 ${pid === loserId ? 'text-lacquer' : 'text-muted'}`}>
              {nameOf(pid)}
            </span>
            <span className="flex gap-1 flex-wrap">
              {dice.map((v, i) => {
                const counts = matches(v, bid.face, onesWild);
                return <Die key={i} value={v} className="w-6 h-6" highlight={counts} dim={!counts} />;
              })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const FACE_ONE = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
const FACE_MANY = ['', 'ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];
/** "4 fives", "1 six". */
const bidWords = (bid) => `${bid.quantity} ${(bid.quantity === 1 ? FACE_ONE : FACE_MANY)[bid.face]}`;

/**
 * The latest bid or call for the screen-reader move log: one sentence plus a
 * key that changes per event. Only public information (bids, the reveal).
 */
function describeLastEvent(view, me, nameOf) {
  const history = view.bidHistory ?? [];
  const reveal = view.lastReveal;
  if (history.length > 0) {
    const bid = history[history.length - 1];
    return {
      text: `${nameOf(bid.playerId)} ${history.length === 1 ? 'opened with' : 'bid'} ${bidWords(bid)}.`,
      key: `bid-${view.roundNumber}-${view.hand}-${history.length}`,
    };
  }
  if (!reveal) return { text: '', key: null };
  const { bid, actual, callerId, loserId, eliminatedId } = reveal;
  const loserIsMe = loserId === me?.id;
  const lost = eliminatedId
    ? `${nameOf(loserId)} lost ${loserIsMe ? 'your' : 'their'} last die and ${loserIsMe ? 'are' : 'is'} out`
    : `${nameOf(loserId)} ${loserIsMe ? 'lose' : 'loses'} a die`;
  return {
    text: `${nameOf(callerId)} called liar on ${bid.playerId === me?.id ? 'your' : `${nameOf(bid.playerId)}'s`} bid of ${bidWords(bid)}: there ${
      actual === 1 ? 'was' : 'were'
    } ${actual}, so the bid ${actual >= bid.quantity ? 'held' : 'failed'}; ${lost}.`,
    key: `call-${view.roundNumber}-${reveal.hand}`,
  };
}

export default function LiarsDiceBoard({ view, me, send, room }) {
  const { submitting, act } = useGameAction(send);
  const [quantity, setQuantity] = useState(1);
  const [face, setFace] = useState(null);

  const cur = view?.currentBid ?? null;
  const total = view?.totalDice ?? 0;
  const wild = view?.onesWild ?? true;
  const minF = wild ? 2 : 1;

  // Smallest quantity that still has a legal face.
  const minQuantity = !cur ? 1 : cur.face < 6 ? cur.quantity : cur.quantity + 1;

  // Reset the picker to the lowest legal raise whenever the bid changes.
  useEffect(() => {
    setQuantity(Math.min(Math.max(1, minQuantity), Math.max(1, total)));
    setFace(null);
  }, [view?.hand, cur?.quantity, cur?.face, total]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const playing = view.phase === 'PLAYING';
  const isMyTurn = playing && view.turnPlayerId === me?.id && !room.paused;
  const canAct = isMyTurn && !submitting;
  const turnPlayer = room.players.find((p) => p.id === view.turnPlayerId);
  const nameOf = (id) => (id === me?.id ? 'You' : room.players.find((p) => p.id === id)?.name ?? 'A player');
  const myDice = view.myDice ?? [];
  const myCount = view.diceCounts?.[me?.id] ?? 0;
  const out = playing && myCount === 0;
  const faces = [];
  for (let f = minF; f <= 6; f++) faces.push(f);

  const legal = (q, f) => q >= 1 && q <= total && f >= minF && f <= 6 && isRaise({ quantity: q, face: f }, cur);
  const pickedLegal = face != null && legal(quantity, face);
  const canCall = canAct && !!cur && cur.playerId !== me?.id;

  // ── Status line ────────────────────────────────────────────────
  let status = '';
  let tone = 'neutral';
  if (room.paused) {
    status = 'Paused while a player reconnects';
    tone = 'paused';
  } else if (playing) {
    if (isMyTurn) {
      status = cur ? 'Your turn: raise the bid or call Liar!' : 'Your turn: open the bidding';
      tone = 'turn';
    } else if (turnPlayer?.isBot) {
      status = <BotThinking name={turnPlayer.name} />;
    } else if (out) {
      status = `You're out of dice. ${turnPlayer?.name ?? 'Next player'} is bidding…`;
    } else {
      status = `${turnPlayer?.name ?? 'Next player'} is bidding…`;
    }
  } else if (view.abortedReason) {
    status = view.abortedReason;
  } else if (view.winnerId === me?.id) {
    status = 'Last dice standing. You won!';
    tone = 'win';
  } else {
    status = `${nameOf(view.winnerId)} won with the last dice`;
  }

  async function submit(type, payload) {
    if (!canAct) return;
    await act(type, payload);
  }

  // ── Player rail ────────────────────────────────────────────────
  const rail = room.players.map((p) => {
    const count = view.diceCounts?.[p.id];
    const wins = view.scores?.[p.id] ?? 0;
    const isOut = count === 0;
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={playing && view.turnPlayerId === p.id}
        token={
          <span
            className={`relative w-9 h-9 flex-shrink-0 ${isOut ? 'opacity-40' : ''}`}
            aria-label={count == null ? 'Not playing' : `${diceWord(count)} left`}
          >
            <Die value={null} className="w-9 h-9" label="" />
            <span className="absolute inset-0 flex items-center justify-center font-display font-black text-sm text-ink bg-surface rounded-[0.55rem] m-[18%]">
              {count ?? '–'}
            </span>
          </span>
        }
        stat={`${isOut ? 'Out' : count == null ? 'Left' : diceWord(count)}, ${wins} ${wins === 1 ? 'win' : 'wins'}`}
      />
    );
  });

  // ── Result sheet ───────────────────────────────────────────────
  const enrichedPlayers = room.players.map((p) => ({ ...p, score: view.scores?.[p.id] ?? p.score ?? 0 }));
  const isWinner = view.winnerId === me?.id;
  const overlay = (
    <ResultModal isOpen={view.phase === 'RESULT'} isHost={isHost} revealDelayMs={view.abortedReason ? 0 : undefined} rematchLabel="Next Round">
      <ResultHeadline tone={view.abortedReason ? 'warn' : isWinner ? 'win' : 'loss'} icon={view.abortedReason ? '⚠️' : isWinner ? '🎉' : '🎲'}>
        {status}
      </ResultHeadline>
      {view.lastReveal && <Reveal reveal={view.lastReveal} nameOf={nameOf} compact />}
      <Scoreboard players={enrichedPlayers} unitLabel="wins" title="Match score" />
    </ResultModal>
  );

  const history = view.bidHistory ?? [];
  const { text: announce, key: announceKey } = describeLastEvent(view, me, nameOf);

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
      sound={announceKey?.startsWith('bid') ? 'bid' : announceKey ? 'challenge' : null}
    >
      <div className="w-full h-full max-w-2xl mx-auto flex flex-col gap-2 min-h-0 short:overflow-y-auto short:[&>*]:shrink-0">
        {/* Current bid */}
        <div className="flex items-center justify-between gap-3 panel px-3 py-2">
          <div className="min-w-0">
            <p className="text-[0.7rem] font-bold uppercase tracking-wide text-muted">
              Hand {view.hand} · {diceWord(total)} in play{wild ? ' · ones wild' : ''}
            </p>
            {cur ? (
              <p className="flex items-center gap-2 text-lg sm:text-2xl" aria-live="polite">
                <span className="text-sm font-bold truncate">{nameOf(cur.playerId)} bid</span>
                <BidLabel bid={cur} size="w-7 h-7 sm:w-9 sm:h-9" />
              </p>
            ) : (
              <p className="text-base font-bold text-muted">No bid yet</p>
            )}
          </div>
        </div>

        {/* Reveal + bid history (the only part that scrolls) */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2 pr-0.5">
          {view.lastReveal && playing && <Reveal reveal={view.lastReveal} nameOf={nameOf} />}
          <section aria-label="Bids this hand" className="panel p-2.5">
            <h3 className="font-display font-bold text-sm mb-1">Bids this hand</h3>
            {history.length === 0 ? (
              <p className="text-xs text-muted">{turnPlayer ? `${nameOf(turnPlayer.id)} opens.` : 'Waiting…'}</p>
            ) : (
              <ol className="flex flex-col-reverse gap-1">
                {history.map((b, i) => (
                  <li key={i} className={`flex items-center justify-between gap-2 text-sm ${
                      i === history.length - 1 ? 'font-bold rounded-md border-l-4 border-last bg-last/15 px-2 py-0.5' : 'text-muted'
                    }`}>
                    <span className="truncate">{nameOf(b.playerId)}</span>
                    <BidLabel bid={b} size="w-5 h-5" />
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {/* Your cup */}
        <section
          className="rounded-panel border-2 border-brass/70 bg-peacock/15 shadow-tray px-3 py-2 flex items-center gap-3"
          aria-label="Your dice"
        >
          <span className="text-[0.7rem] font-bold uppercase tracking-wide text-brass-ink flex-shrink-0 w-10 leading-tight">Your cup</span>
          <div className="flex-1 flex gap-1.5 justify-center flex-wrap">
            {myDice.length ? (
              myDice.map((v, i) => (
                <Die
                  key={`${view.hand}-${i}`}
                  value={v}
                  rolling
                  className="w-10 h-10 sm:w-12 sm:h-12"
                  highlight={face != null && matches(v, face, wild)}
                />
              ))
            ) : (
              <span className="text-sm text-muted py-2">{out ? 'No dice left: you are out this round.' : 'Empty'}</span>
            )}
          </div>
        </section>

        {/* Bid picker */}
        {!out && playing && (
          <section className="panel p-2 flex flex-col gap-2" aria-label="Make a bid">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-muted w-14 flex-shrink-0">Quantity</span>
              <button
                type="button"
                className="btn-secondary min-h-[40px] w-11 px-0 text-lg"
                onClick={() => setQuantity((q) => Math.max(minQuantity, q - 1))}
                disabled={!canAct || quantity <= minQuantity}
                aria-label="Fewer dice"
              >
                −
              </button>
              <span className="flex-1 text-center font-display font-black text-xl tabular-nums" aria-live="polite" aria-label={`Quantity ${quantity}`}>
                {quantity}
              </span>
              <button
                type="button"
                className="btn-secondary min-h-[40px] w-11 px-0 text-lg"
                onClick={() => setQuantity((q) => Math.min(total, q + 1))}
                disabled={!canAct || quantity >= total}
                aria-label="More dice"
              >
                +
              </button>
            </div>
            <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Face">
              <span className="text-xs font-bold text-muted w-14 flex-shrink-0">Face</span>
              {faces.map((f) => {
                const ok = canAct && legal(quantity, f);
                return (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={face === f}
                    aria-label={`${f}s${ok ? '' : ', not a legal raise'}`}
                    disabled={!ok}
                    onClick={() => setFace(f)}
                    className={`flex-1 flex justify-center rounded-tile p-0.5 transition disabled:opacity-35 disabled:cursor-not-allowed ${
                      face === f ? 'ring-2 ring-lacquer bg-lacquer/10' : 'hover:bg-surface-2'
                    }`}
                  >
                    <Die value={f} className="w-9 h-9" highlight={face === f} label="" />
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-primary flex-1 min-h-[48px] text-lg"
                disabled={!canAct || !pickedLegal}
                onClick={() => submit('bid', { quantity, face })}
              >
                {pickedLegal ? `Raise to ${quantity} × ${face}s` : cur ? 'Raise' : 'Open bid'}
              </button>
              <button
                type="button"
                className="btn flex-1 min-h-[48px] text-lg bg-surface text-lacquer border-2 border-lacquer hover:bg-lacquer hover:text-on-lacquer"
                disabled={!canCall}
                onClick={() => submit('call')}
                aria-label={cur ? `Call Liar on ${nameOf(cur.playerId)}'s bid` : 'Call Liar (no bid yet)'}
              >
                Liar!
              </button>
            </div>
          </section>
        )}
      </div>
    </GameFrame>
  );
}
