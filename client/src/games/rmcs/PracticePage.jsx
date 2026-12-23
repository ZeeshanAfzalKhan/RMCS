import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { GameContext, getRememberedName } from '../../context/GameContext.jsx';
import { saveTutorial } from '../tutorials.js';
import RMCSBoard from './Board.jsx';
import meta from './meta.js';
import { ME, PRETEND_PLAYERS, deal, guess, holderOf, look, reveal, suspects, viewOf } from './practice.js';

const ROOM_CODE = 'PRACTICE';
const OTHERS_LOOK_MS = 1600;
const PRETEND_GUESS_MS = 2600;

/**
 * The Raja Mantri tutorial. The real game needs four people, so this plays the
 * real board against three pretend players, entirely in the browser: a local
 * stand-in for the game context answers everything the board would normally
 * ask the server.
 */
export default function PracticePage() {
  const [game, setGame] = useState(() => {
    // The game starts afresh on every visit, so its tips do too.
    saveTutorial(ROOM_CODE);
    return deal();
  });
  const [myMoves, setMyMoves] = useState(0);
  const [name] = useState(() => getRememberedName() || 'Player');

  // The pretend players take their turns after a short, human-like pause.
  const pretendSipahi = game.phase === 'GUESSING' && holderOf(game, 'Sipahi') !== ME;
  useEffect(() => {
    if (game.phase === 'VIEWING' && game.looked) {
      const t = setTimeout(() => setGame(reveal), OTHERS_LOOK_MS);
      return () => clearTimeout(t);
    }
    if (pretendSipahi) {
      const pick = Math.random() < 0.5 ? 0 : 1;
      const t = setTimeout(() => setGame((g) => guess(g, suspects(g)[pick])), PRETEND_GUESS_MS);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [game.phase, game.looked, pretendSipahi]);

  const sendAction = useCallback(async (type, payload) => {
    if (type === 'chit:viewed') setGame(look);
    if (type === 'sipahi:guess') setGame((g) => guess(g, payload?.targetId));
    setMyMoves((n) => n + 1);
    return { ok: true };
  }, []);

  const view = useMemo(() => viewOf(game), [game]);
  const room = useMemo(
    () => ({
      code: ROOM_CODE,
      gameId: meta.id,
      gameMeta: meta,
      phase: 'PLAYING',
      paused: false,
      players: [
        { id: ME, name, isHost: true, connected: true },
        ...PRETEND_PLAYERS.map((p) => ({ ...p, isHost: false, connected: true })),
      ].map((p) => ({ ...p, score: game.scores[p.id] })),
    }),
    [game.scores, name]
  );

  const context = useMemo(
    () => ({
      state: { playerId: ME, room, gameView: view, myMoves },
      connected: true,
      sendAction,
      nextRound: async () => {
        setGame((g) => deal(g));
        return { ok: true };
      },
      leaveRoom: async () => {}, // nothing to give up; the button then goes home
    }),
    [room, view, myMoves, sendAction]
  );

  return (
    <GameContext.Provider value={context}>
      <RMCSBoard view={view} me={room.players[0]} send={sendAction} room={room} />
    </GameContext.Provider>
  );
}
