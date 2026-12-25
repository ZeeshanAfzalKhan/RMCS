# Game Parlour

A real-time multiplayer tabletop game platform built with **React 18 + Vite + Tailwind CSS** on the client and **Node 20 + Express + Socket.IO** on the server.

## Games Included
| Game | id | Players | Table settings | Bots |
|---|---|---|---|---|
| **Raja · Mantri · Chor · Sipahi** | `rmcs` | 4 | none | no |
| **Tic-Tac-Toe** | `tictactoe` | 2 | Board: 3×3 (3 in a row) or 4×4 (4 in a row) | yes |
| **Dots & Boxes** | `dotsandboxes` | 2–4 | Grid 5×5 – 8×8 | yes |
| **Bingo** | `bingo` | 2–6 | Lines to win: 3 / 4 / 5 | yes |
| **Drop Four** | `fourinarow` | 2 | Board: 7×6 / 8×7 / 9×7 | yes |
| **Gomoku** | `gomoku` | 2 | Grid: 13×13 / 15×15 / 19×19 | yes |
| **Reversi** | `reversi` | 2 | none | yes |
| **Checkers** | `checkers` | 2 | none | yes |
| **Mancala** | `mancala` | 2 | Seeds per pit: 3–6 | yes |
| **Pig** | `pig` | 2–6 | Target: 50 / 100 | yes |
| **Ludo** | `ludo` | 2–4 | Tokens each: 2 (quick) / 4 (classic) | yes |
| **Snakes & Ladders** | `snakesladders` | 2–6 | Finish: exact roll / any roll | yes (rolls only) |
| **Liar's Dice** | `liarsdice` | 2–6 | Ones wild / no wilds | yes |
| **Sea Battle** | `seabattle` | 2 | none | yes |
| **Memory Match** | `memory` | 2–6 | Pairs: 8 / 12 / 18 | yes |

- **Rules in the app.** Every game has a **Rules** button (landing page, lobby and the in-game top bar) that opens the full rules: goal, how a turn works, edge cases, what each table setting changes and how the bots play. The text lives in `client/src/games/<id>/rules.js`.
- **Last move.** The latest move is marked in violet on every board (dashed where a piece left, solid where it landed) for everyone in the room, and written out under the status line or in the board’s own caption, so nobody misses a turn.
- **Room chat.** Players in a room can message each other: a panel in the lobby, and a **Chat** button with an unread count during a game with other people. A room keeps its last 50 messages until it closes. Messages are plain text, up to 200 characters, and rate-limited per player.
- **Look.** A liquid-glass take on the parlour palette: frosted, blurred panels with rim highlights over drifting lacquer, brass and peacock light, glossy pill buttons, and a day (dawn) and evening theme.
- The plan behind the ten newer games (plus Ludo) is in [docs/NEW_GAMES_PLAN.md](docs/NEW_GAMES_PLAN.md).

## Quick Start

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Run Both Apps (Development)
```bash
npm run dev
```
- Client: `http://localhost:5173`
- Server: `http://localhost:3000` (health check: `GET /health`)

### Environment Variables
- **Server (`server/.env`)**:
  - `PORT` (default `3000`)
  - `CLIENT_ORIGIN` (default `http://localhost:5173`)
  - `ROOMS_FILE` (default `server/data/rooms.json`) — rooms are snapshotted here every 2s and restored on startup, so a restart doesn't end games. Set to an empty value to disable.
- **Client (`client/.env`)**:
  - `VITE_SERVER_URL` (default `http://localhost:3000`)

---

## Running Tests
Run all server unit tests (every game engine and plugin, every bot, the plugin registry contract, rooms and the bot scheduler):
```bash
npm test --prefix server
```
Bot speed tests measure CPU time rather than wall-clock time, because `node --test` runs the files in parallel.

Build the client for production:
```bash
npm run build --prefix client
```

---

## Manual Testing Guide

### Testing Tic-Tac-Toe (2 Browser Tabs)
1. Open `http://localhost:5173` in **Tab 1** and **Tab 2**.
2. In **Tab 1**, click **Tic-Tac-Toe** → enter a name → **Create Room**. Note the 4-character room code (e.g., `ABCD`).
3. In **Tab 2**, click **Tic-Tac-Toe** → **Join Room** → enter a different name and code `ABCD`.
4. In **Tab 1** (host), optionally pick **Board: 4×4 · 4 in a row**, then click **Start Game**.
5. Play alternating turns (`X` then `O`). On 4×4, three in a row does not win; you need all four. Verify:
   - Out-of-turn clicks are disabled/rejected.
   - Winning line highlights in gold; Result modal shows win/loss/draw and cumulative wins.
   - Clicking **Rematch** (host) starts Round 2 with the starting player (`X`) alternated.
   - Refreshing a tab at `/room/ABCD` automatically rejoins the session.

