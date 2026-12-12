// Maze generation and route-finding. A maze is a grid of cells; each cell keeps
// four wall flags in the order north, east, south, west. Generation carves a
// perfect maze, then braids a few extra loops so a wrong turn is a detour with
// choices, never a single forced corridor back.

export const DIRECTIONS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2, name: "north" },
  { dx: 1, dy: 0, wall: 1, opposite: 3, name: "east" },
  { dx: 0, dy: 1, wall: 2, opposite: 0, name: "south" },
  { dx: -1, dy: 0, wall: 3, opposite: 1, name: "west" },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function cellXY(maze, index) {
  return { x: index % maze.cols, y: Math.floor(index / maze.cols) };
}

export function generateMaze(cols, rows, random) {
  const cells = Array.from({ length: cols * rows }, (_, i) => ({
    x: i % cols,
    y: Math.floor(i / cols),
    walls: [true, true, true, true],
    visited: false,
  }));
  const maze = { cols, rows, cells };
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRECTIONS
      .map((dir) => ({ dir, next: neighbourCell(maze, current.x, current.y, dir) }))
      .filter(({ next }) => next && !next.visited);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = random.pick(options);
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  braidLoops(maze, random, Math.round(cols * rows * 0.07));
  for (const cell of cells) delete cell.visited;
  return maze;
}

function neighbourCell(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return null;
  return maze.cells[cellIndex(maze, nx, ny)];
}

function braidLoops(maze, random, count) {
  let opened = 0;
  let guard = count * 30;
  while (opened < count && guard-- > 0) {
    const cell = random.pick(maze.cells);
    const dir = random.pick(DIRECTIONS);
    const next = neighbourCell(maze, cell.x, cell.y, dir);
    if (!next || !cell.walls[dir.wall]) continue;
    // Prefer opening dead ends: they become loops instead of pure punishment.
    const degree = cell.walls.filter((w) => !w).length;
    if (degree > 1 && random.next() < 0.65) continue;
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    opened++;
  }
}

export function openNeighbours(maze, index) {
  const { x, y } = cellXY(maze, index);
  const cell = maze.cells[index];
  const result = [];
  for (const dir of DIRECTIONS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    result.push(cellIndex(maze, nx, ny));
  }
  return result;
}

export function distancesFrom(maze, start) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[start] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of openNeighbours(maze, current)) {
      if (dist[next] === -1) {
        dist[next] = dist[current] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

export function shortestPath(maze, start, goal) {
  if (start === goal) return [start];
  const previous = new Map([[start, -1]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of openNeighbours(maze, current)) {
      if (previous.has(next)) continue;
      previous.set(next, current);
      if (next === goal) {
        const path = [goal];
        let step = goal;
        while (previous.get(step) !== -1) {
          step = previous.get(step);
          path.push(step);
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return [];
}

export function farApartCells(maze, random, count, excluded) {
  const dist = distancesFrom(maze, 0);
  const candidates = maze.cells
    .map((_, i) => i)
    .filter((i) => !excluded.has(i) && dist[i] > maze.cols * 0.75)
    .sort((a, b) => dist[b] - dist[a]);
  const chosen = [];
  for (const candidate of candidates) {
    if (chosen.length >= count) break;
    const a = cellXY(maze, candidate);
    const spread = chosen.every((other) => {
      const b = cellXY(maze, other);
      return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) >= maze.cols * 0.5;
    });
    if (spread && random.next() < 0.8) chosen.push(candidate);
  }
  for (const candidate of candidates) {
    if (chosen.length >= count) break;
    if (!chosen.includes(candidate)) chosen.push(candidate);
  }
  return chosen;
}

export function deadEndCells(maze) {
  return maze.cells
    .map((cell, i) => ({ cell, i }))
    .filter(({ cell }) => cell.walls.filter((w) => !w).length === 1)
    .map(({ i }) => i);
}

export function crackedWallCandidates(maze, random, count) {
  // A cracked wall is a real wall the chisel can remove, opening a shortcut.
  // Interior walls only, so the outer border can never be broken out of.
  const found = [];
  let guard = count * 60;
  while (found.length < count && guard-- > 0) {
    const cell = random.pick(maze.cells);
    const dir = random.pick([DIRECTIONS[1], DIRECTIONS[2]]);
    const next = neighbourCell(maze, cell.x, cell.y, dir);
    if (!next || !cell.walls[dir.wall]) continue;
    const key = `${Math.min(cellIndex(maze, cell.x, cell.y), cellIndex(maze, next.x, next.y))}:${dir.wall}`;
    if (found.some((f) => f.key === key)) continue;
    found.push({
      key,
      a: cellIndex(maze, cell.x, cell.y),
      b: cellIndex(maze, next.x, next.y),
      wall: dir.wall,
      opposite: dir.opposite,
    });
  }
  return found;
}

export function breakCrackedWall(maze, cracked) {
  maze.cells[cracked.a].walls[cracked.wall] = false;
  maze.cells[cracked.b].walls[cracked.opposite] = false;
}
