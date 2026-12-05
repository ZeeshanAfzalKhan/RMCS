# Eleven New Tables: Implementation Plan

Each game is a plugin exactly like Tic-Tac-Toe, Dots & Boxes and Bingo: one server folder, one client folder, one registry line on each side (see [ADDING_A_GAME.md](ADDING_A_GAME.md)). Every game below:

- keeps a cumulative **match wins** `scores` Map across rounds, and rotates or alternates the starting player each round;
- has a pure `handleAction` (dice and shuffles use `server/src/games/shared/random.js`, with the seed kept in server-only state);
- returns only what that player may see from `viewFor` (hidden dice, ships, cards and seeds never leave the server);
- supports **bots** (`easy` / `medium` / `hard` unless stated) that decide only from their own view;
- ends a 2-player match when the opponent leaves; multiplayer games drop the leaver and continue while 2+ remain;
- uses the shared `GameFrame`, `PlayerChip`, `ResultModal`, `Scoreboard`, `BotThinking` and the parlour palette (lacquer, brass, peacock, `p1`–`p4`);
- has engine, plugin and bot tests under `server/src/tests/`.

| # | id | Game | Players | Lobby option | Bot difficulties |
|---|---|---|---|---|---|
| 1 | `fourinarow` | Drop Four | 2 | Board: 7×6 / 8×7 / 9×7 | easy, medium, hard |
| 2 | `gomoku` | Gomoku | 2 | Grid: 13×13 / 15×15 / 19×19 | easy, medium, hard |
| 3 | `reversi` | Reversi | 2 | none | easy, medium, hard |
| 4 | `checkers` | Checkers | 2 | none | easy, medium, hard |
| 5 | `mancala` | Mancala | 2 | Seeds per pit: 3 / 4 / 5 / 6 | easy, medium, hard |
| 6 | `pig` | Pig | 2–6 | Target: 50 / 100 | easy, medium, hard |
| 7 | `snakesladders` | Snakes & Ladders | 2–6 | Finish: exact roll / any roll | normal |
| 8 | `liarsdice` | Liar's Dice | 2–6 | Ones wild: yes / no | easy, medium, hard |
| 9 | `seabattle` | Sea Battle | 2 | none | easy, medium, hard |
| 10 | `memory` | Memory Match | 2–6 | Pairs: 8 / 12 / 18 | easy, medium, hard |
| 11 | `ludo` | Ludo | 2–4 | Tokens: 2 (quick) / 4 (classic) | easy, medium, hard |

---

## 1. Drop Four (`fourinarow`)
- **Rules.** Players drop discs into columns; a disc falls to the lowest free cell. Four in a row horizontally, vertically or diagonally wins. Full board is a draw.
- **State.** `cols`, `rows`, `board[rows*cols]` (player id or null), `turnPlayerId`, `colors {pid: 1|2}`, `winnerId`, `winLine` (4 indices), `isDraw`, `lastMove`.
- **Actions.** `drop { col }`. Errors: wrong turn, bad column, full column, game over.
- **View.** Everything is public.
- **Bots.** Easy: random, but takes an immediate win half the time. Medium: win, else block, else avoid moves that hand the opponent a win, prefer centre. Hard: negamax with alpha-beta (depth 6, time-boxed to ~150 ms) and a window-count heuristic.
- **UI.** Column hover preview with a ghost disc, disc drop animation, gold ring on the winning four.
- **Tests.** Win in all four directions, gravity, full column, draw, alternation of first player, bot takes wins and blocks.

## 2. Gomoku (`gomoku`)
- **Rules.** Free-style Gomoku: place a stone on any empty intersection; five or more in a row wins. Full board is a draw.
- **State.** `size`, `board[size*size]`, `turnPlayerId`, `stones {pid: 'black'|'white'}` (black moves first and alternates by round), `winLine`, `lastMove`, `isDraw`.
- **Actions.** `place { index }`.
- **Bots.** Easy: random near existing stones, takes a win if it sees one 50% of the time. Medium: pattern scoring (open fours, fours, open threes) for attack and defence. Hard: medium scoring plus a 2-ply look-ahead over the best candidates, always answers forced threats.
- **UI.** Wood-toned grid with star points, last-move dot, winning line highlighted; scales to 19×19 on phones.
- **Tests.** Five in each direction, six also wins, occupied cell, bot blocks an open four and completes its own.

## 3. Reversi (`reversi`)
- **Rules.** 8×8, standard start. A move must outflank at least one opposing line, which flips. A player with no legal move passes automatically; when neither can move the game ends and most discs wins.
- **State.** `board[64]` ('B'|'W'|null), `colors`, `turnPlayerId`, `lastMove`, `lastFlipped`, `passed` (who passed last), `counts`, `winnerId`, `isDraw`.
- **Actions.** `place { index }` (auto-pass handled inside the transition).
- **Bots.** Easy: random legal. Medium: positional weight table (corners high, X-squares low) + flips. Hard: alpha-beta depth 4 with mobility, corners and disc parity.
- **UI.** Green-felt board in brass frame, legal-move dots on your turn, flip animation, disc counts in the rail.
- **Tests.** Opening moves, flips in all 8 directions, illegal moves, auto-pass, game end with counts.

