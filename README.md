# Game Parlour

A real-time multiplayer tabletop game platform built with **React 18 + Vite + Tailwind CSS** on the client and **Node 20 + Express + Socket.IO** on the server.

## Games Included
- **Raja · Mantri · Chor · Sipahi** (`rmcs`) — 4-player classic Indian chit game of deduction and bluffing.
- **Tic-Tac-Toe** (`tictactoe`) — 2-player ink-on-parchment duel with alternating starters, win-line highlights, cumulative win counts, and rematch flow.
- **Dots & Boxes** (`dotsandboxes`) — 2–4 player territory game with host-selectable grid sizes (`5×5`, `6×6`, `7×7`, `8×8`), box-completion streaks, tie-aware match wins, and round rotation.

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
- Server: `http://localhost:3001` (health check: `GET /health`)

### Environment Variables
- **Server (`server/.env`)**:
  - `PORT` (default `3001`)
  - `CLIENT_ORIGIN` (default `http://localhost:5173`)
- **Client (`client/.env`)**:
  - `VITE_SERVER_URL` (default `http://localhost:3001`)

---

## Running Tests
Run all server unit tests (Tic-Tac-Toe engine, plugin registry contract, and RMCS scoring regression):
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

---

## Adding a New Game
See [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md) and the starter templates in `server/src/games/_template/` and `client/src/games/_template/`.
