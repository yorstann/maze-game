// minimap.js — the right-hand panel: the map that fills in as the
// lantern explores (walls drawn, so it reads as a map, not a blob),
// the current goal in plain words, and a legend naming every icon.
// The panel is part of the presentation: a glance tells you where you
// are, what you still need, and what everything means.

import { DIRS, HUD_H, MAP_PANEL_W, SHARDS_PER_FLOOR, VIEW_H, VIEW_W } from './config.js';
import { hasWall } from './maze.js';
import { cellKey } from './pathfind.js';
import {
  drawKeyIcon, drawOilIcon, drawScrollIcon, drawShardIcon, drawWraithFigure,
} from './render.js';

const INK = '#f3ead2';
const DIM = 'rgba(243, 234, 210, 0.72)';
const GOLD = '#f5c560';

export function sidePanelBox() {
  return { x: VIEW_W - MAP_PANEL_W - 16, y: HUD_H + 12, w: MAP_PANEL_W, h: VIEW_H - HUD_H - 24 };
}

function divider(ctx, box, y) {
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(box.x + 14, y);
  ctx.lineTo(box.x + box.w - 14, y);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(box.x + box.w / 2, y - 4);
  ctx.lineTo(box.x + box.w / 2 + 4, y);
  ctx.lineTo(box.x + box.w / 2, y + 4);
  ctx.lineTo(box.x + box.w / 2 - 4, y);
  ctx.closePath();
  ctx.fill();
}

function drawMapGrid(ctx, g, box, top) {
  const { floor, explored, player } = g;
  const pal = floor.spec.palette;
  const gridW = box.w - 28;
  const cell = Math.min(gridW / floor.cols, 252 / floor.rows);
  const ox = box.x + (box.w - cell * floor.cols) / 2;
  const oy = top;
  const seen = (x, y) => explored.has(cellKey(x, y));

  // Unexplored ground: barely-there cells, so the panel never looks
  // broken-empty and explored ground clearly stands out.
  ctx.fillStyle = 'rgba(243, 234, 210, 0.045)';
  ctx.beginPath();
  ctx.roundRect(ox - 3, oy - 3, cell * floor.cols + 6, cell * floor.rows + 6, 8);
  ctx.fill();
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      if (!seen(x, y)) continue;
      const base = (x + y) % 2 === 0 ? pal.floorA : pal.floorB;
      const lift = 46;
      ctx.fillStyle = 'rgba(' + Math.min(255, base[0] + lift) + ','
        + Math.min(255, base[1] + lift) + ',' + Math.min(255, base[2] + lift) + ',0.95)';
      ctx.fillRect(ox + x * cell + 0.5, oy + y * cell + 0.5, cell - 1, cell - 1);
    }
  }
  // Walls as lines: corridors and dead ends you can actually trace.
  ctx.strokeStyle = 'rgba(' + pal.wall[0] + ',' + pal.wall[1] + ',' + pal.wall[2] + ',0.95)';
  ctx.lineWidth = Math.max(1.5, cell * 0.17);
  ctx.lineCap = 'round';
  const seg = (x1, y1, x2, y2) => {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      if (!seen(x, y)) continue;
      const left = ox + x * cell;
      const topEdge = oy + y * cell;
      if (hasWall(floor, x, y, DIRS[0])) seg(left, topEdge, left + cell, topEdge);
      if (hasWall(floor, x, y, DIRS[3])) seg(left, topEdge, left, topEdge + cell);
      if (y === floor.rows - 1 && hasWall(floor, x, y, DIRS[2])) {
        seg(left, topEdge + cell, left + cell, topEdge + cell);
      }
      if (x === floor.cols - 1 && hasWall(floor, x, y, DIRS[1])) {
        seg(left + cell, topEdge, left + cell, topEdge + cell);
      }
    }
  }

  const dot = (cx, cy, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const shard of floor.shards) {
    if (!shard.taken && seen(shard.x, shard.y)) {
      const sx = ox + (shard.x + 0.5) * cell;
      const sy = oy + (shard.y + 0.5) * cell;
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath();
      ctx.moveTo(sx, sy - cell * 0.34);
      ctx.lineTo(sx + cell * 0.24, sy);
      ctx.lineTo(sx, sy + cell * 0.34);
      ctx.lineTo(sx - cell * 0.24, sy);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (floor.key && !floor.key.taken && seen(floor.key.x, floor.key.y)) {
    dot(floor.key.x, floor.key.y, Math.max(2.6, cell * 0.26), '#ffd97a');
  }
  if (floor.oil && !floor.oil.taken && seen(floor.oil.x, floor.oil.y)) {
    dot(floor.oil.x, floor.oil.y, Math.max(2.4, cell * 0.22), '#7dd3fc');
  }
  if (floor.scroll && !floor.scroll.taken && seen(floor.scroll.x, floor.scroll.y)) {
    dot(floor.scroll.x, floor.scroll.y, Math.max(2.4, cell * 0.22), '#f8fafc');
  }
  if (floor.gate && !floor.gate.open
      && (seen(floor.gate.ax, floor.gate.ay) || seen(floor.gate.bx, floor.gate.by))) {
    ctx.strokeStyle = '#e5484d';
    ctx.lineWidth = Math.max(2.4, cell * 0.3);
    seg(ox + (floor.gate.ax + 0.5) * cell, oy + (floor.gate.ay + 0.5) * cell,
      ox + (floor.gate.bx + 0.5) * cell, oy + (floor.gate.by + 0.5) * cell);
  }
  if (seen(floor.exit.x, floor.exit.y)) {
    const ready = g.shardsHeld >= SHARDS_PER_FLOOR;
    ctx.strokeStyle = ready ? '#ffe9a8' : '#c9a24d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox + (floor.exit.x + 0.5) * cell, oy + (floor.exit.y + 0.5) * cell,
      Math.max(4, cell * 0.42), 0, Math.PI * 2);
    ctx.stroke();
    dot(floor.exit.x, floor.exit.y, Math.max(2.2, cell * 0.2), ready ? '#fff6dd' : '#c9a24d');
  }
  // Wraiths show only while your light touches them — no free radar.
  for (const wraith of g.wraiths) {
    const d = Math.hypot(wraith.px - player.px, wraith.py - player.py);
    if (g.scrollT > 0 || d <= g.lightRadius) {
      dot(wraith.px, wraith.py, Math.max(2.6, cell * 0.26), '#ff5c5c');
    }
  }
  // The wisp, ringed and pulsing so it can be found at a glance.
  const pulse = 1 + Math.sin(g.animT * 3.4) * 0.14;
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (player.px + 0.5) * cell, oy + (player.py + 0.5) * cell,
    Math.max(4.5, cell * 0.46) * pulse, 0, Math.PI * 2);
  ctx.stroke();
  dot(player.px, player.py, Math.max(2.4, cell * 0.22), '#fff3c4');
  return oy + cell * floor.rows;
}

