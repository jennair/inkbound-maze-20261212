// Inkbound Maze game state and input. The maze, rendering and sound live in
// their own modules; this file owns the run: keys, portals, the chisel, the
// patrolling wisp, the ink-clock, score, and keyboard + mouse play.

import { createRandom } from "./random.js";
import {
  DIRECTIONS, breakCrackedWall, cellIndex, cellXY, crackedWallCandidates,
  deadEndCells, distancesFrom, farApartCells, generateMaze, openNeighbours, shortestPath,
} from "./maze.js";
import { createSoundKit } from "./audio.js";
import { drawBoard, drawMinimap } from "./render.js";

const $ = (id) => document.getElementById(id);
const board = $("board");
const boardCtx = board.getContext("2d");
const minimapCtx = $("minimap").getContext("2d");
const sound = createSoundKit();
const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");
const baseSeed = params.get("seed") || `run-${Date.now()}`;

const state = {
  mode: "ready",
  level: 1,
  score: 0,
  best: readBest(),
  maze: null,
  exit: 0,
  playerX: 0,
  playerY: 0,
  drawX: 0,
  drawY: 0,
  moving: false,
  keys: new Set(),
  keysHeld: 0,
  portals: [],
  chiselAt: null,
  hasChisel: false,
  cracked: [],
  explored: new Set(),
  trail: [],
  stampedDeadEnds: new Set(),
  deadEnds: new Set(),
  moves: 0,
  par: 0,
  hintsLeft: 3,
  hintPath: [],
  hintUntil: 0,
  timeLimit: 90,
  startedAt: 0,
  pausedAt: 0,
  penaltySeconds: 0,
  walkQueue: [],
  lastWalkAt: 0,
  portalReadyAt: 0,
  invulnerableUntil: 0,
  wisp: null,
  particles: [],
  simulating: false,
};

function readBest() {
  try {
    return Number(localStorage.getItem("inkbound-maze-best") || 0);
  } catch {
    return 0;
  }
}

function saveBest() {
  if (state.score <= state.best) return;
  state.best = state.score;
  try {
    localStorage.setItem("inkbound-maze-best", String(state.best));
  } catch {
    // Private browsing can refuse storage; the run itself is unaffected.
  }
}

function levelSize(level) {
  return Math.min(25, 11 + level * 2);
}

function newLevel(level, seedSuffix = "") {
  const size = levelSize(level);
  const random = createRandom(`${baseSeed}-level-${level}${seedSuffix}`);
  state.level = level;
  state.maze = generateMaze(size, size, random);
  state.exit = size * size - 1;
  const excluded = new Set([0, state.exit]);
  const keyCells = farApartCells(state.maze, random, 3, excluded);
  keyCells.forEach((i) => excluded.add(i));
  state.keys = new Set(keyCells);
  state.keysHeld = 0;
  state.portals = farApartCells(state.maze, random, 2, excluded);
  state.portals.forEach((i) => excluded.add(i));
  state.chiselAt = farApartCells(state.maze, random, 1, excluded)[0] ?? null;
  state.hasChisel = false;
  state.cracked = crackedWallCandidates(state.maze, random, 3);
  state.deadEnds = new Set(deadEndCells(state.maze));
  state.stampedDeadEnds = new Set();
  state.playerX = 0;
  state.playerY = 0;
  state.drawX = 0;
  state.drawY = 0;
  state.explored = new Set();
  state.trail = [0];
  state.moves = 0;
  state.hintsLeft = 3;
  state.hintPath = [];
  state.walkQueue = [];
  state.particles = [];
  state.penaltySeconds = 0;
  state.timeLimit = Math.round(size * size * 0.62);
  state.par = optimalRouteSteps(0, new Set(state.keys));
  state.startedAt = performance.now();
  state.wisp = makeWisp(random);
  revealAround(0);
  setMessage("Collect the 3 brass keys, then reach the golden gate.");
  updateHud();
}

