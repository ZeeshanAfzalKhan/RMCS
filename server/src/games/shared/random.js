import { createHash, randomBytes } from 'crypto';

/**
 * Seeded randomness for game plugins.
 *
 * `handleAction` must be pure, so games that roll dice or shuffle mid-round keep
 * a `seed` in their (server-only) state and thread it through these helpers:
 * each call returns the value and the next seed to store. Never put the seed
 * in `viewFor` — anyone holding it could predict every future roll.
 *
 * The generator is a SHA-256 hash chain over a 256-bit secret seed. Revealed
 * values (dice shown at a Liar's Dice reveal, flipped Memory cards) can't be
 * used to recover the seed, unlike a small-state PRNG such as mulberry32
 * whose 2^32 seeds can be brute-forced from a handful of outputs.
 *
 * Tests can make a round reproducible by overwriting `state.seed` with any
 * number or string.
 */

/** A fresh, unguessable seed for `init` (64 hex chars). */
export function newSeed() {
  return randomBytes(32).toString('hex');
}

const hash = (tag, seed) => createHash('sha256').update(`${tag}:${seed}`).digest();

/** One step: `{ value: [0, 1), seed }`. */
export function nextRandom(seed) {
  const value = hash('v', seed).readUIntBE(0, 6) / 2 ** 48;
  return { value, seed: hash('n', seed).toString('hex') };
}

/** Integer in [0, n): `{ value, seed }`. */
export function randomInt(seed, n) {
  const r = nextRandom(seed);
  return { value: Math.floor(r.value * n), seed: r.seed };
}

/** A die roll in [1, sides]: `{ value, seed }`. */
export function rollDie(seed, sides = 6) {
  const r = randomInt(seed, sides);
  return { value: r.value + 1, seed: r.seed };
}

/** `count` dice: `{ values: number[], seed }`. */
export function rollDice(seed, count, sides = 6) {
  const values = [];
  let s = seed;
  for (let i = 0; i < count; i++) {
    const r = rollDie(s, sides);
    values.push(r.value);
    s = r.seed;
  }
  return { values, seed: s };
}

/** Fisher–Yates shuffle of a copy: `{ values, seed }`. */
export function shuffle(items, seed) {
  const values = [...items];
  let s = seed;
  for (let i = values.length - 1; i > 0; i--) {
    const r = randomInt(s, i + 1);
    s = r.seed;
    [values[i], values[r.value]] = [values[r.value], values[i]];
  }
  return { values, seed: s };
}
