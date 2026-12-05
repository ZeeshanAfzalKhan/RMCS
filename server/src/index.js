import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { registerHandlers, armRestoredRooms } from './socketHandlers.js';
import { loadRoomsFromFile, saveRoomsToFile, saveRoomsToFileAsync, serializeRooms } from './roomManager.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

app.get('/health', (_req, res) => res.json({ ok: true }));

const httpServer = createServer(app);

const io = new Server(httpServer, {
  // Notice dead connections in ~15s instead of the 45s default, so the
  // "waiting for X" state starts promptly.
  pingInterval: 10_000,
  pingTimeout: 5_000,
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
  let writing = false;
  // Periodic: async so a big snapshot never stalls live games; skipped while
  // the previous write is still in flight or nothing changed.
  const snapshot = async () => {
    if (writing) return;
    try {
      const json = serializeRooms();
      if (json === lastSnapshot) return;
      writing = true;
      await saveRoomsToFileAsync(ROOMS_FILE, json);
      lastSnapshot = json;
    } catch (err) {
      console.error('[persist] Snapshot failed:', err.message);
    } finally {
      writing = false;
    }
  };
  setInterval(snapshot, SNAPSHOT_INTERVAL_MS).unref();

  const shutdown = () => {
    try {
      saveRoomsToFile(ROOMS_FILE); // sync: the process exits right after
    } catch (err) {
      console.error('[persist] Final snapshot failed:', err.message);
    }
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
