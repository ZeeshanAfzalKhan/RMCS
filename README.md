# Raja · Mantri · Chor · Sipahi 🎴

A real-time multiplayer online version of the classic Indian 4-player chit game, built with **React 18 + Vite + Tailwind CSS** (frontend) and **Node.js + Express + Socket.IO 4** (backend).

---

## Project Structure

```
RMCS/
├── package.json              ← Root (concurrently dev runner)
├── .gitignore
├── README.md
├── server/
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── index.js          ← Express + Socket.IO bootstrap
│       ├── roomManager.js    ← Room/player CRUD and state mutations
│       ├── gameEngine.js     ← Pure functions: shuffle, scoring, transitions
│       ├── socketHandlers.js ← All socket event handlers
│       ├── utils.js          ← Validation, HTML escaping, code generation
│       └── tests/
│           └── gameEngine.test.js
└── client/
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── index.html
    ├── .env.example
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── index.css
        ├── context/
        │   └── SocketContext.jsx
        ├── hooks/
        │   └── useGameState.js
        └── components/
            ├── Home.jsx
            ├── Lobby.jsx
            ├── GameTable.jsx
            ├── ChitCard.jsx
            ├── StatusBar.jsx
            ├── SipahiPicker.jsx
            ├── RoundResult.jsx
            ├── Scoreboard.jsx
            ├── DisconnectBanner.jsx
            ├── HostChangedBanner.jsx
            └── Toast.jsx
```

---

## Prerequisites

- **Node.js 20+** — check with `node -v`
- **npm 10+** — check with `npm -v`

---

## Setup & Run

### Option A — Root convenience scripts (recommended)

```bash
# 1. Install root devDependency (concurrently)
cd RMCS
npm install

# 2. Install server + client deps
npm run install:all

# 3. Start both server and client
npm run dev
```

The server starts on **http://localhost:3001** and the client on **http://localhost:5173**.

### Option B — Run each folder separately

```bash
# Terminal 1 — Server
cd RMCS/server
npm install
npm run dev

# Terminal 2 — Client
cd RMCS/client
npm install
npm run dev
```

---

## Testing with 4 Browser Tabs

1. Open **4 separate browser tabs** all at `http://localhost:5173`.
2. **Tab 1**: Enter a name → click **Create Room** → note the 4-letter room code.
3. **Tabs 2, 3, 4**: Enter a name → click **Join Room** → paste the room code → Join.
4. Once all 4 are in the lobby, the **host** (Tab 1) sees **Start Game** become active — click it.
5. Each tab secretly taps their own chit. After all 4 have tapped, the game moves automatically to **Guessing**.
6. The Sipahi tab gets two clickable buttons to guess who the Chor is.
7. The result modal shows roles, outcome text, and updated scores. The host clicks **Next Round** to continue.

> **Tip:** Use different browser profiles or one normal + multiple incognito windows to simulate independent players.

---

## Running Unit Tests

```bash
cd RMCS/server
npm test
```

Tests cover:
- `shuffleRoles` — returns 4 unique roles, is non-deterministic
- `assignRoles` — one role per player
- `computeScores` — correct guess and wrong guess scoring
- `applyDeltas` — cumulative score arithmetic

---

## Environment Variables

### server/.env

| Variable        | Default                 | Description                   |
|-----------------|-------------------------|-------------------------------|
| `PORT`          | `3001`                  | HTTP + WebSocket port         |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS allowed origin           |

### client/.env

| Variable           | Default                 | Description          |
|--------------------|-------------------------|----------------------|
| `VITE_SERVER_URL`  | `http://localhost:3001` | Socket.IO server URL |

---

## Game Rules Summary

| Role    | Points                       | Revealed when?          |
|---------|------------------------------|-------------------------|
| Raja    | 1,000 always                 | After all players viewed |
| Mantri  | 800 always                   | Round end               |
| Sipahi  | 500 if correct guess, else 0 | After all players viewed |
| Chor    | 500 if Sipahi wrong, else 0  | Round end               |

- Sipahi picks one of the **two hidden** players (Mantri or Chor).
- Scores accumulate across unlimited rounds.
- Host can call "Next Round" after each result.

---

## Socket Event Contract

### Client → Server (all use acknowledgement callbacks `{ ok, error? }`)

| Event           | Payload                            |
|-----------------|------------------------------------|
| `room:create`   | `{ name, playerId? }`              |
| `room:join`     | `{ name, roomCode, playerId? }`    |
| `room:rejoin`   | `{ roomCode, playerId }`           |
| `game:start`    | (none)                             |
| `chit:viewed`   | (none)                             |
| `sipahi:guess`  | `{ targetId }`                     |
| `round:next`    | (none)                             |
| `room:leave`    | (none)                             |

### Server → Client

| Event                  | Payload                                        |
|------------------------|------------------------------------------------|
| `room:state`           | Public room snapshot (no roles)                |
| `chit:yours`           | `{ role }` — sent only to that player's socket |
| `round:reveal-public`  | `{ rajaId, sipahiId }`                         |
| `round:result`         | `{ roles, outcome, scores, deltas }`           |
| `player:disconnected`  | `{ playerId, name, gracePeriodMs }`            |
| `player:reconnected`   | `{ playerId, name }`                           |
| `host:changed`         | `{ playerId, name }`                           |
| `error`                | `{ code, message }`                            |

---

## Design Decisions

**Server as sole source of truth** — Roles are never broadcast to any client before the RESULT phase. Each player receives only their own role via `io.to(socket.id)`, preventing cheating.

**Fisher-Yates with `crypto.randomInt`** — Cryptographically uniform shuffle; avoids Math.random's bias.

**Single game-state reducer on client** — All state flows through one `useReducer`, making transitions explicit and easy to reason about.

**Reconnect with UUID in localStorage** — 60-second grace period; the server pauses the round and waits rather than penalising network blips. The UUID is stable across page reloads.

**Parchment theme via pure CSS/Tailwind** — No external image assets needed; textures are CSS gradients, keeping the bundle small.

**Unambiguous room codes** — Characters 0, O, 1, I are excluded to prevent transcription errors when sharing codes verbally.

**No prop drilling beyond 2 levels** — `game` object (from `useGameState`) is passed one level to page-level components; they pass only what child components need.

---

## Known Limitations

- **In-memory only** — Restarting the server loses all rooms and scores. For persistence, add Redis or a database.
- **No auth** — Anyone who knows a playerId can rejoin as that player. Acceptable for a local/trusted-friends game.
- **Single server process** — No horizontal scaling; fine for small friend groups. Add sticky sessions + Redis adapter for multi-instance.
- **No spectator mode** — Only the 4 active players can view the game state.
- **60-second timeout is not persisted** — If the server restarts during the grace period, the timer is lost.
- **Google Fonts require internet** — The fonts load from fonts.googleapis.com; without internet the game falls back to Georgia/serif, which still looks decent.
