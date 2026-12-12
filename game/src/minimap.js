// minimap.js — the little map in the right-hand panel. It fills in
// cell by cell as the lantern explores, so the way back is earned and
// the shape of the floor slowly becomes yours.

import { HUD_H, MAP_PANEL_W, VIEW_W } from './config.js';
import { cellKey } from './pathfind.js';

export function minimapBox() {
  return { x: VIEW_W - MAP_PANEL_W - 16, y: HUD_H + 16, w: MAP_PANEL_W, h: 330 };
}

export function drawMinimap(ctx, floor, explored, player, shardsHeld) {
  const box = minimapBox();
  ctx.save();
  ctx.fillStyle = 'rgba(24, 18, 44, 0.92)';
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e8dcc0';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MAP — fills as you explore', box.x + 14, box.y + 22);

  const gridX = box.x + 14;
  const gridY = box.y + 42;
  const gridW = box.w - 28;
  const gridH = box.h - 96;
  const cell = Math.min(gridW / floor.cols, gridH / floor.rows);
  const ox = gridX + (gridW - cell * floor.cols) / 2;
  const oy = gridY + (gridH - cell * floor.rows) / 2;

  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      if (!explored.has(cellKey(x, y))) continue;
      ctx.fillStyle = 'rgba(124, 104, 196, 0.85)';
      ctx.fillRect(ox + x * cell + 0.5, oy + y * cell + 0.5, cell - 1, cell - 1);
    }
  }

  const dot = (cx, cy, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const shard of floor.shards) {
    if (!shard.taken && explored.has(cellKey(shard.x, shard.y))) {
      dot(shard.x, shard.y, Math.max(2, cell * 0.22), '#ffb84d');
    }
  }
  if (explored.has(cellKey(floor.exit.x, floor.exit.y))) {
    dot(floor.exit.x, floor.exit.y, Math.max(2.5, cell * 0.3),
      shardsHeld >= floor.shards.length ? '#ffe9a8' : '#c9a24d');
  }
  // The wisp, ringed so it can be found at a glance.
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ox + (player.px + 0.5) * cell, oy + (player.py + 0.5) * cell,
    Math.max(3.5, cell * 0.42), 0, Math.PI * 2);
  ctx.stroke();
  dot(player.px, player.py, Math.max(2, cell * 0.2), '#fff3c4');

  ctx.fillStyle = 'rgba(232, 220, 192, 0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(explored.size + ' / ' + floor.cols * floor.rows + ' cells lit',
    box.x + 14, box.y + box.h - 20);
  ctx.restore();
}
