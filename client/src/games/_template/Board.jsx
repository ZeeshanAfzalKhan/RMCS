import React from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';

/**
 * Template Board component.
 * Receives ONLY `{ view, me, send, room }`:
 * - `view`: sanitized output of server `viewFor(state, playerId)`
 * - `me`: current player `{ id, name, isHost, connected, isBot, difficulty, score }`
 * - `send(type, payload)`: dispatches `game:action` to the server
 * - `room`: `{ code, gameId, gameMeta, phase, paused, players }`
 *
 * <GameFrame> gives you the responsive screen: top bar, status strip, a player
 * rail (above the board on tall screens, beside it on wide ones) and a stage.
 * Wrap a square board in `.fit-square` to make it the largest square that fits.
 */
export default function TemplateBoard({ view, me, send, room }) {
  if (!view || !room) return null;

  const rail = room.players.map((p) => (
    <PlayerChip key={p.id} player={p} isMe={p.id === me?.id} stat={`${p.score ?? 0} points`} />
  ));

  return (
    <GameFrame
      room={room}
      status={room.paused ? 'Paused while a player reconnects' : 'Your game status goes here'}
      tone={room.paused ? 'paused' : 'neutral'}
      round={view.roundNumber}
      rail={rail}
      overlay={
        <ResultModal isOpen={view.phase === 'RESULT'} isHost={me?.isHost} rematchLabel="Next Round">
          <ResultHeadline icon="🏁">Round complete</ResultHeadline>
          <Scoreboard players={room.players} />
        </ResultModal>
      }
    >
      <div className="fit-square p-1">
        <div className="w-full h-full panel shadow-tray flex flex-col items-center justify-center gap-4 p-4 text-center">
          <p className="text-muted">Replace this with your game board.</p>
          <button type="button" className="btn-primary" onClick={() => send('example:move', { value: 1 })}>
            Send example action
          </button>
        </div>
      </div>
    </GameFrame>
  );
}
