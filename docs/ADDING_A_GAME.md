# Adding a New Game to Game Parlour

Game Parlour uses a self-contained plugin architecture on both the server and the client.
Adding a new game requires **only one server folder, one client folder, and one registry line on each side** — zero changes to rooms, lobbies, sockets, routing, or reconnect handling.

---

## Step-by-Step Checklist

### 1. Server Plugin (`server/src/games/<gameId>/`)
1. Copy `server/src/games/_template/` to `server/src/games/<gameId>/`.
2. In `index.js`, export:
   - `meta`: `{ id, name, tagline, icon, minPlayers, maxPlayers, options? }`
     - Optional `options` array (e.g. `[{ id: 'gridSize', label: 'Grid size', type: 'select', default: 5, choices: [5, 6, 7, 8] }]`) renders automatically in `Lobby.jsx` for the host (validated server-side via `room:options`) and is passed as the 3rd argument to `init`.
   - `init(players, previousState?, options?)`: returns initial server-only state.
   - `handleAction(state, playerId, action)`: pure state transition returning `{ state }` or `{ error }`. Never perform I/O or mutate `state` in place.
   - `viewFor(state, playerId)`: **security boundary** returning only the sanitized state that `playerId` is allowed to see.
   - Optional hooks:
     - `isOver(state)`: returns `true` when `round:next` is allowed.
     - `onPlayerLeft(state, playerId)`: returns `{ action: 'RETURN_TO_LOBBY', ... }`, `{ action: 'CONTINUE', state, ... }`, or `{ action: 'END_MATCH', state, ... }`.
     - `rematchPolicy`: `{ type: 'host', label: 'Next Round' | 'Rematch' }`.
3. Register the plugin in **`server/src/games/index.js`**:
   ```js
   import * as myGame from './<gameId>/index.js';
   const GAMES = [rmcs, tictactoe, myGame];
   ```
4. Add unit tests in `server/src/tests/<gameId>.test.js` and run `npm test --prefix server` (this also runs `registry.test.js` to verify your plugin contract automatically).

### 2. Client Plugin (`client/src/games/<gameId>/`)
1. Copy `client/src/games/_template/` to `client/src/games/<gameId>/`.
2. Update `meta.js` with matching `id`, `name`, `tagline`, `icon`, `playerCountLabel`, `accentColor`, and lazy-loaded `Board`.
3. Build your UI in `Board.jsx`. It receives only `{ view, me, send, room }`:
   - `view`: output of server `viewFor(state, playerId)`
   - `me`: current player `{ id, name, isHost, connected, score }`
   - `send(type, payload)`: dispatches `game:action`
   - `room`: `{ code, gameId, gameMeta, phase, paused, players }`
   - Reuse shared components from `client/src/components/`: `RoomHeader`, `Scoreboard`, `ResultModal`.
4. Register `meta.js` in **`client/src/games/registry.js`**:
   ```js
   import myGame from './<gameId>/meta.js';
   export const GAME_REGISTRY = [rmcs, tictactoe, myGame];
   ```

### 3. Verify
- Run `npm test --prefix server`
- Run `npm run build --prefix client`
- Start both apps (`npm run dev`) and test in the browser!