function makeWisp(random) {
  const dist = distancesFrom(state.maze, 0);
  const far = dist.indexOf(Math.max(...dist));
  const distFar = distancesFrom(state.maze, far);
  const other = distFar.indexOf(Math.max(...distFar));
  const patrol = shortestPath(state.maze, far, other);
  if (patrol.length < 4) return null;
  const at = patrol[Math.floor(patrol.length / 2)];
  const { x, y } = cellXY(state.maze, at);
  return {
    patrol,
    step: Math.floor(patrol.length / 2),
    direction: random.next() < 0.5 ? 1 : -1,
    index: at,
    drawX: x,
    drawY: y,
    nextMoveAt: performance.now() + 700,
    intervalMs: Math.max(300, 540 - state.level * 28),
  };
}

function revealAround(index) {
  const before = state.explored.size;
  state.explored.add(index);
  for (const next of openNeighbours(state.maze, index)) state.explored.add(next);
  if (!state.simulating && state.explored.size > before) {
    state.score += (state.explored.size - before) * 2;
  }
}

function playerIndex() {
  return cellIndex(state.maze, state.playerX, state.playerY);
}

function elapsedSeconds(now = performance.now()) {
  if (state.mode === "ready") return 0;
  const end = state.mode === "paused" ? state.pausedAt : now;
  return Math.max(0, (end - state.startedAt) / 1000);
}

function remainingSeconds(now = performance.now()) {
  return state.timeLimit - elapsedSeconds(now) - state.penaltySeconds;
}

function formatTime(totalSeconds) {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function setMessage(text) {
  $("message").textContent = text;
}

// Par is the true optimal route: nearest-key order from the start, then the
// gate. The EXIT chip shows the same computation from where you stand now,
// through any keys still missing, so the distance left is always honest.
function optimalRouteSteps(from, keysLeft) {
  let steps = 0;
  let at = from;
  const remaining = new Set(keysLeft);
  while (remaining.size) {
    const dist = distancesFrom(state.maze, at);
    const target = [...remaining].sort((a, b) => dist[a] - dist[b])[0];
    steps += dist[target];
    at = target;
    remaining.delete(target);
  }
  steps += distancesFrom(state.maze, at)[state.exit];
  return steps;
}

function updateHud(now = performance.now()) {
  $("hud-level").textContent = state.level;
  $("hud-time").textContent = formatTime(remainingSeconds(now));
  $("hud-moves").textContent = state.moves;
  $("hud-keys").textContent = `${state.keysHeld}/3`;
  $("hud-score").textContent = state.score;
  $("hud-best").textContent = state.best;
  $("hud-size").textContent = `${state.maze.cols}×${state.maze.rows} maze`;
  const overPar = state.moves - state.par;
  $("hud-par").textContent = `par ${state.par}${state.moves ? ` · ${overPar > 0 ? "+" : ""}${overPar}` : ""}`;
  $("hud-exit-dist").textContent = optimalRouteSteps(playerIndex(), state.keys);
  $("hint-count").textContent = `×${state.hintsLeft} · −50`;
  const percent = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  $("map-percent").textContent = `${percent}%`;
  $("map-cells").textContent = `${state.explored.size}/${state.maze.cols * state.maze.rows} cells charted`;
  $("inv-keys").textContent = `${state.keysHeld}/3 · ${state.keysHeld >= 3 ? "EXIT unlocked!" : "unlocks EXIT"}`;
  $("inv-hints").textContent = `×${state.hintsLeft} · −50★ each`;
  $("inv-chisel").textContent = state.hasChisel ? "in hand · Space cracks a wall" : state.chiselAt !== null ? "hidden in the maze" : "spent";
  $("inv-cracked").textContent = `${state.cracked.length} breakable`;
  $("pace-note").textContent = state.moves <= state.par
    ? `On pace: ${state.moves}/${state.par} moves vs par. Beat par and the clock for the big score.`
    : `${state.moves - state.par} moves over par ${state.par} — shortcuts and portals claw it back.`;
  const remaining = Math.max(0, remainingSeconds(now));
  $("timebar").style.width = `${Math.min(100, (remaining / state.timeLimit) * 100)}%`;
  const keysItem = $("obj-keys");
  keysItem.innerHTML = `${state.keysHeld >= 3 ? "☑" : "☐"} Find 3 brass keys <span>(${state.keysHeld}/3)</span>`;
  keysItem.className = state.keysHeld >= 3 ? "done" : "";
  const gateItem = $("obj-gate");
  gateItem.textContent = `${state.keysHeld >= 3 ? "☑" : "☐"} Unlock the golden gate`;
  gateItem.className = state.keysHeld >= 3 ? "done" : "";
  const escapeItem = $("obj-escape");
  escapeItem.textContent = `${state.mode === "won" ? "☑" : "☐"} Escape before the ink-clock runs out`;
  escapeItem.className = state.mode === "won" ? "done" : "";
}

function burst(index, colors) {
  const cell = board.width / state.maze.cols;
  const { x, y } = cellXY(state.maze, index);
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const speed = 1.4 + (i % 5) * 0.55;
    state.particles.push({
      x: (x + 0.5) * cell,
      y: (y + 0.5) * cell,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.1,
      radius: 2 + (i % 4),
      life: 1,
      color: colors[i % colors.length],
    });
  }
}

