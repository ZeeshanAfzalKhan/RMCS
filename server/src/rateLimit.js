/**
 * Token-bucket rate limiter. Each key (a socket id, an IP address…) gets
 * `capacity` tokens that refill at `refillPerSec`. `take(key)` spends one
 * and returns false when the bucket is empty.
 */
export function createLimiter({ capacity, refillPerSec, maxKeys = 50_000 }) {
  const buckets = new Map();

  function sweep(now) {
    // Full buckets carry no state worth keeping.
    for (const [key, b] of buckets) {
      if (b.tokens + ((now - b.at) / 1000) * refillPerSec >= capacity) buckets.delete(key);
    }
  }

  return {
    take(key, cost = 1, now = Date.now()) {
      let b = buckets.get(key);
      if (!b) {
        if (buckets.size >= maxKeys) sweep(now);
        b = { tokens: capacity, at: now };
        buckets.set(key, b);
      }
      b.tokens = Math.min(capacity, b.tokens + ((now - b.at) / 1000) * refillPerSec);
      b.at = now;
      if (b.tokens < cost) return false;
      b.tokens -= cost;
      return true;
    },
    /** True if `cost` tokens are available, without spending them. */
    has(key, cost = 1, now = Date.now()) {
      const b = buckets.get(key);
      if (!b) return true;
      return Math.min(capacity, b.tokens + ((now - b.at) / 1000) * refillPerSec) >= cost;
    },
    reset() {
      buckets.clear();
    },
    get size() {
      return buckets.size;
    },
  };
}

/** Client IP for a socket. Behind a reverse proxy set TRUST_PROXY=1. */
export function clientIp(socket) {
  if (process.env.TRUST_PROXY === '1') {
    const fwd = socket.handshake?.headers?.['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  }
  return socket.handshake?.address || 'unknown';
}

// ─── Limits used by the socket handlers ────────────────────────────
/** Any event, per socket: bursts of 40, ~15/s sustained (normal play is far below). */
export const eventLimiter = () => createLimiter({ capacity: 40, refillPerSec: 15 });
/** Room creation, per IP: 10 at once, then one every 30 s. */
export const createRoomLimiter = createLimiter({ capacity: 10, refillPerSec: 1 / 30 });
/**
 * Failed room:join / room:rejoin, per IP: 20 at once, then one every 3 s.
 * Room codes are short (32^4 ≈ 1M), so this is what stops guessing them.
 */
export const failedJoinLimiter = createLimiter({ capacity: 20, refillPerSec: 1 / 3 });

/** Chat messages, per player: 5 at once, then one every 2 s. */
export const chatLimiter = createLimiter({ capacity: 5, refillPerSec: 1 / 2 });

/** Hard cap on live rooms (memory safety). Override with MAX_ROOMS. */
export const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 2000;
