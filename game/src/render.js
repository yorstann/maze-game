// render.js — everything the eye sees: the lantern-lit maze and its
// fog, the wisp and the wraiths, labelled gate/key/exit so the game
// reads at a glance, the HUD, and the title and end cards.

import {
  DIRS, EYES_RANGE, HUD_H, MAP_PANEL_W, SHARDS_PER_FLOOR, VIEW_H, VIEW_W,
} from './config.js';
import { hasWall } from './maze.js';
import { cellKey } from './pathfind.js';
import { drawMinimap } from './minimap.js';

const INK = '#f3ead2';
const DIM = 'rgba(243, 234, 210, 0.72)';
const GOLD = '#f5c560';
const AMBER = '#ffb84d';

export function computeView(floor) {
  const areaX = 20;
  const areaY = HUD_H + 14;
  const areaW = VIEW_W - MAP_PANEL_W - 52;
  const areaH = VIEW_H - HUD_H - 84;
  const tile = Math.min(areaW / floor.cols, areaH / floor.rows);
  return {
    tile,
    ox: areaX + (areaW - tile * floor.cols) / 2,
    oy: areaY + (areaH - tile * floor.rows) / 2,
  };
}

const px = (view, tx) => view.ox + (tx + 0.5) * view.tile;
const py = (view, ty) => view.oy + (ty + 0.5) * view.tile;

function label(ctx, text, x, y, color = INK) {
  ctx.save();
  ctx.font = '700 12px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = 'rgba(16, 11, 34, 0.88)';
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 10, w, 20, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

function diamond(ctx, x, y, r, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.72, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.72, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.4; ctx.stroke(); }
}

// A key you can recognise: round bow, straight shaft, two teeth.
function drawKeyIcon(ctx, x, y, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x - s * 0.42, y, s * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - s * 0.1, y);
  ctx.lineTo(x + s * 0.72, y);
  ctx.moveTo(x + s * 0.42, y);
  ctx.lineTo(x + s * 0.42, y + s * 0.34);
  ctx.moveTo(x + s * 0.72, y);
  ctx.lineTo(x + s * 0.72, y + s * 0.42);
  ctx.stroke();
  ctx.restore();
}

function drawShard(ctx, x, y, tile, t) {
  const pulse = 1 + Math.sin(t * 3.2 + x * 0.7 + y) * 0.1;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, tile * 0.85);
  glow.addColorStop(0, 'rgba(255, 184, 77, 0.5)');
  glow.addColorStop(1, 'rgba(255, 184, 77, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, tile * 0.85, 0, Math.PI * 2);
  ctx.fill();
  diamond(ctx, x, y, tile * 0.3 * pulse, '#ffc46b', '#fff0c8');
  diamond(ctx, x, y, tile * 0.15 * pulse, '#fff6dd', null);
}

function drawExit(ctx, g, view) {
  const { floor } = g;
  const x = px(view, floor.exit.x);
  const y = py(view, floor.exit.y);
  const tile = view.tile;
  const ready = g.shardsHeld >= SHARDS_PER_FLOOR;
  // The beam is always faintly there: the way out stays findable.
  const beam = ctx.createLinearGradient(x, y - tile * 3.4, x, y);
  beam.addColorStop(0, 'rgba(245, 197, 96, 0)');
  beam.addColorStop(1, ready ? 'rgba(245, 197, 96, 0.55)' : 'rgba(245, 197, 96, 0.28)');
  ctx.fillStyle = beam;
  ctx.fillRect(x - tile * 0.3, y - tile * 3.4, tile * 0.6, tile * 3.4);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, tile * 1.1);
  glow.addColorStop(0, ready ? 'rgba(255, 224, 150, 0.85)' : 'rgba(245, 197, 96, 0.45)');
  glow.addColorStop(1, 'rgba(245, 197, 96, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, tile * 1.1, 0, Math.PI * 2);
  ctx.fill();
  // Golden arch.
  ctx.strokeStyle = ready ? '#ffe9a8' : GOLD;
  ctx.lineWidth = Math.max(2.5, tile * 0.09);
  ctx.beginPath();
  ctx.arc(x, y + tile * 0.34, tile * 0.34, Math.PI, 0);
  ctx.moveTo(x - tile * 0.34, y + tile * 0.34);
  ctx.lineTo(x - tile * 0.34, y + tile * 0.44);
  ctx.moveTo(x + tile * 0.34, y + tile * 0.34);
  ctx.lineTo(x + tile * 0.34, y + tile * 0.44);
  ctx.stroke();
  diamond(ctx, x, y - tile * 0.05, tile * 0.16, ready ? '#fff6dd' : '#e8cf96', null);
  label(ctx, 'EXIT', x, y - tile * 0.78, '#ffe9a8');
  label(ctx, ready ? 'OPEN — GO!' : g.shardsHeld + '/' + SHARDS_PER_FLOOR + ' SHARDS',
    x, y + tile * 0.78, ready ? '#ffe9a8' : DIM);
}

