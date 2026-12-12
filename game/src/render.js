// Canvas rendering for the board and the filling map. The board always shows
// the whole maze so walls and the golden gate read at a glance; the map beside
// it starts as blank parchment and inks in only where the player has walked.

import { cellXY } from "./maze.js";

const INK = "#173f4a";
const CORAL = "#e4572e";
const GOLD = "#d99a16";
const TEAL = "#0e9594";

export function drawBoard(ctx, state, now) {
  const size = ctx.canvas.width;
  const cell = size / state.maze.cols;
  ctx.clearRect(0, 0, size, size);
  drawParchment(ctx, size, cell);
  drawExploredWash(ctx, state, cell);
  drawHintPath(ctx, state, cell, now);
  drawTrail(ctx, state, cell);
  drawExitGate(ctx, state, cell, now);
  drawPickups(ctx, state, cell, now);
  drawWalls(ctx, state, cell);
  drawCrackedWalls(ctx, state, cell);
  drawDeadEndStamps(ctx, state, cell);
  drawWisp(ctx, state, cell, now);
  drawParticles(ctx, state);
  drawPlayer(ctx, state, cell, now);
}

function drawParchment(ctx, size, cell) {
  const gradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.75);
  gradient.addColorStop(0, "#fdf3da");
  gradient.addColorStop(1, "#f0dcb4");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "rgba(23,63,74,0.13)";
  for (let x = cell / 2; x < size; x += cell) {
    for (let y = cell / 2; y < size; y += cell) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawExploredWash(ctx, state, cell) {
  ctx.fillStyle = "rgba(14,149,148,0.16)";
  for (const index of state.explored) {
    const { x, y } = cellXY(state.maze, index);
    ctx.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
  }
}

function drawHintPath(ctx, state, cell, now) {
  if (!state.hintPath.length || now > state.hintUntil) return;
  ctx.save();
  ctx.strokeStyle = CORAL;
  ctx.lineWidth = Math.max(3, cell * 0.11);
  ctx.setLineDash([cell * 0.22, cell * 0.18]);
  ctx.lineDashOffset = -now / 28;
  ctx.lineCap = "round";
  ctx.beginPath();
  state.hintPath.forEach((index, i) => {
    const { x, y } = cellXY(state.maze, index);
    const px = (x + 0.5) * cell;
    const py = (y + 0.5) * cell;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawTrail(ctx, state, cell) {
  if (state.trail.length < 2) return;
  ctx.save();
  ctx.strokeStyle = "rgba(23,63,74,0.5)";
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  state.trail.forEach((index, i) => {
    const { x, y } = cellXY(state.maze, index);
    const px = (x + 0.5) * cell;
    const py = (y + 0.5) * cell;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawExitGate(ctx, state, cell, now) {
  const { x, y } = cellXY(state.maze, state.exit);
  const px = x * cell;
  const py = y * cell;
  const unlocked = state.keysHeld >= 3;
  const pulse = 0.5 + 0.5 * Math.sin(now / 320);
  ctx.save();
  if (unlocked) {
    ctx.fillStyle = `rgba(217,154,22,${0.28 + pulse * 0.25})`;
    ctx.beginPath();
    ctx.arc(px + cell / 2, py + cell / 2, cell * (0.62 + pulse * 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = unlocked ? "#f7c948" : "#b8a888";
  ctx.strokeStyle = unlocked ? "#8a5a00" : "#6d6046";
  ctx.lineWidth = Math.max(2, cell * 0.07);
  const inset = cell * 0.14;
  ctx.beginPath();
  ctx.moveTo(px + inset, py + cell - inset);
  ctx.lineTo(px + inset, py + cell * 0.42);
  ctx.quadraticCurveTo(px + cell / 2, py + cell * 0.02, px + cell - inset, py + cell * 0.42);
  ctx.lineTo(px + cell - inset, py + cell - inset);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = unlocked ? "#5c3d00" : "#4a4030";
  ctx.font = `bold ${Math.max(11, cell * 0.34)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(unlocked ? "★" : "🔒", px + cell / 2, py + cell * 0.58);
  ctx.font = `bold ${Math.max(9, cell * 0.24)}px Georgia, serif`;
  ctx.fillStyle = unlocked ? "#8a5a00" : "#6d6046";
  ctx.fillText("EXIT", px + cell / 2, py + cell * 0.2);
  ctx.restore();
}

function drawPickups(ctx, state, cell, now) {
  for (const index of state.keys) drawBrassKey(ctx, state, index, cell, now);
  for (const index of state.portals) drawPortal(ctx, state, index, cell, now);
  if (state.chiselAt !== null) drawChisel(ctx, state, state.chiselAt, cell);
}

function drawBrassKey(ctx, state, index, cell, now) {
  const { x, y } = cellXY(state.maze, index);
  const cx = (x + 0.5) * cell;
  const cy = (y + 0.5) * cell + Math.sin(now / 380 + index) * cell * 0.045;
  const r = cell * 0.17;
  ctx.save();
  ctx.fillStyle = "rgba(217,154,22,0.25)";
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9a6a00";
  ctx.fillStyle = "#f7c948";
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.beginPath();
  ctx.arc(cx - r * 0.7, cy - r * 0.4, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + cell * 0.3, cy + cell * 0.24);
  ctx.moveTo(cx + cell * 0.19, cy + cell * 0.15);
  ctx.lineTo(cx + cell * 0.27, cy + cell * 0.05);
  ctx.moveTo(cx + cell * 0.28, cy + cell * 0.22);
  ctx.lineTo(cx + cell * 0.37, cy + cell * 0.12);
  ctx.stroke();
  ctx.restore();
}

function drawPortal(ctx, state, index, cell, now) {
  const { x, y } = cellXY(state.maze, index);
  const cx = (x + 0.5) * cell;
  const cy = (y + 0.5) * cell;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(now / 650);
  for (let ring = 0; ring < 3; ring++) {
    ctx.strokeStyle = ring % 2 ? TEAL : "#7fe7dc";
    ctx.lineWidth = Math.max(2.5, cell * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, cell * (0.36 - ring * 0.1), ring * 1.1, ring * 1.1 + Math.PI * 1.35);
    ctx.stroke();
  }
  ctx.fillStyle = "#e6fffb";
  ctx.beginPath();
  ctx.arc(0, 0, cell * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawChisel(ctx, state, index, cell) {
  const { x, y } = cellXY(state.maze, index);
  const cx = (x + 0.5) * cell;
  const cy = (y + 0.5) * cell;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.7);
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(-cell * 0.06, -cell * 0.05, cell * 0.12, cell * 0.42);
  ctx.fillStyle = "#5b6b73";
  ctx.fillRect(-cell * 0.3, -cell * 0.3, cell * 0.6, cell * 0.24);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-cell * 0.3, -cell * 0.3, cell * 0.6, cell * 0.24);
  ctx.restore();
}

function drawWalls(ctx, state, cell) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(4, cell * 0.16);
  ctx.lineCap = "round";
  for (const c of state.maze.cells) {
    const x = c.x * cell;
    const y = c.y * cell;
    ctx.beginPath();
    if (c.walls[0]) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.walls[1]) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
    if (c.walls[2]) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
    if (c.walls[3]) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrackedWalls(ctx, state, cell) {
  ctx.save();
  ctx.strokeStyle = "#b07a3f";
  ctx.lineWidth = Math.max(3, cell * 0.1);
  ctx.setLineDash([cell * 0.16, cell * 0.12]);
  ctx.lineCap = "round";
  for (const cracked of state.cracked) {
    const a = cellXY(state.maze, cracked.a);
    const x = a.x * cell;
    const y = a.y * cell;
    ctx.beginPath();
    if (cracked.wall === 1) { ctx.moveTo(x + cell, y + 3); ctx.lineTo(x + cell, y + cell - 3); }
    else { ctx.moveTo(x + 3, y + cell); ctx.lineTo(x + cell - 3, y + cell); }
    ctx.stroke();
  }
  ctx.restore();
}

function drawDeadEndStamps(ctx, state, cell) {
  ctx.save();
  ctx.strokeStyle = "rgba(36,26,18,0.75)";
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.lineCap = "round";
  for (const index of state.stampedDeadEnds) {
    const { x, y } = cellXY(state.maze, index);
    const cx = (x + 0.5) * cell;
    const cy = (y + 0.5) * cell;
    const r = cell * 0.18;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWisp(ctx, state, cell, now) {
  if (!state.wisp) return;
  const cx = (state.wisp.drawX + 0.5) * cell;
  const cy = (state.wisp.drawY + 0.5) * cell + Math.sin(now / 240) * cell * 0.05;
  const r = cell * 0.3;
  ctx.save();
  ctx.fillStyle = "rgba(142,68,173,0.28)";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8e44ad";
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.15, r, Math.PI, 0);
  ctx.lineTo(cx + r, cy + r * 0.85);
  for (let i = 0; i < 3; i++) {
    ctx.quadraticCurveTo(cx + r - (i * 2 + 1) * r / 3, cy + r * 0.45, cx + r - (i * 2 + 2) * r / 3, cy + r * 0.85);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx - r * 0.36, cy - r * 0.2, r * 0.2, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.36, cy - r * 0.2, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx - r * 0.36, cy - r * 0.18, r * 0.1, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.36, cy - r * 0.18, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer(ctx, state, cell, now) {
  const cx = (state.drawX + 0.5) * cell;
  const cy = (state.drawY + 0.5) * cell;
  const r = cell * 0.32;
  const bob = state.moving ? Math.abs(Math.sin(now / 90)) * cell * 0.05 : 0;
  ctx.save();
  ctx.fillStyle = "rgba(23,63,74,0.25)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.95, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CORAL;
  ctx.strokeStyle = "#8f2f12";
  ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy - bob, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Cartographer's hat brim and compass star.
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.ellipse(cx, cy - bob - r * 0.72, r * 1.05, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff8e8";
  ctx.font = `bold ${r * 1.05}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("✦", cx, cy - bob + r * 0.08);
  ctx.restore();
}

export function drawMinimap(ctx, state) {
  const size = ctx.canvas.width;
  const cell = size / state.maze.cols;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#f3e3c0";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "rgba(23,63,74,0.1)";
  for (let x = cell / 2; x < size; x += cell) {
    for (let y = cell / 2; y < size; y += cell) {
      ctx.beginPath();
      ctx.arc(x, y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const index of state.explored) {
    const c = state.maze.cells[index];
    ctx.fillStyle = "rgba(14,149,148,0.4)";
    ctx.fillRect(c.x * cell, c.y * cell, cell, cell);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, cell * 0.13);
    ctx.lineCap = "round";
    const x = c.x * cell;
    const y = c.y * cell;
    ctx.beginPath();
    if (c.walls[0]) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.walls[1]) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
    if (c.walls[2]) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
    if (c.walls[3]) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    ctx.stroke();
  }
  const exit = cellXY(state.maze, state.exit);
  ctx.fillStyle = GOLD;
  ctx.font = `bold ${Math.max(13, cell * 0.95)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", (exit.x + 0.5) * cell, (exit.y + 0.5) * cell);
  ctx.fillStyle = CORAL;
  ctx.strokeStyle = "#fff8e8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc((state.playerX + 0.5) * cell, (state.playerY + 0.5) * cell, Math.max(4.5, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
