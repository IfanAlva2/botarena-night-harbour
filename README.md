# BotArena — Night Harbour Duel Arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/IfanAlva2/botarena-night-harbour/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/IfanAlva2/botarena-night-harbour/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete, offline browser app where autonomous bot strategies compete in
replayable sealed-bid delivery duels. Two crane bots work a night harbour:
every delivery order is a container, both bots seal a bid, the envelopes open
together at the control tower, and the winner's ship deck fills with the load.

## How to open

No build step and no network request. Serve the `game/` folder with any
static file server and open it in desktop Chrome:

```sh
node serve.ts
# then open http://localhost:8080
```

`serve.ts` is a tiny Node standard-library server for local use. Any other
static server pointed at `game/` works the same.

To produce the submission output (`game/`, `screenshots/`, `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each order needs 1–5 capacity
  units and pays at most 8–28 points (its price ceiling).
- Each bot starts each leg with **24 capacity units**.
- On every order both bots see the order size, the ceiling and their own
  remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is **above the bot's cost** (3 points per
  capacity unit), **not above the ceiling**, and the bot has enough capacity.
- The **lowest valid bid wins**. Equal bids go to **seat 0** (fixed seat
  priority, shown in the scene and in every replay reason).
- The winner spends the capacity and earns **bid − cost**. An order with no
  valid bid is won by nobody.
- The same 30 orders are played **twice with seats swapped**; capacity resets
  to 24 for leg 2. The higher total score wins; equal totals are a draw.
- **Determinism:** the same seed and the same two bots always produce exactly
  the same duel log. The seed and a short hash of the log are shown large in
  the Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by
   order with both bids, the winner, capacity left (deck slots filling) and
   running score visible; play, pause, step forward and back.
2. **Replay** — open any finished duel from its seed and step through every
   order; the harbour log table shows why each order was won or lost,
   including seat-0 tie-breaks, passes and invalid bids. Click a row to jump.
3. **Leaderboard** — round-robin of all built-in bots over eight seeds
   (each pair, both seat orders), with wins, draws, losses, league points
   (3 per win, 1 per draw) and average score.
4. **Version comparison** — run bot version X and version Y against the same
   three opponents (chosen so neither version faces itself) on the same four
   seeds, see the score difference and the list of orders where the result
   changed, side by side.
5. **Developer** — the bot interface, a paste-a-bot panel that enters your
   bot config into an exhibition league against every built-in bot, plus JSON
   export and import of a full duel log. Import replays seed + bots and rejects any log whose version,
   orders, rows, totals, winner or hash do not match.

## Bot interface

A bot is a JavaScript object with a `bid(state)` function. It receives only
what that bot may see — never the rival's bid — and returns an integer bid or
`null` to pass:

```js
const myBot = {
  id: 'mybot', name: 'My Bot', // version: 'v2' (optional, shown after the name)
  role: 'What this strategy does.',
  bid(state) {
    // state = { seed, leg, orderIndex, ordersLeft,
    //           size, ceiling, capacity, score, seat }
    const floor = 3 * state.size + 1;      // cost is 3 per unit
    if (state.capacity < state.size) return null;
    if (floor > state.ceiling) return null; // no valid bid exists
    return Math.min(state.ceiling, floor + 2);
  }
};
```

## Paste a bot (no code changes)

On the Developer screen, paste a bot config as JSON —
`{ "name": "HarbourFox", "margin": 5, "minProfit": 3 }` — and press
**Enter exhibition league**. `margin` is the points it bids above cost
(3/unit); it passes when profit would fall below `minProfit`. It faces every
built-in bot on eight seeds, both seat orders, and reports W/D/L, league
points and average score. Config only: pasted code is never evaluated.

## How to add a bot

Add the object to the `BOTS` array in `game/engine.js`. It immediately joins
the Arena and Replay selectors, the round-robin leaderboard, the version
comparison and the developer page. Keep it deterministic: derive any
randomness from `state.seed`, `state.leg` and `state.orderIndex` (see
Dicey), never from `Math.random()` or the clock, or replays will drift.

Built-in bots: **Sprint** (volume), **Marge** (margin), **Taktik v1**
(adaptive), **Taktik v2** (retuned adaptive), **Dicey** (seeded
pseudo-random) and **Kapten** (steady mid bids).

## Files

- `game/index.html` — page shell for the five screens.
- `game/engine.js` — deterministic engine: bots, duel, leaderboard, version
  comparison, duel-log export/import with hash verification.
- `game/app.js` — harbour scene rendering and screen wiring.
- `game/style.css` — night harbour theme.
- `main.ts` — Node 22 entry that writes `game/`, `screenshots/` and
  `dossier.json` to `/output` using the vendored make.fun library.
- `vendor/makefun-game.ts` — make.fun dossier library, unchanged.
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-version.

## License

MIT — see `LICENSE`.
