# Game Parlour

A real-time multiplayer tabletop game platform built with **React 18 + Vite + Tailwind CSS** on the client and **Node 20 + Express + Socket.IO** on the server.

## Games Included
- **Raja · Mantri · Chor · Sipahi** (`rmcs`) — 4-player classic Indian chit game of deduction and bluffing.
- **Tic-Tac-Toe** (`tictactoe`) — 2-player ink-on-parchment duel with alternating starters, win-line highlights, cumulative win counts, and rematch flow.
- **Dots & Boxes** (`dotsandboxes`) — 2–4 player territory game with host-selectable grid sizes (`5×5`, `6×6`, `7×7`, `8×8`), box-completion streaks, tie-aware match wins, and round rotation.

Tic-Tac-Toe and Dots & Boxes can be played against **computer opponents** (see [Playing with Bots](#playing-with-bots)).

---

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
Run all server unit tests (game engines, plugin registry contract, room/bot scheduler, Tic-Tac-Toe and Dots & Boxes bots, and RMCS regression):
```bash
npm test --prefix server
```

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
4. In **Tab 1** (host), click **Start Game**.
5. Play alternating turns (`X` then `O`). Verify:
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

### Testing Bots (1 Browser Tab)
1. Create a **Tic-Tac-Toe** or **Dots & Boxes** room.
2. In the lobby, pick a difficulty and click **🤖 Add Bot**. The bot takes a seat with a `BOT · <difficulty>` badge; click ✕ to remove it.
3. Click **Start Game**. On a bot's turn the banner shows "Bot … is thinking…" and it moves after ~1 second.
4. In Dots & Boxes, add 1–3 bots to fill the table; a bot that completes a box plays again.
5. Close the tab for <60s and reopen: the game resumes and bots continue without double moves. Use **Next Round** to rematch — bots stay seated.

---

## Playing with Bots
- **Who can add bots:** only the host, only in the lobby, only for games that support them (Tic-Tac-Toe, Dots & Boxes — not RMCS).
- **Seats:** bots count toward the minimum and maximum players. A room always needs at least one human; when the last human leaves, the room and its bots are deleted. Host never passes to a bot.
- **Difficulties:**

  | | Tic-Tac-Toe | Dots & Boxes |
  |---|---|---|
  | Easy | Random 70% of the time, otherwise wins/blocks | Takes any free box, otherwise random |
  | Medium | Wins, blocks, then center → corners → edges | Takes boxes, avoids 3rd sides, gives away the fewest when forced |
  | Hard | Perfect play (minimax) — never loses | Medium + chain strategy and double-cross (2 players) |
- **Fair play:** bots run only on the server, see only their own player view, and every move is validated exactly like a human's.
- **Disconnects:** if a human disconnects, the room pauses and bot turns pause with it; they resume when the human rejoins.

---

## Adding a New Game
See [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md) and the starter templates in `server/src/games/_template/` and `client/src/games/_template/`.
