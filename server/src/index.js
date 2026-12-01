import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { registerHandlers, armRestoredRooms } from './socketHandlers.js';
import { loadRoomsFromFile, saveRoomsToFile, serializeRooms } from './roomManager.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

app.get('/health', (_req, res) => res.json({ ok: true }));

const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN,
    methods: ['GET', 'POST'],
  },
});

// ─── Room persistence (survive restarts) ──────────────────────────
// ROOMS_FILE='' disables persistence.
const ROOMS_FILE =
  process.env.ROOMS_FILE ?? fileURLToPath(new URL('../data/rooms.json', import.meta.url));
const SNAPSHOT_INTERVAL_MS = 2_000;

if (ROOMS_FILE) {
  const restored = loadRoomsFromFile(ROOMS_FILE);
  armRestoredRooms(io, restored);
  if (restored.length) console.log(`[persist] Restored ${restored.length} room(s) from ${ROOMS_FILE}`);

  let lastSnapshot = null;
  const snapshot = () => {
    try {
      const json = serializeRooms();
      if (json === lastSnapshot) return;
      saveRoomsToFile(ROOMS_FILE, json);
      lastSnapshot = json;
    } catch (err) {
      console.error('[persist] Snapshot failed:', err.message);
    }
  };
  setInterval(snapshot, SNAPSHOT_INTERVAL_MS).unref();

  const shutdown = () => {
    snapshot();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

io.on('connection', (socket) => {
  console.log(`[+] Socket connected: ${socket.id}`);
  registerHandlers(io, socket);
  socket.on('disconnect', () => {
    console.log(`[-] Socket disconnected: ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Game Parlour server running on port ${PORT}`);
  console.log(`Accepting connections from: ${CLIENT_ORIGIN}`);
});
