import React from 'react';
import RoomHeader from '../../components/RoomHeader.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal from '../../components/ResultModal.jsx';

/**
 * Template Board component.
 * Receives ONLY `{ view, me, send, room }`:
 * - `view`: sanitized output of server `viewFor(state, playerId)`
 * - `me`: current player object `{ id, name, isHost, connected, score }`
 * - `send(type, payload)`: dispatches `game:action` to the server
 * - `room`: `{ code, gameId, gameMeta, phase, paused, players }`
 */
export default function TemplateBoard({ view, me, send, room }) {
  if (!view || !room) return null;

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 flex flex-col items-center px-4 py-6 gap-6 max-w-2xl mx-auto w-full">
        <RoomHeader gameMeta={room.gameMeta} roomCode={room.code} />

        <div className="card-parchment w-full text-center">
          <h2 className="font-display font-bold text-maroon-700 text-xl mb-2">
            {room.gameMeta?.name} — Round {view.roundNumber}
          </h2>
          <p className="font-body text-parchment-500 mb-4">
            Replace this with your game board UI.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => send('example:move', { value: 1 })}
          >
            Send Example Action
          </button>
        </div>

        <Scoreboard players={room.players} />
      </div>

      <ResultModal
        isOpen={view.phase === 'RESULT'}
        isHost={me?.isHost}
        rematchLabel="Next Round"
      >
        <div className="card-parchment text-center">
          <p className="font-display font-bold text-xl text-maroon-800">Round Complete!</p>
        </div>
      </ResultModal>
    </div>
  );
}