function startRun() {
  if (state.mode !== "ready") return;
  state.mode = "playing";
  state.startedAt = performance.now();
  $("overlay").hidden = true;
  setMessage("The ink-clock is running — chart fast, chart well!");
}

function move(dx, dy) {
  if (state.mode === "ready") startRun();
  if (state.mode !== "playing") return false;
  const dir = DIRECTIONS.find((d) => d.dx === dx && d.dy === dy);
  const cell = state.maze.cells[playerIndex()];
  if (cell.walls[dir.wall]) {
    sound.bump();
    setMessage("A wall. The map remembers — try another corridor.");
    return false;
  }
  state.playerX += dx;
  state.playerY += dy;
  enterCell(playerIndex());
  return true;
}

function enterCell(index) {
  state.moves++;
  state.trail.push(index);
  revealAround(index);
  if (!state.simulating) sound.step();

  if (state.keys.has(index)) {
    state.keys.delete(index);
    state.keysHeld++;
    state.score += 150;
    burst(index, ["#f7c948", "#d99a16", "#fff3d6"]);
    if (state.keysHeld >= 3) {
      sound.unlock();
      setMessage("🔓 All 3 keys! The golden gate is open — run for the EXIT!");
    } else {
      sound.key();
      setMessage(`🗝 Brass key ${state.keysHeld}/3 (+150). ${3 - state.keysHeld} to go.`);
    }
  }

  if (state.chiselAt === index) {
    state.chiselAt = null;
    state.hasChisel = true;
    state.score += 60;
    burst(index, ["#b07a3f", "#f7c948", "#173f4a"]);
    setMessage("🔨 Chisel found! Press Space beside a cracked brown wall to break a shortcut.");
  }

  const portalAt = state.portals.indexOf(index);
  if (!state.simulating && portalAt !== -1 && performance.now() >= state.portalReadyAt) {
    const other = state.portals[1 - portalAt];
    const { x, y } = cellXY(state.maze, other);
    state.playerX = x;
    state.playerY = y;
    state.drawX = x;
    state.drawY = y;
    state.trail.push(other);
    revealAround(other);
    state.portalReadyAt = performance.now() + 1200;
    state.walkQueue = [];
    burst(other, ["#0e9594", "#7fe7dc", "#e6fffb"]);
    sound.portal();
    setMessage("🌀 Portal! The map just folded — check where you landed.");
    updateHud();
    return;
  }

  if (
    state.deadEnds.has(index) &&
    !state.stampedDeadEnds.has(index) &&
    index !== 0 &&
    index !== state.exit &&
    !state.keys.has(index)
  ) {
    state.stampedDeadEnds.add(index);
    state.penaltySeconds += 3;
    setMessage("✕ Dead end — an ink blot, and 3 seconds gone. Backtrack!");
  }

  if (index === state.exit) {
    if (state.keysHeld >= 3) winLevel();
    else setMessage(`🔒 The golden gate needs ${3 - state.keysHeld} more brass key${state.keysHeld === 2 ? "" : "s"}.`);
  }
  updateHud();
}

function winLevel() {
  state.mode = "won";
  state.walkQueue = [];
  const used = elapsedSeconds();
  const timeBonus = Math.max(0, Math.round(remainingSeconds())) * 5;
  const mapPercent = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  const gain = 300 + state.level * 100 + timeBonus;
  state.score += gain;
  saveBest();
  burst(state.exit, ["#f7c948", "#e4572e", "#0e9594", "#8e44ad"]);
  sound.win();
  showOverlay(
    `🎉 Level ${state.level} charted!`,
    "You escaped through the golden gate with the map inked behind you. The next maze is bigger, and its wisp is quicker.",
    [
      `⏱ ${formatTime(used)} used`,
      `👣 ${state.moves} moves`,
      `🗺 ${mapPercent}% charted`,
      `★ +${gain} points`,
    ],
    `▶ Level ${state.level + 1} — bigger maze`,
    () => {
      state.mode = "playing";
      $("overlay").hidden = true;
      newLevel(state.level + 1);
      state.startedAt = performance.now();
    },
  );
  updateHud();
}

