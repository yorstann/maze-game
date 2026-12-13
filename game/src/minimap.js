// minimap.js — the right-hand panel, in the order a glance needs it:
// first the GOAL as a checklist (key, gate, shards, exit — the step
// you are on glows, finished steps are ticked), then the map that
// fills in as the lantern explores, then a compact two-column legend
// naming every icon, fireflies included. A glance tells you what to
// do next, where you are, and what everything means.

import {
  DIRS, FLOORS, HUD_H, MAP_PANEL_W, SHARDS_PER_FLOOR, VIEW_H, VIEW_W,
} from './config.js';
import { hasWall } from './maze.js';
import { cellKey } from './pathfind.js';
import { drawKeyIcon, drawShardIcon } from './render.js';

const INK = '#f3ead2';
const DIM = 'rgba(243, 234, 210, 0.72)';
const GOLD = '#f5c560';

export function sidePanelBox() {
  return { x: VIEW_W - MAP_PANEL_W - 16, y: HUD_H + 12, w: MAP_PANEL_W, h: VIEW_H - HUD_H - 24 };
}

// The floor's quest, with each step done / active / waiting. Pure, so
// tools/check.mjs can prove the checklist never lies. Key and gate are
// sequential, but shards are a parallel objective — you can gather
// them before the key exists in your hand — so the shard row is
// active from the start and the header says so. No "in this order"
// claim the game itself would contradict.
export function goalSteps(g) {
  const steps = [];
  const gate = g.floor && g.floor.gate;
  const won = g.screen === 'victory';
  if (gate) {
    steps.push({
      id: 'key', label: 'Find the KEY',
      state: won || gate.open || g.hasKey ? 'done' : 'active',
    });
    steps.push({
      id: 'gate', label: 'Open the GATE',
      state: won || gate.open ? 'done' : g.hasKey ? 'active' : 'waiting',
    });
  }
  const shardsDone = won || g.shardsHeld >= SHARDS_PER_FLOOR;
  steps.push({
    id: 'shards',
    label: 'Ember shards ' + g.shardsHeld + '/' + SHARDS_PER_FLOOR,
    // Parallel objective: gatherable any time, gate or no gate.
    state: shardsDone ? 'done' : 'active',
  });
  steps.push({
    id: 'exit', label: 'Reach the EXIT',
    state: won ? 'done' : shardsDone ? 'active' : 'waiting',
  });
  return steps;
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

function stepIcon(ctx, g, id, x, y, state) {
  const dim = state === 'waiting';
  ctx.save();
  if (dim) ctx.globalAlpha = 0.45;
  if (id === 'key') drawKeyIcon(ctx, x, y, 26, '#ffd97a');
  if (id === 'gate') {
    // A tiny portcullis: frame, three bars, cross band.
    ctx.strokeStyle = '#c4b5fd';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(x - 10, y - 12, 20, 24);
    ctx.lineWidth = 2;
    for (const bx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(x + bx, y - 12);
      ctx.lineTo(x + bx, y + 12);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 2);
    ctx.lineTo(x + 10, y + 2);
    ctx.stroke();
  }
  if (id === 'shards') {
    for (let i = 0; i < SHARDS_PER_FLOOR; i++) {
      const cx = x - 16 + i * 16;
      if (i < g.shardsHeld) drawShardIcon(ctx, cx, y, 8.5, g.animT + i * 1.3);
      else {
        ctx.strokeStyle = 'rgba(255, 196, 107, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, y - 8);
        ctx.lineTo(cx + 6, y);
        ctx.lineTo(cx, y + 8);
        ctx.lineTo(cx - 6, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }
  if (id === 'exit') {
    // A tiny golden arch with light inside.
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 12);
    ctx.lineTo(x - 9, y - 2);
    ctx.arc(x, y - 2, 9, Math.PI, 0);
    ctx.lineTo(x + 9, y + 12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 233, 168, 0.75)';
    ctx.beginPath();
    ctx.moveTo(x - 5.5, y + 12);
    ctx.lineTo(x - 5.5, y - 2);
    ctx.arc(x, y - 2, 5.5, Math.PI, 0);
    ctx.lineTo(x + 5.5, y + 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawGoal(ctx, g, box, top) {
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText('GOAL', box.x + 16, top);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 217, 122, 0.85)';
  ctx.fillText('shards anytime', box.x + 70, top + 1);
  let y = top + 16;
  const steps = goalSteps(g);
  for (const step of steps) {
    // Ungated floors have two steps; give them the room four would take.
    const rowH = steps.length > 2 ? 42 : 62;
    const cy = y + rowH / 2;
    if (step.state === 'active') {
      // The step you are on: lit pill, gold rim, a pulsing marker.
      const pulse = 0.75 + 0.25 * Math.sin(g.animT * 3.2);
      ctx.fillStyle = 'rgba(245, 197, 96, 0.16)';
      ctx.strokeStyle = 'rgba(245, 197, 96, ' + (0.55 + pulse * 0.4).toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(box.x + 10, y + 2, box.w - 20, rowH - 4, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.moveTo(box.x + 20, cy - 6);
      ctx.lineTo(box.x + 20, cy + 6);
      ctx.lineTo(box.x + 29, cy);
      ctx.closePath();
      ctx.fill();
    }
    stepIcon(ctx, g, step.id, box.x + 44, cy, step.state);
    ctx.font = step.state === 'active'
      ? '700 15px system-ui, sans-serif' : '600 14.5px system-ui, sans-serif';
    ctx.fillStyle = step.state === 'active' ? '#ffe9a8'
      : step.state === 'done' ? DIM : 'rgba(243, 234, 210, 0.5)';
    ctx.fillText(step.label, box.x + 70, cy);
    if (step.state === 'done') {
      // A ticked circle: finished, no need to think about it again.
      const tx = box.x + box.w - 20;
      ctx.strokeStyle = '#a7f3c9';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(tx, cy, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#a7f3c9';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx - 5, cy);
      ctx.lineTo(tx - 1.5, cy + 4);
      ctx.lineTo(tx + 5.5, cy - 4.5);
      ctx.stroke();
    }
    y += rowH;
  }
  return y;
}

function drawMapGrid(ctx, g, box, top) {
  const { floor, explored, player } = g;
  const pal = floor.spec.palette;
  const gridW = box.w - 28;
  const cell = Math.min(gridW / floor.cols, 300 / floor.rows);
  const ox = box.x + (box.w - cell * floor.cols) / 2;
  const oy = top;
  const seen = (x, y) => explored.has(cellKey(x, y));

  // Unexplored ground reads as fog, not as a broken map: every cell
  // is drawn, unexplored ones as a dim chequer with a dusting of
  // fog dots, explored ones bright with their walls. Two explored
  // islands separated by fog then look like what they are — ground
  // the lantern has not reached yet.
  ctx.fillStyle = 'rgba(243, 234, 210, 0.045)';
  ctx.beginPath();
  ctx.roundRect(ox - 3, oy - 3, cell * floor.cols + 6, cell * floor.rows + 6, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      if (seen(x, y)) continue;
      ctx.fillStyle = (x + y) % 2 === 0
        ? 'rgba(160, 150, 200, 0.10)' : 'rgba(160, 150, 200, 0.055)';
      ctx.fillRect(ox + x * cell + 0.5, oy + y * cell + 0.5, cell - 1, cell - 1);
      ctx.fillStyle = 'rgba(210, 200, 235, 0.16)';
      ctx.beginPath();
      ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell,
        Math.max(0.9, cell * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      if (!seen(x, y)) continue;
      const base = (x + y) % 2 === 0 ? pal.floorA : pal.floorB;
      const lift = 62;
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

  // 1) The goal checklist, first and biggest.
  let y = drawGoal(ctx, g, box, box.y + 26);
  y += 14;
  divider(ctx, box, y);
  y += 24;

  // 2) The map.
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '700 16px Georgia, serif';
  ctx.fillText('MAP', box.x + 16, y);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('unexplored', box.x + 60, y + 1);
  const total = g.floor.cols * g.floor.rows;
  const pct = Math.round((g.explored.size / total) * 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = GOLD;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(pct + '% lit', box.x + box.w - 16, y);
  const gridBottom = drawMapGrid(ctx, g, box, y + 18);
  const barY = gridBottom + 12;
  ctx.fillStyle = 'rgba(243, 234, 210, 0.14)';
  ctx.beginPath();
  ctx.roundRect(box.x + 16, barY, box.w - 32, 6, 3);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.roundRect(box.x + 16, barY, (box.w - 32) * (g.explored.size / total), 6, 3);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(g.explored.size + ' / ' + total + ' cells lit', box.x + 16, barY + 18);

  // The way down: five floors, the lit ones behind you, yours
  // glowing — depth you can see without opening anything.
  y = barY + 40;
  divider(ctx, box, y);
  y += 26;
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('THE WAY DOWN', box.x + 16, y);
  FLOORS.forEach((spec, i) => {
    const rowY = y + 27 + i * 25;
    const here = i === g.floorIndex;
    const done = i < g.floorIndex || g.screen === 'victory';
    ctx.fillStyle = here ? '#ffe9a8' : done ? GOLD : 'rgba(245, 197, 96, 0.25)';
    ctx.beginPath();
    const cx = box.x + 24;
    ctx.moveTo(cx, rowY - 6);
    ctx.lineTo(cx + 6, rowY);
    ctx.lineTo(cx, rowY + 6);
    ctx.lineTo(cx - 6, rowY);
    ctx.closePath();
    ctx.fill();
    ctx.font = here ? '700 14.5px system-ui, sans-serif'
      : '600 14px system-ui, sans-serif';
    ctx.fillStyle = here ? '#ffe9a8' : done ? DIM : 'rgba(243, 234, 210, 0.45)';
    ctx.fillText((i + 1) + ' · ' + spec.name, box.x + 42, rowY);
    if (here) {
      ctx.textAlign = 'right';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillStyle = GOLD;
      ctx.fillText('YOU', box.x + box.w - 16, rowY);
      ctx.textAlign = 'left';
    }
  });

  // Legend + controls live on the pause screen now: the panel is
  // goal + map only, so the maze keeps the width. One quiet hint
  // at the panel foot, well inside the frame.
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(243, 234, 210, 0.6)';
  ctx.textAlign = 'center';
  ctx.fillText('P pause · legend & controls', box.x + box.w / 2, box.y + box.h - 18);
  ctx.restore();
}
