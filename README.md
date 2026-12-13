# Inkbound Maze

![Bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)
![Rank](https://make.fun/badge/best-maze-game-20261212-1200/jennair/inkbound-maze-20261212/rank.svg)
![Reward](https://make.fun/badge/best-maze-game-20261212-1200/jennair/inkbound-maze-20261212/reward.svg)

Inkbound Maze is a parchment cartography maze game, written for the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200) on [make.fun](https://make.fun).

Your map starts blank and fills with ink as you walk. The whole maze is on
screen, the golden EXIT gate is marked, and the side map inks in only where
you have explored. Find 3 brass keys to unlock the gate, then escape before
the ink-clock runs out. Every system is counted on screen: level and maze
size, time left, moves against par (the true optimal route through all
3 keys to the gate), keys, score and best, EXIT steps remaining, and cells
charted x/y with percent. A wrong-turn cost panel prices every mistake —
dead end −3s, wisp −5s and −75 points, hint −50 — and the tool inventory
shows counts and effects: keys, hint trails, chisel, portal pair and the
cracked walls still breakable.

## How it plays

- **Move** with arrow keys or WASD, or **click any corridor** and walk the
  route there. Space breaks a cracked wall once you hold the chisel, H asks
  for a hint, P pauses.
- **3 brass keys** unlock the golden gate. A hint draws a coral trail to the
  nearest key, or to the gate once you hold them all, for 50 points.
- **Tools change the route:** a portal pair folds the map, and the chisel
  breaks one dashed cracked wall into a shortcut.
- **Wrong turns cost:** a dead end stamps an ink blot and burns 3 seconds;
  the patrolling wisp burns 5 seconds and 75 points if it brushes you.
- **Levels grow for a reason:** each escape makes the maze bigger and the
  wisp quicker, while the ink-clock stays tight enough to matter.
- Synthesized WebAudio cues for steps, keys, portals, the chisel, the wisp
  and the win — no audio files, no network, no library.

## Layout

- `game/index.html` — the page: board, filling map, objective and tools.
- `game/styles.css` — the parchment look.
- `game/src/maze.js` — seeded maze generation, braided loops, route-finding.
- `game/src/render.js` — canvas drawing for the board and the filling map.
- `game/src/audio.js` — synthesized sound cues.
- `game/src/random.js` — deterministic seeded randomness.
- `game/src/main.js` — run state, input, timer, score and level flow.
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes the
  dossier with the kit's `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game: a mid-run cover, a hint
  trail, a level-clear screen and a deeper level.

Open `game/index.html` in a desktop browser, or serve the folder with any
static server. A seeded run can be replayed with `?seed=<text>`.

MIT licensed — see `LICENSE`.
