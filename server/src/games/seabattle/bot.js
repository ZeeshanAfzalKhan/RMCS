import { SIZE, CELL_COUNT, FLEET_LENGTHS, randomFleet, neighbours, shipCells } from './engine.js';

/**
 * Sea Battle bot. Pure: works only from its own view (its shots with hit/miss
 * and the enemy ships it has already sunk). It never sees the enemy fleet.
 *
 *   set-up  – every difficulty places a random legal fleet
 *   easy    – fires at a random untried cell
 *   medium  – hunt/target: random cells until a hit, then the neighbours of
 *             unfinished hits, following the line once two hits line up
 *   hard    – probability density: counts every way the remaining ships could
 *             still lie, weights layouts through unfinished hits steeply, and
 *             hunts on a checkerboard while it has nothing to chase
 */

const pick = (items, rng) => items[Math.floor(rng() * items.length)];

function pickBest(cells, scoreOf, rng) {
  let best = -Infinity;
  let bestCells = [];
  for (const cell of cells) {
    const s = scoreOf(cell);
    if (s > best) {
      best = s;
      bestCells = [cell];
    } else if (s === best) bestCells.push(cell);
  }
  return pick(bestCells, rng);
}

/** What the bot knows about the enemy grid, from its view only. */
function readBoard(view) {
  const tried = new Set();
  const hits = new Set();
  for (const { index, hit } of view.myShots ?? []) {
    tried.add(index);
    if (hit) hits.add(index);
  }
  const sunkCells = new Set((view.enemySunk ?? []).flatMap((s) => s.cells));
  // Hits not yet explained by a sunk ship: the ship there is still afloat.
  const openHits = [...hits].filter((c) => !sunkCells.has(c));
  const untried = [];
  for (let i = 0; i < CELL_COUNT; i++) if (!tried.has(i)) untried.push(i);

  const remaining = [...FLEET_LENGTHS];
  for (const s of view.enemySunk ?? []) {
    const k = remaining.indexOf(s.length);
    if (k !== -1) remaining.splice(k, 1);
  }
  return { tried, hits, sunkCells, openHits, untried, remaining };
}

function mediumShot(board, rng) {
  const { tried, openHits, untried } = board;
  if (openHits.length === 0) return pick(untried, rng);

  const open = new Set(openHits);
  const at = (r, c) => (r >= 0 && r < SIZE && c >= 0 && c < SIZE ? r * SIZE + c : -1);
  // Two or more unfinished hits in a row: extend that run at either end.
  const lineTargets = new Set();
  for (const h of openHits) {
    const r = Math.floor(h / SIZE);
    const c = h % SIZE;
    for (const [dr, dc] of [
      [0, 1],
      [1, 0],
    ]) {
      if (!open.has(at(r + dr, c + dc))) continue;
      let k = 1;
      while (open.has(at(r + dr * (k + 1), c + dc * (k + 1)))) k++;
      for (const end of [at(r - dr, c - dc), at(r + dr * (k + 1), c + dc * (k + 1))]) {
        if (end !== -1 && !tried.has(end)) lineTargets.add(end);
      }
    }
  }
  if (lineTargets.size) return pick([...lineTargets], rng);

  const around = new Set();
  for (const h of openHits) for (const n of neighbours(h)) if (!tried.has(n)) around.add(n);
  return around.size ? pick([...around], rng) : pick(untried, rng);
}

function hardShot(board, rng) {
  const { tried, hits, sunkCells, openHits, untried, remaining } = board;
  const open = new Set(openHits);
  const density = new Map();
  const targeting = openHits.length > 0;

  for (const length of remaining) {
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        for (const horizontal of [true, false]) {
          const cells = shipCells(row, col, length, horizontal);
          if (!cells) continue;
          // A ship can't cover a miss or a ship already sunk.
          if (cells.some((c) => sunkCells.has(c) || (tried.has(c) && !hits.has(c)))) continue;
          const covered = cells.reduce((n, c) => n + (open.has(c) ? 1 : 0), 0);
          if (targeting && covered === 0) continue;
          const weight = targeting ? 30 ** covered : 1;
          for (const c of cells) if (!tried.has(c)) density.set(c, (density.get(c) ?? 0) + weight);
        }
      }
    }
  }

  let candidates = untried.filter((c) => (density.get(c) ?? 0) > 0);
  if (candidates.length === 0) return pick(untried, rng);
  if (!targeting) {
    // Every ship spans at least two cells, so a checkerboard finds them all.
    const minLen = Math.min(...remaining);
    const parity = candidates.filter((c) => (Math.floor(c / SIZE) + (c % SIZE)) % minLen === 0);
    if (parity.length) candidates = parity;
  }
  return pickBest(candidates, (c) => density.get(c), rng);
}

/** Plugin hook: places during SETUP, fires on the bot's turn, otherwise null. */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view) return null;
  if (view.phase === 'SETUP') {
    if (view.myFleet) return null;
    return { type: 'place', payload: { ships: randomFleet(rng) } };
  }
  if (view.phase !== 'PLAYING' || view.turnPlayerId !== botId) return null;

  const board = readBoard(view);
  if (board.untried.length === 0) return null;
  let index;
  if (difficulty === 'easy') index = pick(board.untried, rng);
  else if (difficulty === 'hard') index = hardShot(board, rng);
  else index = mediumShot(board, rng);
  return index == null ? null : { type: 'fire', payload: { index } };
}