### Testing Raja-Mantri-Chor-Sipahi (4 Browser Tabs)
1. Open `http://localhost:5173` in **4 tabs**.
2. **Tab 1**: select **Raja · Mantri · Chor · Sipahi** → **Create Room**.
3. **Tabs 2–4**: join with the same room code.
4. **Tab 1** (host): click **Start Game**.
5. Each tab taps its chit to secretly view its role (`Raja`, `Mantri`, `Sipahi`, or `Chor`).
6. Once all 4 have viewed, `Raja` and `Sipahi` are revealed and **Sipahi** picks who the `Chor` is.
7. Verify scores (`Raja` +1000, `Mantri` +800, `Sipahi`/`Chor` +500) and **Next Round**.

### Testing Dots & Boxes (2–4 Browser Tabs)
1. Open `http://localhost:5173` in **2–4 tabs**.
2. **Tab 1**: select **Dots & Boxes** → **Create Room**. In the lobby, choose a grid size (`5×5`, `6×6`, `7×7`, or `8×8`).
3. **Other Tabs**: join with the same room code and verify the grid size updates read-only in real time.
4. **Tab 1** (host): click **Start Game**.
5. Draw edges on your turn; verify completing a box claims it with your color/initial and grants an extra move (`Combo ×2!` on consecutive boxes).
6. Finish all edges to view the Result modal (winner/tie + box counts + cumulative match wins) and click **Next Round** to rotate the starting player.

### Testing Bingo (2–6 Browser Tabs)
1. Open `http://localhost:5173` in **2–6 tabs**.
2. **Tab 1**: select **Bingo** → **Create Room**. In the lobby, choose **Lines to win** (`3`, `4` or `5`).
3. **Other tabs**: join with the same room code. **Tab 1** (host): click **Start Game**.
4. Each tab arranges its grid: tap empty squares to place 1, 2, 3… in order (tap a filled square to take its number back), or use **Shuffle**. **Lock in** unlocks once all 25 are placed. Player cards show who is still arranging.
5. When everyone is locked in, players call numbers in turn by tapping an uncalled square. Verify:
   - The number is struck through on **every** tab, wherever it sits on each grid.
   - Completed lines turn brass and light one letter of B-I-N-G-O; player cards show line counts.
   - Out-of-turn taps are disabled; grids stay private until the result.
6. The first call that gives someone enough lines ends the round. If several players get there on the same call, they **share the win**. The Result sheet reveals every grid. **Next Round** rotates who calls first.

### Testing the newer games (1 tab with bots, or several tabs)
Every game follows the same flow: pick it on the hub → **Create Room** → (optionally) choose table settings and **Add bot** → **Start game** → play to the result sheet → **Next Round** / **Rematch**. Things worth checking per game:
- **Drop Four:** clicking anywhere in a column drops into it; the winning four is ringed.
- **Gomoku:** on a phone the first tap previews a stone and the second places it.
- **Reversi:** legal moves are dotted; a player with no move is skipped and the status bar says so.
- **Checkers:** only pieces that must capture can be selected when a capture exists; multi-jumps continue with the same piece; your pieces are always at the bottom.
- **Mancala:** your pits are always at the bottom (the board turns vertical on tall phones); landing in your store gives another turn.
- **Pig / Snakes & Ladders / Ludo:** dice come from the server; a 6 gives another roll (three 6s forfeit in Snakes & Ladders and Ludo).
- **Liar's Dice:** only legal raises are enabled; after **Liar!** every player's dice are revealed and the count is highlighted.
- **Sea Battle:** both players place at once (Random fleet, Rotate, Ready); enemy ships are only outlined once sunk.
- **Memory Match:** a mismatched pair stays face up until the next card is turned.
- **Rules:** the Rules button opens and closes (Escape works) on the landing page, in the lobby and during play.