## 4. Checkers (`checkers`)
- **Rules.** English draughts on dark squares. Men move diagonally forward, kings both ways. Captures are mandatory; a capturing piece must keep jumping (one action per jump; state remembers the jumping piece). A man reaching the far row is crowned and the turn ends. You lose with no pieces or no legal moves. 40 moves each without a capture or crowning is a draw.
- **State.** `board[64]` ({ owner, king } or null), `colors`, `turnPlayerId`, `mustContinueFrom`, `quietPlies`, `lastMove`, `winnerId`, `isDraw`.
- **Actions.** `move { from, to }`.
- **View.** Public, plus `legalMoves` for the player to move (so the UI can highlight forced captures).
- **Bots.** Easy: random legal. Medium: greedy 2-ply (material, kings, advancement). Hard: alpha-beta depth 6 over whole turns (multi-jumps expanded), time-boxed.
- **UI.** Select a piece to see its targets, forced-capture glow, crowned kings, captured counts.
- **Tests.** Forced capture, multi-jump continuation, crowning ends turn, no-moves loss, draw counter.

## 5. Mancala (`mancala`)
- **Rules.** Kalah: 6 pits a side plus a store. Sow anticlockwise, skipping the opponent's store. Last seed in your store gives another turn. Last seed in an empty pit of yours captures it plus the opposite pit. When one side is empty, the other side's seeds go to their owner; most seeds wins.
- **State.** `pits[14]` (0–5 first player's pits, 6 store, 7–12 second player's, 13 store), `sides {pid: 0|1}`, `turnPlayerId`, `lastMove {pit, path, capture, extraTurn}`, `winnerId`, `isDraw`.
- **Actions.** `sow { pit }` (0–5 from the player's own perspective).
- **Bots.** Easy: random. Medium: prefers extra turns, then captures, then avoiding exposure. Hard: alpha-beta depth 7 on store difference.
- **UI.** Carved wooden board, seed counts and pebble clusters, your row always at the bottom, sowing path highlighted.
- **Tests.** Sowing, skipping the opponent's store, extra turn, capture, end sweep, invalid empty pit.

## 6. Pig (`pig`)
- **Rules.** On your turn roll a die as often as you like. A 1 loses the turn's points and ends the turn; any other number adds to the turn total. **Hold** banks the turn total. First to the target wins.
- **State.** `seed` (server-only), `totals`, `turnTotal`, `turnPlayerId`/`turnIndex`, `lastRoll`, `rolls` (this turn), `history`, `target`, `winnerId`.
- **Actions.** `roll`, `hold` (hold with 0 is rejected).
- **Bots.** Easy: holds at a random 8–15. Medium: holds at 20 or on reaching the target. Hard: holds at 20 adjusted by the score gap, keeps rolling when the leader is close to winning.
- **UI.** Big die with roll animation, turn total, each player's banked total as a progress bar to the target, last turn log.
- **Tests.** Deterministic rolls with a fixed seed, bust on 1, hold banks, win at target, seed never in the view.

## 7. Snakes & Ladders (`snakesladders`)
- **Rules.** 10×10 board numbered boustrophedon. Roll and move; ladders climb, snakes slide. A 6 rolls again (three 6s in a row forfeit the turn). Lobby option: exact roll needed to land on 100, or any roll finishes.
- **State.** `seed`, `positions`, `turnIndex`, `lastRoll {playerId, value, from, to, via}`, `sixes`, `exactFinish`, `winnerId`.
- **Actions.** `roll`.
- **Bots.** One difficulty (`normal`), since there are no decisions: it just rolls.
- **UI.** Illustrated board drawn in SVG (snakes as curves, ladders as rails), coloured pawns, last move trail.
- **Tests.** Snake and ladder jumps, exact finish bounce/stay, roll-again on 6, triple-six forfeit, rotation.

## 8. Liar's Dice (`liarsdice`)
- **Rules.** Everyone rolls 5 hidden dice. In turn, raise the bid (more dice of any face, or the same quantity of a higher face) or call **Liar**. On a call all dice are shown: if the bid holds the caller loses a die, otherwise the bidder does. The loser opens the next hand (or the next player if they are out). Last player with dice wins. Option: ones are wild (count as any face; bids on faces 2–6 only).
- **State.** `seed`, `dice {pid: number[]}`, `diceCount`, `order`, `turnIndex`, `currentBid {playerId, quantity, face}`, `lastReveal {dice, bid, actual, loserId, callerId}`, `hand`, `winnerId`.
- **Actions.** `bid { quantity, face }`, `call`.
- **View.** Only your own dice; everyone's die counts; all dice only in `lastReveal`.
- **Bots.** Easy: raises by one with a random face, calls when the bid exceeds half the dice. Medium: expected-count reasoning from its own dice. Hard: binomial probability of the current bid, calls below ~45%, otherwise bids the most likely raise and bluffs occasionally.
- **UI.** Your dice under a brass cup, bid picker (quantity stepper + face buttons), bid history, reveal panel showing the count.
- **Tests.** Bid ordering, wild counting, call resolution both ways, elimination, winner, other dice never in the view.

## 9. Sea Battle (`seabattle`)
- **Rules.** 10×10 grids. Fleet: 5, 4, 3, 3, 2. Each player places ships secretly (no overlap, straight, inside the grid, may touch). Then players alternate firing one shot; sinking every ship wins.
- **State.** `phase` SETUP → PLAYING → RESULT, `fleets {pid: ships[{cells, hits}]}`, `shots {pid: index[]}`, `turnPlayerId`, `lastShot`, `winnerId`.
- **Actions.** `place { ships: [{ row, col, length, horizontal }] }`, `fire { index }`.
- **View.** Your fleet and the shots against you; your shots on the enemy with hit/miss and sunk ships only; whole enemy fleet at RESULT.
- **Bots.** Random legal fleet. Easy: random shots. Medium: hunt/target (random until a hit, then neighbours and along the line). Hard: probability-density targeting with parity.
- **UI.** Placement with rotate, random fleet and drag-free tap placement; in play, "Enemy waters" target grid plus a small "Your fleet" grid.
- **Tests.** Placement validation, hits/misses/sinks, repeat shot rejected, win, fleets never leak.

## 10. Memory Match (`memory`)
- **Rules.** Cards face down in a grid of pairs. Flip two: a match keeps the pair and you go again; a mismatch stays visible until the next flip and the turn passes. Most pairs wins (ties shared).
- **State.** `seed`, `cards[]` (face ids, server-only until revealed), `matched {index: pid}`, `flipped` (0–2 indices this turn), `mismatch` (pair shown until next flip), `pairs`, `turnIndex`, `seen` (public log of revealed faces, used by bots), `winners`.
- **Actions.** `flip { index }`.
- **View.** Faces only for matched, currently flipped and mismatch cards; `seen` (what has been shown face-up; not drawn by the UI).
- **Bots.** Easy remembers the last 2 reveals, medium the last 10, hard everything; all take a known pair when they remember one.
- **UI.** Parlour motif cards (lamp, elephant, peacock, lotus, mango…) with a flip animation, pair counts in the rail.
- **Tests.** Match keeps turn, mismatch passes turn, hidden faces never leak, end and shared win, bot takes known pairs.

## 11. Ludo (`ludo`)
- **Rules.** 2–4 players on the classic cross-shaped board (52-square loop, a 5-square home column per colour, then home). Roll a die; a 6 is needed to bring a token out of base onto your start square. Move one token by the roll. Landing on an opponent's token on a non-safe square sends it back to base. The 4 start squares and 4 star squares are safe. A 6, a capture or bringing a token home earns another roll; three 6s in a row forfeit the turn. Tokens need the exact roll to reach home. First to bring all tokens home wins. Lobby option: 2 tokens each (quick) or 4 (classic).
- **State.** `seed` (server-only), `colors {pid: 0–3}` (seats spread across the board for 2 players), `tokens {pid: progress[]}` where -1 = base, 0–50 = loop squares relative to own start, 51–55 = home column, 56 = home; `turnIndex`, `phase` ROLL → MOVE, `dice` (current roll), `movable` (token indices legal for this roll), `sixes`, `lastEvent {playerId, roll, token, from, to, captured, bonus}`, public `log`, `winners`.
- **Actions.** `roll` (ROLL phase), `move { token }` (MOVE phase, token must be in `movable`). With no legal move the turn passes automatically after the roll; with exactly one legal move the client may still ask, so the server keeps it explicit (bots and humans both send `move`).
- **View.** Everything is public except the seed.
- **Bots.** Easy: random legal token. Medium: priorities capture → reach home → leave base → move to safety → advance the furthest token. Hard: scores each move by progress, captures, safety and how many opponent tokens could hit the landing square next turn (1–6 squares behind it), and protects tokens that are under threat.
- **UI.** SVG cross board with the four coloured bases and home columns (p1–p4 colours), star and start squares marked, tokens stacked with a count when sharing a square, movable tokens pulse on your turn (tap to move), big die + Roll button, last move highlighted.
- **Tests.** Leaving base only on 6, track wrap into home column, exact finish, capture and safe squares, bonus rolls, triple six forfeit, auto-pass with no moves, win, seed never in the view.

---

## Integration and verification
1. Register all eleven in `server/src/games/index.js` and `client/src/games/registry.js`.
2. Add a brass line drawing per game to `client/src/components/GameArt.jsx`.
3. Lobby: options can label their choices with `choiceLabels` (e.g. `{ true: 'Exact roll' }`).
4. `npm test --prefix server` (registry contract also checks each bot's opening move) and `npm run build --prefix client`.
5. Browser pass in Chrome: hub shows 14 games; for each game create a room, add bots, start, play to a result, check the result sheet, Next Round, and check a phone-sized viewport.
6. README: rules, manual-testing steps and the bot table for the new games.
