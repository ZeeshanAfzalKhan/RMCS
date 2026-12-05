export const SIZE = 10;
export const CELL_COUNT = SIZE * SIZE;

/** The fleet every player places, longest first. Two ships share length 3. */
export const FLEET = [
  { name: 'Flagship', length: 5 },
  { name: 'Frigate', length: 4 },
  { name: 'Corvette', length: 3 },
  { name: 'Submarine', length: 3 },
  { name: 'Patrol', length: 2 },
];

export const FLEET_LENGTHS = FLEET.map((s) => s.length);
export const FLEET_CELLS = FLEET_LENGTHS.reduce((a, b) => a + b, 0); // 17

export const isValidIndex = (i) => Number.isInteger(i) && i >= 0 && i < CELL_COUNT;

/** Cell indices covered by a ship, or null if it leaves the grid. */
export function shipCells(row, col, length, horizontal) {
  if (![row, col, length].every(Number.isInteger) || typeof horizontal !== 'boolean') return null;
  if (length < 1 || row < 0 || col < 0) return null;
  const endRow = horizontal ? row : row + length - 1;
  const endCol = horizontal ? col + length - 1 : col;
  if (endRow >= SIZE || endCol >= SIZE) return null;
  return Array.from({ length }, (_, k) => (horizontal ? row * SIZE + col + k : (row + k) * SIZE + col));
}

/**
 * Validate a placement payload: exactly the fleet's lengths, straight, in the
 * grid, no overlap (touching is fine). Returns `{ ships }` (named, with cells,
 * longest first) or `{ error }`.
 */
export function validateFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) {
    return { error: `Place exactly ${FLEET.length} ships.` };
  }
  const lengths = ships.map((s) => s?.length).sort((a, b) => b - a);
  if (lengths.some((l, i) => l !== FLEET_LENGTHS[i])) {
    return { error: `Your fleet must be ships of length ${FLEET_LENGTHS.join(', ')}.` };
  }

  const occupied = new Set();
  const placed = [];
  for (const s of ships) {
    const cells = shipCells(s.row, s.col, s.length, s.horizontal);
    if (!cells) return { error: 'Every ship must lie fully inside the 10×10 grid.' };
    for (const c of cells) {
      if (occupied.has(c)) return { error: 'Ships cannot overlap.' };
      occupied.add(c);
    }
    placed.push({ length: s.length, cells });
  }

  // Name ships in fleet order; equal lengths keep the order they were sent in.
  placed.sort((a, b) => b.length - a.length);
  return { ships: placed.map((s, i) => ({ name: FLEET[i].name, length: s.length, cells: s.cells })) };
}

/** A random legal fleet as a `place` payload, using an injectable rng. */
export function randomFleet(rng = Math.random) {
  for (;;) {
    const occupied = new Set();
    const ships = [];
    let ok = true;
    for (const length of FLEET_LENGTHS) {
      let placed = false;
      for (let attempt = 0; attempt < 200 && !placed; attempt++) {
        const horizontal = rng() < 0.5;
        const row = Math.floor(rng() * (horizontal ? SIZE : SIZE - length + 1));
        const col = Math.floor(rng() * (horizontal ? SIZE - length + 1 : SIZE));
        const cells = shipCells(row, col, length, horizontal);
        if (cells.some((c) => occupied.has(c))) continue;
        cells.forEach((c) => occupied.add(c));
        ships.push({ row, col, length, horizontal });
        placed = true;
      }
      if (!placed) {
        ok = false;
        break;
      }
    }
    if (ok) return ships;
  }
}

/** True once every cell of a ship is in the shot set. */
export const isSunk = (ship, shotSet) => ship.cells.every((c) => shotSet.has(c));

/** True once every ship of a fleet is sunk. */
export const fleetDestroyed = (fleet, shotSet) => !!fleet && fleet.every((s) => isSunk(s, shotSet));

/** Orthogonal neighbours of a cell index. */
export function neighbours(index) {
  const r = Math.floor(index / SIZE);
  const c = index % SIZE;
  const out = [];
  if (r > 0) out.push(index - SIZE);
  if (r < SIZE - 1) out.push(index + SIZE);
  if (c > 0) out.push(index - 1);
  if (c < SIZE - 1) out.push(index + 1);
  return out;
}

/** Starting player index for a 1-based round number: alternates each round. */
export function getStartingPlayerIndex(roundNumber, playerCount) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}