### Testing Bots (1 Browser Tab)
1. Create a room for any game except RMCS.
2. In the lobby, pick a difficulty and click **🤖 Add Bot**. The bot takes a seat with a `BOT · <difficulty>` badge; click ✕ to remove it.
3. Click **Start Game**. On a bot's turn the banner shows "Bot … is thinking…" and it moves after ~1 second.
4. In Dots & Boxes, add 1–3 bots to fill the table; a bot that completes a box plays again.
5. In Bingo, add up to 5 bots; they lock in their grids within a second or two of the start and call on their turns.
6. Close the tab for <60s and reopen: the game resumes and bots continue without double moves. Use **Next Round** to rematch — bots stay seated.

---

## Bingo Rules
1. **Set-up.** Every player fills a private 5×5 grid with the numbers 1–25, each exactly once, in any order. Calling starts when everyone has locked in. There is no set-up timer.
2. **Calling.** Players take turns calling any number not yet called. The called number is crossed off on **everyone's** grid, not just the caller's.
3. **Lines.** A line is a full row, column or diagonal of crossed-off numbers (12 possible). Each line lights one letter of B-I-N-G-O.
4. **Winning.** The round ends on the first call that gives any player the target number of lines (`5` by default, or `3`/`4` if the host chose). Everyone who reaches it on that call wins and gets +1 match win.
5. **Next round.** The first caller rotates each round. If a player leaves mid-round the game continues with the rest; with only one player left, that player wins.

---

## Playing with Bots
- **Who can add bots:** only the host, only in the lobby, for every game except RMCS.
- **Seats:** bots count toward the minimum and maximum players. A room always needs at least one human; when the last human leaves, the room and its bots are deleted. Host never passes to a bot.
- **Difficulties:**

  | Game | Easy | Medium | Hard |
  |---|---|---|---|
  | Tic-Tac-Toe | Random 70% of the time, otherwise wins/blocks | Wins, blocks, then centre → corners → edges | 3×3: perfect play (never loses). 4×4: time-boxed negamax search |
  | Dots & Boxes | Takes any free box, otherwise random | Takes boxes, avoids 3rd sides, gives away the fewest when forced | Medium + chain strategy and double-cross (2 players) |
  | Bingo | Calls a random number | Finishes a line when it can, otherwise builds its fullest lines | Plans the fewest calls to reach the target |
  | Drop Four | Random, takes a win half the time | Wins, blocks, avoids handing you a win, prefers the centre | Alpha-beta search up to 6 moves ahead |
  | Gomoku | Random near stones, finishes five half the time | Pattern scoring for fives, fours and open threes | Forced-four search plus look-ahead over its best points |
  | Reversi | Random legal move | Corners first, square-value table, most flips | Alpha-beta weighing mobility, corners, disc count; perfect endgame |
  | Checkers | Random legal move | Two moves ahead (material, kings, advancement) | Alpha-beta over whole turns, 6+ moves deep |
  | Mancala | Random pit | Extra turns, then biggest capture, then least exposure | Alpha-beta 7+ moves deep on store difference |
  | Pig | Holds at a random 8–15 | Holds at 20 or when holding wins | Holds near 21 adjusted for the score gap; chases when a rival is close |
  | Ludo | Random legal token | Capture → home → leave base → safety → advance | Scores progress, captures, safety and threats on each landing square |
  | Snakes & Ladders | One difficulty (`normal`): there are no decisions, it just rolls | | |
  | Liar's Dice | Raises by one, calls past half the dice | Expected-count reasoning | Exact binomial odds, calls below ~45%, occasional bluffs |
  | Sea Battle | Random shots | Hunt, then target along the hit line | Probability density of remaining ships plus parity |
  | Memory Match | Remembers the last 2 cards shown | Remembers the last 10 | Remembers every card shown |

  Bots never see hidden information: Bingo grids, Sea Battle fleets, Liar's Dice dice and face-down Memory cards stay on the server. Luck-heavy games (Bingo, Pig, Ludo, Liar's Dice) can still be won against Hard.
- **Fair play:** bots run only on the server, see only their own player view, and every move is validated exactly like a human's. Dice and shuffles use a seeded generator kept in server-only state (`server/src/games/shared/random.js`), so nobody can predict a roll.
- **Disconnects:** if a human disconnects, the room pauses and bot turns pause with it; they resume when the human rejoins.

## Adding a New Game
See [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md) and the starter templates in `server/src/games/_template/` and `client/src/games/_template/`.