function loseLevel() {
  state.mode = "lost";
  state.walkQueue = [];
  sound.lose();
  showOverlay(
    "🖋 The ink ran dry",
    "The ink-clock reached zero with the gate still ahead. Same maze, fresh ink — your keys and map reset, your score keeps a small scar.",
    [`👣 ${state.moves} moves`, `🗝 ${state.keysHeld}/3 keys`, `Score ${state.score}`],
    "↻ Retry this maze",
    () => {
      state.score = Math.max(0, state.score - 100);
      state.mode = "playing";
      $("overlay").hidden = true;
      newLevel(state.level);
      state.startedAt = performance.now();
    },
  );
}

let overlayAction = null;
function showOverlay(title, text, stats, buttonText, action) {
  $("overlay-title").textContent = title;
  $("overlay-text").textContent = text;
  $("overlay-stats").innerHTML = stats.map((s) => `<span>${s}</span>`).join("");
  $("overlay-button").textContent = buttonText;
  overlayAction = action;
  $("overlay").hidden = false;
}

function useHint(free = false) {
  if (state.mode === "ready") startRun();
  if (state.mode !== "playing") return;
  if (!free && state.hintsLeft <= 0) {
    setMessage("No hints left this level — trust your map.");
    return;
  }
  const from = playerIndex();
  const targets = state.keys.size ? [...state.keys] : [state.exit];
  const dist = distancesFrom(state.maze, from);
  const target = targets.sort((a, b) => dist[a] - dist[b])[0];
  state.hintPath = shortestPath(state.maze, from, target);
  state.hintUntil = performance.now() + 4500;
  if (!free) {
    state.hintsLeft--;
    state.score = Math.max(0, state.score - 50);
  }
  setMessage(state.keys.size ? "🧭 The coral trail leads to the nearest brass key." : "🧭 The coral trail leads to the golden gate.");
  updateHud();
}

function breakAdjacentCracked() {
  const here = playerIndex();
  const cracked = state.cracked.find((c) => c.a === here || c.b === here);
  if (!cracked) {
    setMessage("No cracked wall beside you. Look for the dashed brown walls.");
    return false;
  }
  if (!state.hasChisel) {
    setMessage("That wall is cracked — a chisel could break it. Find the 🔨 first.");
    sound.bump();
    return false;
  }
  breakCrackedWall(state.maze, cracked);
  state.cracked = state.cracked.filter((c) => c !== cracked);
  state.hasChisel = false;
  state.score += 40;
  burst(here, ["#b07a3f", "#8a5a2b", "#f3e3c0"]);
  sound.chisel();
  setMessage("🔨 Crack! A shortcut opens where the wall was weakest. (+40)");
  updateHud();
  return true;
}

function pathAvoiding(start, goal, blocked) {
  const previous = new Map([[start, -1]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current === goal) break;
    for (const next of openNeighbours(state.maze, current)) {
      if (previous.has(next) || (blocked.has(next) && next !== goal)) continue;
      previous.set(next, current);
      queue.push(next);
    }
  }
  if (!previous.has(goal)) return shortestPath(state.maze, start, goal);
  const path = [goal];
  let step = goal;
  while (previous.get(step) !== -1) {
    step = previous.get(step);
    path.push(step);
  }
  return path.reverse();
}

function walkTo(goal) {
  if (state.mode === "ready") startRun();
  if (state.mode !== "playing") return;
  const path = shortestPath(state.maze, playerIndex(), goal);
  if (path.length < 2) return;
  state.walkQueue = path.slice(1);
  setMessage("Walking your clicked route — any arrow key takes back control.");
}