function drawGate(ctx, g, view, brightness) {
  const gate = g.floor.gate;
  if (!gate || gate.open) return;
  // The gate obeys the fog like everything else in the maze.
  if (Math.max(brightness(gate.ax, gate.ay), brightness(gate.bx, gate.by)) <= 0.24) return;
  const tile = view.tile;
  const mx = px(view, (gate.ax + gate.bx) / 2);
  const my = py(view, (gate.ay + gate.by) / 2);
  const vertical = gate.ax !== gate.bx; // slab stands across the passage
  ctx.save();
  ctx.translate(mx, my);
  if (!vertical) ctx.rotate(Math.PI / 2);
  const w = tile * 0.34;
  const h = tile * 1.04;
  ctx.fillStyle = '#3d2a63';
  ctx.strokeStyle = '#a78bfa';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.9)';
  ctx.lineWidth = Math.max(2, tile * 0.06);
  for (const off of [-0.32, -0.11, 0.11, 0.32]) {
    ctx.beginPath();
    ctx.moveTo(0, off * tile);
    ctx.lineTo(0, off * tile + tile * 0.001);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 2, off * tile);
    ctx.lineTo(w / 2 - 2, off * tile);
    ctx.stroke();
  }
  // Padlock in the middle of the slab.
  ctx.strokeStyle = '#e9e2ff';
  ctx.lineWidth = Math.max(2, tile * 0.07);
  ctx.beginPath();
  ctx.arc(0, -tile * 0.1, tile * 0.13, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#c4b5fd';
  ctx.beginPath();
  ctx.roundRect(-tile * 0.17, -tile * 0.1, tile * 0.34, tile * 0.3, 3);
  ctx.fill();
  ctx.fillStyle = '#2a1c4d';
  ctx.beginPath();
  ctx.arc(0, tile * 0.03, tile * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  label(ctx, 'GATE', mx, my - tile * 0.82, '#ddd0ff');
}

function drawWisp(ctx, g, view) {
  const { player } = g;
  const tile = view.tile;
  const bump = player.bumpT * tile * 0.1;
  const x = px(view, player.px) + player.bumpDx * bump;
  const y = py(view, player.py) + player.bumpDy * bump
    + Math.sin(g.animT * 2.6) * tile * 0.045;
  // Ember trail.
  player.trail.forEach((p, i) => {
    const a = (i / player.trail.length) * 0.35;
    ctx.fillStyle = 'rgba(255, 184, 77, ' + a.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(px(view, p.x), py(view, p.y), tile * 0.07 * (i / player.trail.length), 0, Math.PI * 2);
    ctx.fill();
  });
  const breathe = 1 + Math.sin(g.animT * 3.1) * 0.06;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, tile * 1.25);
  glow.addColorStop(0, 'rgba(255, 213, 128, 0.75)');
  glow.addColorStop(1, 'rgba(255, 184, 77, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, tile * 1.25, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(x - tile * 0.1, y - tile * 0.12, 0, x, y, tile * 0.34);
  body.addColorStop(0, '#fff8e1');
  body.addColorStop(0.65, '#ffd97a');
  body.addColorStop(1, '#f0a83e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, tile * 0.32 * breathe, 0, Math.PI * 2);
  ctx.fill();
  // Lantern cap and a small brave face.
  ctx.fillStyle = '#7c4a21';
  ctx.beginPath();
  ctx.roundRect(x - tile * 0.13, y - tile * 0.46 * breathe, tile * 0.26, tile * 0.12, 3);
  ctx.fill();
  ctx.fillStyle = '#4a2c14';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + player.facing * tile * 0.05 + side * tile * 0.11, y - tile * 0.02,
      tile * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#4a2c14';
  ctx.lineWidth = Math.max(1.4, tile * 0.035);
  ctx.beginPath();
  ctx.arc(x + player.facing * tile * 0.05, y + tile * 0.07, tile * 0.09, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

function drawWraith(ctx, g, view, wraith, mode) {
  const tile = view.tile;
  const x = px(view, wraith.px);
  const y = py(view, wraith.py) + Math.sin(g.animT * 2.2 + wraith.wobble) * tile * 0.05;
  if (mode === 'eyes') {
    // Only the eyes in the dark: scarier, and the fog stays honest.
    ctx.fillStyle = 'rgba(255, 92, 92, 0.85)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + side * tile * 0.13, y, tile * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  const glow = ctx.createRadialGradient(x, y, 0, x, y, tile * 0.8);
  glow.addColorStop(0, 'rgba(255, 92, 92, 0.4)');
  glow.addColorStop(1, 'rgba(255, 92, 92, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, tile * 0.8, 0, Math.PI * 2);
  ctx.fill();
  const r = tile * 0.34;
  ctx.fillStyle = wraith.hunting ? '#e5484d' : '#c73e54';
  ctx.beginPath();
  ctx.arc(x, y - r * 0.15, r, Math.PI, 0);
  ctx.lineTo(x + r, y + r * 0.75);
  for (let i = 0; i < 4; i++) {
    const fx = x + r - (i + 0.5) * (r / 2);
    ctx.lineTo(fx, y + r * 0.42);
    ctx.lineTo(fx - r / 4, y + r * 0.75);
  }
  ctx.lineTo(x - r, y - r * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff1f2';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * r * 0.38, y - r * 0.2, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d0a12';
    ctx.beginPath();
    ctx.arc(x + side * r * 0.38, y - r * 0.16, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff1f2';
  }
}

function drawMaze(ctx, g, view) {
  const { floor, player, explored } = g;
  const tile = view.tile;
  const light = g.lightRadius;
  const brightness = (x, y) => {
    const d = Math.hypot(x - player.px, y - player.py);
    if (g.scrollT > 0) return 0.92;
    if (d <= light) return 1 - (d / light) * 0.45;
    if (explored.has(cellKey(x, y))) return 0.3; // remembered, veiled dark
    return 0;
  };

  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      const b = brightness(x, y);
      if (b <= 0) continue;
      const left = view.ox + x * tile;
      const top = view.oy + y * tile;
      ctx.fillStyle = (x + y) % 2 === 0
        ? 'rgba(58, 46, 99, ' + b.toFixed(3) + ')'
        : 'rgba(48, 38, 84, ' + b.toFixed(3) + ')';
      ctx.fillRect(left, top, tile, tile);
    }
  }
  // Walls as glowing edges; each shared edge drawn once (north + west,
  // plus the outer south and east rims).
  ctx.lineCap = 'round';
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      const b = Math.max(brightness(x, y),
        brightness(Math.min(x + 1, floor.cols - 1), y),
        brightness(x, Math.min(y + 1, floor.rows - 1)));
      if (b <= 0) continue;
      ctx.strokeStyle = 'rgba(167, 139, 250, ' + (0.25 + b * 0.75).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2, tile * 0.09);
      const left = view.ox + x * tile;
      const top = view.oy + y * tile;
      const seg = (x1, y1, x2, y2) => {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      };
      if (hasWall(floor, x, y, DIRS[0])) seg(left, top, left + tile, top);
      if (hasWall(floor, x, y, DIRS[3])) seg(left, top, left, top + tile);
      if (y === floor.rows - 1 && hasWall(floor, x, y, DIRS[2])) {
        seg(left, top + tile, left + tile, top + tile);
      }
      if (x === floor.cols - 1 && hasWall(floor, x, y, DIRS[1])) {
        seg(left + tile, top, left + tile, top + tile);
      }
    }
  }
  return brightness;
}

function drawItems(ctx, g, view, brightness) {
  const { floor } = g;
  const tile = view.tile;
  const visible = (c) => brightness(c.x, c.y) > 0.24;
  for (const f of floor.fireflies) {
    if (f.taken || !visible(f)) continue;
    const tw = 0.55 + 0.45 * Math.sin(g.animT * 4 + f.x * 2.1 + f.y * 1.3);
    ctx.fillStyle = 'rgba(190, 242, 150, ' + tw.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(px(view, f.x), py(view, f.y), Math.max(2, tile * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  if (floor.oil && !floor.oil.taken && visible(floor.oil)) {
    const x = px(view, floor.oil.x);
    const y = py(view, floor.oil.y);
    diamond(ctx, x, y, tile * 0.26, '#7dd3fc', '#e0f2fe');
    label(ctx, 'OIL', x, y - tile * 0.62, '#bae6fd');
  }
  if (floor.scroll && !floor.scroll.taken && visible(floor.scroll)) {
    const x = px(view, floor.scroll.x);
    const y = py(view, floor.scroll.y);
    diamond(ctx, x, y, tile * 0.26, '#f8fafc', '#cbd5e1');
    label(ctx, 'MAP', x, y - tile * 0.62, '#f1f5f9');
  }
  if (floor.key && !floor.key.taken && visible(floor.key)) {
    const x = px(view, floor.key.x);
    const y = py(view, floor.key.y);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, tile * 0.7);
    glow.addColorStop(0, 'rgba(221, 208, 255, 0.5)');
    glow.addColorStop(1, 'rgba(221, 208, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, tile * 0.7, 0, Math.PI * 2);
    ctx.fill();
    drawKeyIcon(ctx, x, y, tile * 0.62, '#e9e2ff');
    label(ctx, 'KEY', x, y - tile * 0.66, '#ddd0ff');
  }
  for (const shard of floor.shards) {
    if (!shard.taken && visible(shard)) {
      drawShard(ctx, px(view, shard.x), py(view, shard.y), tile, g.animT);
    }
  }
}

function drawParticles(ctx, g, view) {
  for (const p of g.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath();
    ctx.arc(px(view, p.x), py(view, p.y), p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function drawHud(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(18, 13, 38, 0.94)';
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.35)';
  ctx.beginPath();
  ctx.moveTo(0, HUD_H);
  ctx.lineTo(VIEW_W, HUD_H);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText('Floor ' + (g.floorIndex + 1) + ' / 5 — ' + g.floor.spec.name, 20, HUD_H / 2);

  let x = 360;
  for (let i = 0; i < SHARDS_PER_FLOOR; i++) {
    diamond(ctx, x + i * 26, HUD_H / 2, 10,
      i < g.shardsHeld ? '#ffc46b' : 'rgba(255, 196, 107, 0.25)', null);
  }
  x += SHARDS_PER_FLOOR * 26 + 8;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(g.shardsHeld + ' / ' + SHARDS_PER_FLOOR, x, HUD_H / 2);
  x += 58;
  ctx.font = '19px system-ui, sans-serif';
  for (let i = 0; i < g.hearts; i++) {
    ctx.fillStyle = '#fb7185';
    ctx.fillText('♥', x + i * 24, HUD_H / 2);
  }
  x += Math.max(g.hearts, 3) * 24 + 14;
  if (g.floor.gate) {
    drawKeyIcon(ctx, x + 12, HUD_H / 2, 20, g.hasKey || g.floor.gate.open ? '#e9e2ff' : 'rgba(233, 226, 255, 0.4)');
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = g.hasKey || g.floor.gate.open ? '#ddd0ff' : DIM;
    ctx.fillText(g.floor.gate.open ? 'gate open' : g.hasKey ? 'key held' : 'no key', x + 34, HUD_H / 2);
    x += 128;
  }
  ctx.font = '700 16px system-ui, sans-serif';
  if (g.oilT > 0) {
    diamond(ctx, x + 8, HUD_H / 2, 9, '#7dd3fc', null);
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('oil ' + Math.ceil(g.oilT) + 's', x + 24, HUD_H / 2);
    x += 96;
  }
  if (g.scrollT > 0) {
    diamond(ctx, x + 8, HUD_H / 2, 9, '#f8fafc', null);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText('map ' + Math.ceil(g.scrollT) + 's', x + 24, HUD_H / 2);
  }

  ctx.textAlign = 'right';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(formatTime(g.elapsed) + '   ' + g.steps + ' steps   ' + g.score + ' pts',
    VIEW_W - 20, HUD_H / 2);
  ctx.restore();
}

function drawToast(ctx, g) {
  if (!g.toast || g.toast.t <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, g.toast.t);
  ctx.font = '600 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9a8';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = 8;
  ctx.fillText(g.toast.text, (VIEW_W - MAP_PANEL_W) / 2, VIEW_H - 34);
  ctx.restore();
}

export function drawScene(ctx, g) {
  const view = computeView(g.floor);
  g.view = view;
  ctx.fillStyle = '#120e26';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const brightness = drawMaze(ctx, g, view);
  drawItems(ctx, g, view, brightness);
  drawGate(ctx, g, view, brightness);
  drawExit(ctx, g, view);
  for (const wraith of g.wraiths) {
    const d = Math.hypot(wraith.px - g.player.px, wraith.py - g.player.py);
    if (g.scrollT > 0 || d <= g.lightRadius) drawWraith(ctx, g, view, wraith, 'body');
    else if (d <= g.lightRadius + EYES_RANGE) drawWraith(ctx, g, view, wraith, 'eyes');
  }
  drawParticles(ctx, g, view);
  drawWisp(ctx, g, view);
  // Lantern falloff: darkness gathers beyond the light.
  const cx = px(view, g.player.px);
  const cy = py(view, g.player.py);
  const fall = ctx.createRadialGradient(cx, cy, view.tile * g.lightRadius * 0.55,
    cx, cy, view.tile * (g.lightRadius + 1.6));
  fall.addColorStop(0, 'rgba(10, 7, 24, 0)');
  fall.addColorStop(1, 'rgba(10, 7, 24, 0.55)');
  ctx.fillStyle = fall;
  ctx.fillRect(0, HUD_H, VIEW_W - MAP_PANEL_W - 24, VIEW_H - HUD_H);
  drawMinimap(ctx, g.floor, g.explored, g.player, g.shardsHeld);
  drawHud(ctx, g);
  drawToast(ctx, g);
}

// ---- screens: title, pause, floor-clear, victory, game over ----

function panel(ctx, w, h) {
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(22, 16, 46, 0.96)';
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  ctx.stroke();
  return { x, y, w, h };
}

function centreText(ctx, text, y, font, color = INK) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW_W / 2, y);
}

function breakdownRows(ctx, rows, top) {
  ctx.font = '600 20px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const y = top + i * 34;
    ctx.fillStyle = DIM;
    ctx.textAlign = 'left';
    ctx.fillText(row[0], VIEW_W / 2 - 190, y);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(row[1], VIEW_W / 2 + 190, y);
  });
  return top + rows.length * 34;
}

export function drawTitle(ctx, g) {
  // The first floor, dimmed, behind the title: a promise of the dark.
  const view = computeView(g.floor);
  g.view = view;
  ctx.fillStyle = '#120e26';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const savedScroll = g.scrollT;
  g.scrollT = 1; // reveal the whole silhouette for the backdrop
  drawMaze(ctx, g, view);
  drawExit(ctx, g, view);
  g.scrollT = savedScroll;
  ctx.fillStyle = 'rgba(12, 9, 28, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  centreText(ctx, 'LENTERA LABIRIN', 148, '700 72px Georgia, serif', '#ffe9a8');
  centreText(ctx, 'a lantern maze — light the way out, floor by floor', 204,
    'italic 24px Georgia, serif', DIM);
  centreText(ctx, 'Collect 3 ember shards on each floor, then reach the golden EXIT.',
    262, '600 21px system-ui, sans-serif');
  centreText(ctx, 'Five floors down. The wraiths are already awake.',
    294, '600 21px system-ui, sans-serif', DIM);

  // One-line legend: every icon the maze will show you, named.
  const legend = [
    ['shard', 'ember shard'], ['key', 'key'], ['oil', 'lantern oil'],
    ['map', 'map scroll'], ['wraith', 'wraith — run'],
  ];
  ctx.font = '600 17px system-ui, sans-serif';
  const widths = legend.map(([, text]) => ctx.measureText(text).width + 60);
  let lx = VIEW_W / 2 - widths.reduce((a, b) => a + b, 0) / 2;
  const ly = 372;
  legend.forEach(([kind, text], i) => {
    const ix = lx + 16;
    if (kind === 'shard') diamond(ctx, ix, ly, 13, '#ffc46b', '#fff0c8');
    if (kind === 'key') drawKeyIcon(ctx, ix, ly, 26, '#e9e2ff');
    if (kind === 'oil') diamond(ctx, ix, ly, 13, '#7dd3fc', '#e0f2fe');
    if (kind === 'map') diamond(ctx, ix, ly, 13, '#f8fafc', '#cbd5e1');
    if (kind === 'wraith') {
      drawWraith(ctx, g, { tile: 44, ox: ix - 22, oy: ly - 22 },
        { px: 0, py: 0, hunting: true, wobble: 0 }, 'body');
    }
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, lx + 42, ly);
    lx += widths[i];
  });

  centreText(ctx, 'WASD / arrows to walk · click a lit tile to path there · P pause · M mute',
    448, '600 19px system-ui, sans-serif', DIM);
  const pulse = 0.75 + 0.25 * Math.sin(g.animT * 2.4);
  ctx.globalAlpha = pulse;
  centreText(ctx, 'Press Enter or click to light the lantern', 540,
    '700 28px Georgia, serif', GOLD);
  ctx.globalAlpha = 1;
}

export function drawCard(ctx, g) {
  drawScene(ctx, g);
  ctx.fillStyle = 'rgba(10, 7, 24, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const b = g.breakdown || {};
  if (g.screen === 'pause') {
    panel(ctx, 520, 300);
    centreText(ctx, 'Paused', VIEW_H / 2 - 80, '700 48px Georgia, serif', '#ffe9a8');
    centreText(ctx, 'The lantern waits.', VIEW_H / 2 - 24, 'italic 21px Georgia, serif', DIM);
    centreText(ctx, 'P or Enter to keep walking · R twice to restart the run',
      VIEW_H / 2 + 44, '600 18px system-ui, sans-serif');
    return;
  }
  if (g.screen === 'floorClear') {
    panel(ctx, 620, 430);
    centreText(ctx, 'Floor lit!', VIEW_H / 2 - 160, '700 52px Georgia, serif', '#ffe9a8');
    centreText(ctx, g.floor.spec.name + ' is behind you. One heart mended.',
      VIEW_H / 2 - 104, 'italic 20px Georgia, serif', DIM);
    const end = breakdownRows(ctx, [
      ['Ember shards', '+' + b.shards],
      ['Fireflies', '+' + b.fireflies],
      ['Floor bonus', '+' + b.floorBonus],
      ['Time bonus', '+' + b.timeBonus],
      ['Score so far', String(g.score)],
    ], VIEW_H / 2 - 52);
    centreText(ctx, 'Enter — down to floor ' + (g.floorIndex + 2), end + 42,
      '700 24px Georgia, serif', GOLD);
    return;
  }
  if (g.screen === 'victory') {
    panel(ctx, 660, 500);
    centreText(ctx, 'THE LAST EMBER IS LIT', VIEW_H / 2 - 196,
      '700 44px Georgia, serif', '#ffe9a8');
    centreText(ctx, 'Five floors, one small lantern, all the way out.',
      VIEW_H / 2 - 142, 'italic 21px Georgia, serif', DIM);
    const end = breakdownRows(ctx, [
      ['Time', formatTime(g.elapsed)],
      ['Steps', String(g.steps)],
      ['Ember shards', '+' + b.shards],
      ['Fireflies', '+' + b.fireflies],
      ['Floor bonuses', '+' + b.floorBonus],
      ['Time bonuses', '+' + b.timeBonus],
      ['Final score', String(g.score)],
    ], VIEW_H / 2 - 92);
    centreText(ctx, 'Enter — light it again', end + 40, '700 24px Georgia, serif', GOLD);
    return;
  }
  if (g.screen === 'gameOver') {
    panel(ctx, 600, 400);
    centreText(ctx, 'The lantern goes out', VIEW_H / 2 - 130,
      '700 46px Georgia, serif', '#fda4af');
    centreText(ctx, 'The wraiths keep floor ' + (g.floorIndex + 1) + ' tonight.',
      VIEW_H / 2 - 76, 'italic 20px Georgia, serif', DIM);
    const end = breakdownRows(ctx, [
      ['Time', formatTime(g.elapsed)],
      ['Steps', String(g.steps)],
      ['Score', String(g.score)],
    ], VIEW_H / 2 - 24);
    centreText(ctx, 'Enter — try again from floor 1', end + 48,
      '700 24px Georgia, serif', GOLD);
  }
}
