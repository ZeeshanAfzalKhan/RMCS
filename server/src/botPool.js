import { Worker } from 'worker_threads';
import os from 'os';

/**
 * A small pool of bot worker threads (see botWorker.js). Created lazily on
 * first use; workers are unref'd so they never keep the process alive.
 *
 *   BOT_WORKERS=0   run bots on the main thread instead (no pool)
 *   BOT_WORKERS=n   pool size (default: min(2, CPUs - 1), at least 1)
 */
const JOB_TIMEOUT_MS = 5_000;

const configured = process.env.BOT_WORKERS;
export const POOL_SIZE =
  configured !== undefined && configured !== '' ? Math.max(0, Number(configured) || 0) : Math.max(1, Math.min(2, os.cpus().length - 1));

const workers = []; // { worker, pending: Map<id, {resolve, reject, timer}> }
let nextId = 1;

function spawn(slot) {
  const worker = new Worker(new URL('./botWorker.js', import.meta.url));
  worker.unref();
  const entry = { worker, pending: new Map() };

  worker.on('message', ({ id, action, error }) => {
    const job = entry.pending.get(id);
    if (!job) return;
    entry.pending.delete(id);
    clearTimeout(job.timer);
    if (error) job.reject(new Error(error));
    else job.resolve(action);
  });

  const fail = (err) => {
    for (const job of entry.pending.values()) {
      clearTimeout(job.timer);
      job.reject(err);
    }
    entry.pending.clear();
    if (workers[slot] === entry) workers[slot] = null; // respawn on next use
  };
  worker.on('error', fail);
  worker.on('exit', (code) => fail(new Error(`Bot worker exited (${code})`)));

  workers[slot] = entry;
  return entry;
}

/** Least-busy worker, spawning any missing ones. */
function pick() {
  let best = null;
  for (let i = 0; i < POOL_SIZE; i++) {
    const entry = workers[i] ?? spawn(i);
    if (!best || entry.pending.size < best.pending.size) best = entry;
  }
  return best;
}

/** Whether bots should be computed in workers. */
export function botPoolEnabled() {
  return POOL_SIZE > 0;
}

/**
 * Compute a bot move in a worker. Resolves to the action, or rejects on a
 * bot error, a worker crash, or a timeout.
 */
export function computeBotAction(gameId, view, botId, difficulty) {
  const entry = pick();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      entry.pending.delete(id);
      reject(new Error(`Bot move timed out after ${JOB_TIMEOUT_MS} ms`));
    }, JOB_TIMEOUT_MS);
    timer.unref?.();
    entry.pending.set(id, { resolve, reject, timer });
    entry.worker.postMessage({ id, gameId, view, botId, difficulty });
  });
}

/** Stop all workers (tests / shutdown). */
export async function closeBotPool() {
  await Promise.all(workers.filter(Boolean).map((e) => e.worker.terminate()));
  workers.length = 0;
}