function stepWalkQueue(now) {
  if (!state.walkQueue.length || now - state.lastWalkAt < 135) return;
  state.lastWalkAt = now;
  const next = state.walkQueue.shift();
  const target = cellXY(state.maze, next);
  const dx = target.x - state.playerX;
  const dy = target.y - state.playerY;
  if (Math.abs(dx) + Math.abs(dy) !== 1 || !move(dx, dy)) state.walkQueue = [];
}

function stepWisp(now) {
  const wisp = state.wisp;
  if (!wisp || state.mode !== "playing" || now < wisp.nextMoveAt) return;
  wisp.nextMoveAt = now + wisp.intervalMs;
  wisp.step += wisp.direction;
  if (wisp.step >= wisp.patrol.length - 1 || wisp.step <= 0) wisp.direction *= -1;
  wisp.step = Math.max(0, Math.min(wisp.patrol.length - 1, wisp.step));
  wisp.index = wisp.patrol[wisp.step];
  if (wisp.index === playerIndex() && now >= state.invulnerableUntil && !state.simulating) {
    state.invulnerableUntil = now + 2200;
    state.penaltySeconds += 5;
    state.score = Math.max(0, state.score - 75);
    burst(wisp.index, ["#8e44ad", "#ffd6ff", "#e4572e"]);
    sound.hurt();
    setMessage("👻 The wisp brushed you — 5 seconds and 75 points gone!");
    wisp.step = Math.max(0, Math.min(wisp.patrol.length - 1, wisp.step + wisp.direction * 4));
    wisp.index = wisp.patrol[wisp.step];
    updateHud(now);
  }
}

function togglePause() {
  if (state.mode === "playing") {
    state.mode = "paused";
    state.pausedAt = performance.now();
    $("btn-pause").textContent = "▶ Resume";
    setMessage("Paused. The ink-clock is holding its breath.");
  } else if (state.mode === "paused") {
    state.startedAt += performance.now() - state.pausedAt;
    state.mode = "playing";
    $("btn-pause").textContent = "⏸ Pause";
    setMessage("Back to charting!");
  }
}

function simulateRoute(fraction) {
  // Screenshot and playtest helper: walk a real route through the real move
  // rules, so a captured frame is a state the game itself can reach.
  state.simulating = true;
  state.mode = "playing";
  const blocked = new Set(state.portals);
  const route = [];
  let from = 0;
  const remainingKeys = new Set(state.keys);
  while (remainingKeys.size) {
    const dist = distancesFrom(state.maze, from);
    const target = [...remainingKeys].sort((a, b) => dist[a] - dist[b])[0];
    const leg = pathAvoiding(from, target, blocked);
    route.push(...leg.slice(1));
    from = target;
    remainingKeys.delete(target);
  }
  route.push(...pathAvoiding(from, state.exit, blocked).slice(1));
  const steps = Math.min(route.length, Math.floor(route.length * fraction));
  for (let i = 0; i < steps; i++) {
    const target = cellXY(state.maze, route[i]);
    state.playerX = target.x;
    state.playerY = target.y;
    enterCell(route[i]);
    if (state.mode !== "playing") break;
  }
  state.drawX = state.playerX;
  state.drawY = state.playerY;
  state.simulating = false;
  return route.length;
}

function setupShot() {
  // Screenshot states are deep-run states a real player reaches: a grown
  // maze, a banked score from earlier levels, par and costs on screen.
  const levelByShot = { cover: 7, hint: 5, win: 7, deep: 9 };
  const level = levelByShot[shotMode] || 7;
  state.score = (level - 1) * 1480 + 320;
  state.best = state.score + 2140;
  newLevel(level);
  state.mode = "playing";
  $("overlay").hidden = true;
  if (shotMode === "cover") {
    simulateRoute(0.58);
    state.startedAt = performance.now() - 96000;
    setMessage(state.keysHeld >= 3
      ? "🔓 All 3 keys! The golden gate is open — run for the EXIT!"
      : `🗝 Brass key ${state.keysHeld}/3 — the map is filling in behind you.`);
  } else if (shotMode === "hint") {
    simulateRoute(0.45);
    state.startedAt = performance.now() - 88000;
    useHint(true);
  } else if (shotMode === "win") {
    state.startedAt = performance.now() - 141000;
    simulateRoute(1);
    if (state.mode === "playing") winLevel();
  } else if (shotMode === "deep") {
    simulateRoute(0.42);
    state.startedAt = performance.now() - 118000;
    setMessage(`Level ${level}: a bigger maze, a quicker wisp, the same golden gate.`);
  }
  updateHud();
}

