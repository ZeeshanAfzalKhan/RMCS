/**
 * Seeded randomness for game plugins.
 *
 * `handleAction` must be pure, so games that roll dice or shuffle mid-round keep
 * a uint32 `seed` in their (server-only) state and thread it through these
 * helpers: each call returns the value and the next seed to store. Never put
 * the seed in `viewFor` — anyone holding it could predict every future roll.
 *
 * Tests can make a round reproducible by overwriting `state.seed`.
 */

/** A fresh random seed for `init`. */
export function newSeed() {
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

/** One mulberry32 step: `{ value: [0, 1), seed }`. */
export function nextRandom(seed) {
  const next = ((seed >>> 0) + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next };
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