export function drawSidePanel(ctx, g) {
  const box = sidePanelBox();
  ctx.save();
  const body = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  body.addColorStop(0, 'rgba(28, 21, 52, 0.94)');
  body.addColorStop(1, 'rgba(18, 13, 38, 0.94)');
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '700 16px Georgia, serif';
  ctx.fillText('MAP', box.x + 16, box.y + 24);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('fills as you explore', box.x + 62, box.y + 24);
  const total = g.floor.cols * g.floor.rows;
  const pct = Math.round((g.explored.size / total) * 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = GOLD;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(pct + '% lit', box.x + box.w - 16, box.y + 24);

  const gridBottom = drawMapGrid(ctx, g, box, box.y + 44);
  // Explored progress bar.
  const barY = gridBottom + 14;
  ctx.fillStyle = 'rgba(243, 234, 210, 0.14)';
  ctx.beginPath();
  ctx.roundRect(box.x + 16, barY, box.w - 32, 6, 3);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.roundRect(box.x + 16, barY, (box.w - 32) * (g.explored.size / total), 6, 3);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(g.explored.size + ' / ' + total + ' cells lit', box.x + 16, barY + 20);

  let y = barY + 44;
  divider(ctx, box, y);
  y += 26;
  ctx.fillStyle = INK;
  ctx.font = '700 16px Georgia, serif';
  ctx.fillText('GOAL', box.x + 16, y);
  y += 30;
  for (let i = 0; i < SHARDS_PER_FLOOR; i++) {
    if (i < g.shardsHeld) drawShardIcon(ctx, box.x + 28 + i * 32, y, 12, g.animT + i * 1.3);
    else {
      ctx.strokeStyle = 'rgba(255, 196, 107, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const cx = box.x + 28 + i * 32;
      ctx.moveTo(cx, y - 11);
      ctx.lineTo(cx + 8, y);
      ctx.lineTo(cx, y + 11);
      ctx.lineTo(cx - 8, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('shards ' + g.shardsHeld + ' / ' + SHARDS_PER_FLOOR, box.x + 126, y);
  y += 30;
  ctx.font = '600 15px system-ui, sans-serif';
  if (g.shardsHeld >= SHARDS_PER_FLOOR) {
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('The EXIT is open — go!', box.x + 16, y);
  } else {
    ctx.fillStyle = DIM;
    ctx.fillText('Then reach the golden EXIT.', box.x + 16, y);
  }
  y += 26;
  if (g.floor.gate) {
    ctx.font = '600 15px system-ui, sans-serif';
    if (g.floor.gate.open) {
      ctx.fillStyle = '#a7f3c9';
      ctx.fillText('Gate open — the way is clear.', box.x + 16, y);
    } else if (g.hasKey) {
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText('Key held — walk to the gate.', box.x + 16, y);
    } else {
      ctx.fillStyle = '#ddd0ff';
      ctx.fillText('A locked gate guards a shard.', box.x + 16, y);
      y += 22;
      ctx.fillStyle = DIM;
      ctx.fillText('Find the golden KEY first.', box.x + 16, y);
    }
    y += 30;
  }

  divider(ctx, box, y);
  y += 28;
  const legend = [
    ['shard', 'ember shard — collect 3'],
    ['key', 'key — opens the gate'],
    ['oil', 'lantern oil — wider light'],
    ['map', 'map scroll — reveals floor'],
    ['wraith', 'wraith — do not touch'],
  ];
  for (const [kind, text] of legend) {
    const ix = box.x + 30;
    if (kind === 'shard') drawShardIcon(ctx, ix, y, 11, g.animT);
    if (kind === 'key') drawKeyIcon(ctx, ix, y, 24, '#ffd97a');
    if (kind === 'oil') drawOilIcon(ctx, ix, y + 1, 12, g.animT);
    if (kind === 'map') drawScrollIcon(ctx, ix, y, 13, g.animT);
    if (kind === 'wraith') drawWraithFigure(ctx, ix, y + 1, 30, g.animT, true, 0);
    ctx.font = '600 14.5px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(text, box.x + 58, y);
    y += 31;
  }

  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(243, 234, 210, 0.5)';
  ctx.fillText('WASD walk · click a lit tile · P pause', box.x + 16, box.y + box.h - 18);
  ctx.restore();
}
