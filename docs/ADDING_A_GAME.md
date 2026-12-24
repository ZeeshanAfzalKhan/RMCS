# Adding a New Game to Game Parlour

Game Parlour uses a self-contained plugin architecture on both the server and the client.
Adding a new game requires **only one server folder, one client folder, and one registry line on each side** — zero changes to rooms, lobbies, sockets, routing, or reconnect handling.

---

## Step-by-Step Checklist

### 1. Server Plugin (`server/src/games/<gameId>/`)
1. Copy `server/src/games/_template/` to `server/src/games/<gameId>/`.
2. In `index.js`, export:
   - `meta`: `{ id, name, tagline, icon, minPlayers, maxPlayers, options? }`
     - Optional `options` array (e.g. `[{ id: 'gridSize', label: 'Grid size', type: 'select', default: 5, choices: [5, 6, 7, 8] }]`) renders automatically in `Lobby.jsx` for the host (validated server-side via `room:options`) and is passed as the 3rd argument to `init`. Choices may be numbers, strings or booleans; add `choiceLabels: { '<choice>': 'Label' }` to control how they read in the lobby. `init` must still work with no options (the registry test calls `init(players)`).
   - `init(players, previousState?, options?)`: returns initial server-only state.
   - `handleAction(state, playerId, action)`: pure state transition returning `{ state }` or `{ error }`. Never perform I/O or mutate `state` in place.
   - `viewFor(state, playerId)`: **security boundary** returning only the sanitized state that `playerId` is allowed to see.
   - Optional hooks:
     - `isOver(state)`: returns `true` when `round:next` is allowed.
     - `onPlayerLeft(state, playerId)`: returns `{ action: 'RETURN_TO_LOBBY', ... }`, `{ action: 'CONTINUE', state, ... }`, or `{ action: 'END_MATCH', state, ... }`.
       On `RETURN_TO_LOBBY` the last game state is kept and passed to `init` as `previousState` when the host starts again, so cumulative scores survive (remaining players keep theirs; new joiners start at 0).
   - State must be JSON-serializable apart from `Map` and `Set` (rooms are snapshotted to disk so they survive a server restart).
   - Randomness inside `handleAction` (dice, re-shuffles) must stay pure: keep a `seed` in server-only state and thread it through `server/src/games/shared/random.js` (`rollDie`, `rollDice`, `shuffle`, …). Never return the seed from `viewFor`.
   - The rematch button label is set on the client via `<ResultModal rematchLabel="…">`.
3. Register the plugin in **`server/src/games/index.js`**:
   ```js
   import * as myGame from './<gameId>/index.js';
   const GAMES = [rmcs, tictactoe, myGame];
   ```
4. Add unit tests in `server/src/tests/<gameId>.test.js` and run `npm test --prefix server` (this also runs `registry.test.js` to verify your plugin contract automatically).

### 2. Client Plugin (`client/src/games/<gameId>/`)
1. Copy `client/src/games/_template/` to `client/src/games/<gameId>/`.
2. Update `meta.js` with matching `id`, `name`, `tagline`, `icon`, `playerCountLabel`, `accentColor`, `rules`, and lazy-loaded `Board`.
   - Write the full rules in `rules.js` (`{ goal, sections: [{ title, points: [] }] }`). The **Rules** button in the landing page, lobby and in-game top bar shows them; include edge cases, what each table setting changes, and how the bots play.
   - Add 3 to 6 short tips to `client/src/games/tutorials.js`. The **Learn to play** button on the landing page starts a game against an easy bot and shows them one at a time; `tutorials.test.js` fails if a game has none.
   - Optional: guided lessons on prepared positions, as in Checkers, Ludo and Mancala. Write them in `server/src/lessons/scripts.js`, add the selectors for the marker in `build.js`, run `npm run lessons --prefix server`, then add the game to `GUIDED_GAMES` (`tutorials.js`) and `LOADERS` (`LessonPage.jsx`). The lessons are played through your real `handleAction`, so rerun the command whenever the rules or `viewFor` change.
3. Build your UI in `Board.jsx`. It receives only `{ view, me, send, room }`:
   - `view`: output of server `viewFor(state, playerId)`
   - `me`: current player `{ id, name, isHost, connected, isBot, difficulty, score }`
   - `send(type, payload)`: dispatches `game:action`
   - `room`: `{ code, gameId, gameMeta, phase, paused, players }`
   - Reuse shared components from `client/src/components/`: `GameFrame` (top bar, status strip, player rail), `PlayerChip`, `Scoreboard`, `ResultModal`, `Die`.
   - Style with the theme tokens and the glass classes in `index.css` (`panel`, `glass`, `glass-card`, `btn-primary`, `btn-secondary`, `chip`); never hard-code colours, so both themes work. Anything `position: fixed` that may sit inside a glass element must be portalled to `document.body` (a `backdrop-filter` ancestor traps fixed children).
4. Register `meta.js` in **`client/src/games/registry.js`**:
   ```js
   import myGame from './<gameId>/meta.js';
   export const GAME_REGISTRY = [rmcs, tictactoe, myGame];
   ```

### 3. Optional: Computer Opponents (Bots)
Bots are generic: seating, the lobby UI, timing and disconnect handling are already done by the platform (`server/src/botRunner.js`, `roomManager.addBot/removeBot`, `Lobby.jsx`). A game only provides the move logic.

1. Add `meta.bots`:
   ```js
   bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
   ```
2. Export `botAction(view, botId, difficulty, rng)` → `{ type, payload }` (keep the logic in `<gameId>/bot.js` and re-export it from `index.js`). Rules:
   - Decide **only from `view`** (`viewFor(state, botId)`), never from raw state.
   - Return a legal action — it goes through your `handleAction` like a human's; rejected moves are logged and the bot stalls.
   - Use the `rng` argument for every random choice, so tests can pass a seeded generator (`server/src/tests/seededRng.js`).
   - Keep it fast (well under 200 ms); time-box any search.
3. The runner finds whose turn it is from `state.turnPlayerId` or `state.playerOrder[state.turnIndex]`. If your state uses something else, also export `currentActors(state)` → array of player ids who may act now. It may return several ids for a phase where everyone acts at once (Bingo's set-up, where every player arranges a grid); the runner then moves one bot at a time.
4. The registry throws at startup if `botAction` and `meta.bots` are not set together, and `registry.test.js` checks that each difficulty's opening move is accepted by `handleAction`. Add your own `<gameId>Bot.test.js` (see `tictactoeBot.test.js`, `dotsandboxesBot.test.js`). Time bot moves with `cpuTimed` from `server/src/tests/cpuTime.js`, not `Date.now()`: the suite runs files in parallel, so wall-clock time is noisy. Check strength at a fixed search depth rather than through the time-boxed bot.
5. Client: nothing required. Optionally show `<BotThinking name=… />` from `components/BotBadge.jsx` in your status banner when `room.players.find(p => p.id === view.turnPlayerId)?.isBot`. Players in `room.players` carry `isBot` and `difficulty`.

### 4. Verify
- Run `npm test --prefix server`
- Run `npm run build --prefix client`
- Start both apps (`npm run dev`) and test in the browser!