function frame(now) {
  if (state.mode === "playing") {
    stepWalkQueue(now);
    stepWisp(now);
    if (remainingSeconds(now) <= 0) loseLevel();
  }
  const dx = state.playerX - state.drawX;
  const dy = state.playerY - state.drawY;
  state.moving = Math.abs(dx) > 0.02 || Math.abs(dy) > 0.02;
  state.drawX += dx * 0.34;
  state.drawY += dy * 0.34;
  if (!state.moving) {
    state.drawX = state.playerX;
    state.drawY = state.playerY;
  }
  if (state.wisp) {
    const target = cellXY(state.maze, state.wisp.index);
    state.wisp.drawX += (target.x - state.wisp.drawX) * 0.18;
    state.wisp.drawY += (target.y - state.wisp.drawY) * 0.18;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const p of state.particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.09;
    p.life -= 0.022;
  }
  drawBoard(boardCtx, state, now);
  drawMinimap(minimapCtx, state);
  if (state.mode === "playing" || state.mode === "paused") updateHud(now);
  requestAnimationFrame(frame);
}

addEventListener("keydown", (event) => {
  const moves = {
    ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
    ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
    ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
    ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
  };
  if (moves[event.key]) {
    event.preventDefault();
    state.walkQueue = [];
    move(...moves[event.key]);
  } else if (event.key === " ") {
    event.preventDefault();
    if (state.mode === "ready") startRun();
    else breakAdjacentCracked();
  } else if (event.key === "p" || event.key === "P") {
    togglePause();
  } else if (event.key === "h" || event.key === "H") {
    useHint();
  }
});

board.addEventListener("pointerdown", (event) => {
  const rect = board.getBoundingClientRect();
  const cellSize = rect.width / state.maze.cols;
  const x = Math.floor((event.clientX - rect.left) / cellSize);
  const y = Math.floor((event.clientY - rect.top) / cellSize);
  if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return;
  const goal = cellIndex(state.maze, x, y);
  const dx = x - state.playerX;
  const dy = y - state.playerY;
  if (Math.abs(dx) + Math.abs(dy) === 1) {
    const dir = DIRECTIONS.find((d) => d.dx === dx && d.dy === dy);
    if (state.maze.cells[playerIndex()].walls[dir.wall]) {
      if (breakAdjacentCracked()) return;
    }
  }
  walkTo(goal);
});

$("overlay-button").addEventListener("click", () => {
  if (overlayAction) overlayAction();
  else startRun();
});
$("btn-hint").addEventListener("click", () => useHint());
$("btn-pause").addEventListener("click", togglePause);
$("btn-sound").addEventListener("click", () => {
  $("btn-sound").textContent = sound.toggle() ? "🔊 Sound on" : "🔇 Sound off";
});
$("btn-restart").addEventListener("click", () => {
  state.mode = "playing";
  $("overlay").hidden = true;
  newLevel(state.level, `-retry-${Date.now()}`);
  state.startedAt = performance.now();
  setMessage("A fresh maze, fresh ink. The gate is waiting.");
});

if (shotMode) {
  setupShot();
} else {
  newLevel(1);
  showOverlay(
    "✦ Inkbound Maze",
    "The maze starts dark: every step you take inks the map in behind you, and it stays lit. Find 3 brass keys, use portals and the chisel to change your route, dodge the wisp — the golden gate glows through the dark, but the ink-clock is running.",
    ["🗝 3 keys", "🌀 Portals", "🔨 Chisel", "👻 Wisp −5s", "✕ Dead end −3s"],
    "▶ Start charting",
    startRun,
  );
}
requestAnimationFrame(frame);

// Playtest hook: lets a headless check read the run without touching the DOM.
window.inkboundMaze = {
  snapshot() {
    return {
      mode: state.mode,
      level: state.level,
      size: state.maze.cols,
      moves: state.moves,
      keysHeld: state.keysHeld,
      explored: state.explored.size,
      cells: state.maze.cols * state.maze.rows,
      score: state.score,
      par: state.par,
      exitSteps: optimalRouteSteps(playerIndex(), state.keys),
      remaining: Math.round(remainingSeconds()),
    };
  },
};
