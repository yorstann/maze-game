// render.js — everything the eye sees: the lantern-lit maze and its
// fog, the wisp and the wraiths, labelled gate/key/exit so the game
// reads at a glance, the HUD, and the title and end cards.
//
// Each floor wears its own palette (config.js): warm ember stone,
// root-green, echo-violet, drowned teal, cold gold. Walls are bevelled
// stone with a shadow pass and a lit edge; the lantern is a real little
// lantern with a dancing flame; wraiths are tattered cloaks with
// burning eyes. Small details, all drawn, no assets.

import {
  DIRS, EYES_RANGE, HUD_H, MAP_PANEL_W, SHARDS_PER_FLOOR, VIEW_H, VIEW_W,
} from './config.js';
import { hasWall } from './maze.js';
import { cellKey } from './pathfind.js';
import { drawSidePanel } from './minimap.js';

const INK = '#f3ead2';
const DIM = 'rgba(243, 234, 210, 0.72)';
const GOLD = '#f5c560';
const AMBER = '#ffb84d';

const rgba = (rgb, a) => 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')';
const mix = (a, b, t) => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];
// Deterministic per-cell hash: floor texture repeats exactly.
const cellHash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
};

export function computeView(floor) {
  const areaX = 16;
  const areaY = HUD_H + 12;
  const areaW = VIEW_W - MAP_PANEL_W - 48;
  const areaH = VIEW_H - HUD_H - 68;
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
  const w = ctx.measureText(text).width + 16;
  ctx.fillStyle = 'rgba(14, 10, 30, 0.9)';
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.55)';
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

// A four-point sparkle, the glint on anything precious.
function sparkle(ctx, x, y, r, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#fff6dd';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

function glowDot(ctx, x, y, r, rgb, alpha) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, 'rgba(' + rgb + ', ' + alpha + ')');
  glow.addColorStop(1, 'rgba(' + rgb + ', 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// A key you can recognise: round bow, straight shaft, two teeth.
export function drawKeyIcon(ctx, x, y, s, color) {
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

// An ember shard: a faceted crystal, lit from inside, glinting.
export function drawShardIcon(ctx, x, y, r, t = 0) {
  const bob = Math.sin(t * 2.6 + x * 0.05) * r * 0.08;
  const cy = y + bob;
  glowDot(ctx, x, cy, r * 2.6, '255, 184, 77', 0.5);
  const facets = [
    ['#ff9d3c', [[0, -1], [0.72, 0], [0, 0.18]]],
    ['#ffc46b', [[0, -1], [0, 0.18], [-0.72, 0]]],
    ['#f07f2e', [[-0.72, 0], [0, 0.18], [0, 1]]],
    ['#ffb84d', [[0.72, 0], [0, 1], [0, 0.18]]],
  ];
  for (const [fill, pts] of facets) {
    ctx.beginPath();
    pts.forEach(([dx, dy], i) => {
      if (i === 0) ctx.moveTo(x + dx * r, cy + dy * r);
      else ctx.lineTo(x + dx * r, cy + dy * r);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.9)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x, cy - r);
  ctx.lineTo(x + r * 0.72, cy);
  ctx.lineTo(x, cy + r);
  ctx.lineTo(x - r * 0.72, cy);
  ctx.closePath();
  ctx.stroke();
  diamond(ctx, x, cy, r * 0.3, 'rgba(255, 246, 221, 0.95)', null);
  const tw = 0.5 + 0.5 * Math.sin(t * 3.4 + x * 0.11 + y * 0.07);
  sparkle(ctx, x + r * 0.55, cy - r * 0.7, r * 0.42, 0.35 + tw * 0.6);
}

// Lantern oil: a little flask of blue fire, corked.
export function drawOilIcon(ctx, x, y, r, t = 0) {
  glowDot(ctx, x, y, r * 2.2, '125, 211, 252', 0.45);
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2.2 + x * 0.06) * r * 0.06);
  // Cork and neck.
  ctx.fillStyle = '#b07a45';
  ctx.beginPath();
  ctx.roundRect(-r * 0.2, -r * 1.05, r * 0.4, r * 0.34, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
  ctx.beginPath();
  ctx.roundRect(-r * 0.26, -r * 0.78, r * 0.52, r * 0.4, 3);
  ctx.fill();
  // Round bottle with glowing liquid.
  const body = ctx.createRadialGradient(-r * 0.25, -r * 0.1, 0, 0, r * 0.25, r * 0.95);
  body.addColorStop(0, '#bae6fd');
  body.addColorStop(0.55, '#38bdf8');
  body.addColorStop(1, '#0369a1');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, r * 0.22, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Bubbles rising in the oil.
  ctx.fillStyle = 'rgba(240, 249, 255, 0.85)';
  for (let i = 0; i < 3; i++) {
    const bx = Math.sin(t * 1.8 + i * 2.1 + x) * r * 0.3;
    const by = r * 0.55 - ((t * 0.35 + i * 0.33) % 1) * r * 0.75;
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Map scroll: rolled parchment tied with a red ribbon.
export function drawScrollIcon(ctx, x, y, r, t = 0) {
  glowDot(ctx, x, y, r * 2.1, '248, 250, 252', 0.35);
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2.4 + y * 0.06) * r * 0.06);
  ctx.rotate(-0.32);
  const paper = ctx.createLinearGradient(0, -r * 0.55, 0, r * 0.55);
  paper.addColorStop(0, '#fdf6e0');
  paper.addColorStop(0.5, '#f1e2b8');
  paper.addColorStop(1, '#d9c48d');
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.roundRect(-r * 0.95, -r * 0.5, r * 1.9, r * 1.0, r * 0.42);
  ctx.fill();
  ctx.strokeStyle = 'rgba(146, 112, 52, 0.8)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // Spiral roll ends.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#e8d5a4';
    ctx.beginPath();
    ctx.ellipse(side * r * 0.95, 0, r * 0.2, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * r * 0.95, 0, r * 0.09, r * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Ribbon.
  ctx.fillStyle = '#e5484d';
  ctx.fillRect(-r * 0.14, -r * 0.52, r * 0.28, r * 1.04);
  ctx.restore();
}

function drawExit(ctx, g, view) {
  const { floor } = g;
  const x = px(view, floor.exit.x);
  const y = py(view, floor.exit.y);
  const tile = view.tile;
  const ready = g.shardsHeld >= SHARDS_PER_FLOOR;
  const t = g.animT;
  // Light spills from the arch; a beam marks the way out from afar.
  const beam = ctx.createLinearGradient(x, y - tile * 3.6, x, y);
  beam.addColorStop(0, 'rgba(245, 197, 96, 0)');
  beam.addColorStop(1, ready ? 'rgba(255, 224, 150, 0.6)' : 'rgba(245, 197, 96, 0.3)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x - tile * 0.16, y - tile * 3.6);
  ctx.lineTo(x + tile * 0.16, y - tile * 3.6);
  ctx.lineTo(x + tile * 0.42, y + tile * 0.3);
  ctx.lineTo(x - tile * 0.42, y + tile * 0.3);
  ctx.closePath();
  ctx.fill();
  glowDot(ctx, x, y, tile * 1.25, '255, 214, 120', ready ? 0.85 : 0.5);
  if (ready) {
    // Slow rays turning behind the arch: the door is open, go.
    ctx.save();
    ctx.translate(x, y - tile * 0.05);
    ctx.rotate(t * 0.25);
    ctx.fillStyle = 'rgba(255, 233, 168, 0.16)';
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(tile * 1.15, -tile * 0.13);
      ctx.lineTo(tile * 1.15, tile * 0.13);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  // Stone pillars and arch band with a keystone.
  const pw = tile * 0.17;
  const ph = tile * 0.78;
  const stone = ctx.createLinearGradient(x - tile * 0.5, y, x + tile * 0.5, y);
  stone.addColorStop(0, '#8a6a34');
  stone.addColorStop(0.5, ready ? '#ffe9a8' : '#d9b264');
  stone.addColorStop(1, '#8a6a34');
  ctx.fillStyle = stone;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(x + side * tile * 0.36 - pw / 2, y - ph + tile * 0.42, pw, ph, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + side * tile * 0.36 - pw * 0.75, y + tile * 0.36, pw * 1.5, tile * 0.12, 2);
    ctx.fill();
  }
  ctx.strokeStyle = stone;
  ctx.lineWidth = tile * 0.17;
  ctx.beginPath();
  ctx.arc(x, y - tile * 0.02, tile * 0.36, Math.PI, 0);
  ctx.stroke();
  // Keystone diamond, lit when the shards are all home.
  drawShardIcon(ctx, x, y - tile * 0.4, tile * 0.15, t);
  // The doorway itself: warm light within.
  const door = ctx.createRadialGradient(x, y + tile * 0.1, 0, x, y + tile * 0.1, tile * 0.42);
  door.addColorStop(0, ready ? 'rgba(255, 248, 220, 0.98)' : 'rgba(255, 230, 170, 0.75)');
  door.addColorStop(1, 'rgba(245, 197, 96, 0.12)');
  ctx.fillStyle = door;
  ctx.beginPath();
  ctx.moveTo(x - tile * 0.28, y + tile * 0.42);
  ctx.lineTo(x - tile * 0.28, y - tile * 0.02);
  ctx.arc(x, y - tile * 0.02, tile * 0.28, Math.PI, 0);
  ctx.lineTo(x + tile * 0.28, y + tile * 0.42);
  ctx.closePath();
  ctx.fill();
  label(ctx, 'EXIT', x, y - tile * 0.86, '#ffe9a8');
  // On the bottom row the status pill stacks above instead of
  // sliding under the toast.
  const statusY = floor.exit.y >= floor.rows - 1 ? y - tile * 1.32 : y + tile * 0.82;
  label(ctx, ready ? 'OPEN — GO!' : g.shardsHeld + '/' + SHARDS_PER_FLOOR + ' SHARDS',
    x, statusY, ready ? '#ffe9a8' : DIM);
}

function drawGate(ctx, g, view, brightness) {
  const gate = g.floor.gate;
  if (!gate) return;
  const openT = gate.open ? Math.min(1, g.gateAnim ?? 1) : 0;
  if (openT >= 1) return;
  if (Math.max(brightness(gate.ax, gate.ay), brightness(gate.bx, gate.by)) <= 0.22) return;
  const tile = view.tile;
  const mx = px(view, (gate.ax + gate.bx) / 2);
  const my = py(view, (gate.ay + gate.by) / 2);
  const vertical = gate.ax !== gate.bx; // slab stands across the passage
  ctx.save();
  ctx.translate(mx, my);
  if (!vertical) ctx.rotate(Math.PI / 2);
  const w = tile * 0.5;
  const h = tile * 1.06;
  const lift = openT * h * 0.92; // bars slide up into the lintel
  // Stone posts either side of the passage.
  ctx.fillStyle = '#4a3a6e';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(-w / 2 - tile * 0.07, side * h / 2 - tile * 0.07,
      w + tile * 0.14, tile * 0.14, 3);
    ctx.fill();
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2 - 2, -h / 2, w + 4, h);
  ctx.clip();
  ctx.translate(0, -lift);
  // Iron bars with spike tips, two cross bands.
  const bars = 5;
  for (let i = 0; i < bars; i++) {
    const bx = -w / 2 + (i + 0.5) * (w / bars);
    const iron = ctx.createLinearGradient(bx - 3, 0, bx + 3, 0);
    iron.addColorStop(0, '#5b4a8a');
    iron.addColorStop(0.5, '#c4b5fd');
    iron.addColorStop(1, '#4a3a6e');
    ctx.fillStyle = iron;
    ctx.fillRect(bx - tile * 0.035, -h / 2, tile * 0.07, h * 0.92);
    ctx.beginPath();
    ctx.moveTo(bx - tile * 0.05, h * 0.42);
    ctx.lineTo(bx + tile * 0.05, h * 0.42);
    ctx.lineTo(bx, h * 0.56);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#6d5aa8';
  for (const by of [-h * 0.3, h * 0.18]) ctx.fillRect(-w / 2, by, w, tile * 0.09);
  // Chains running up from the bands.
  ctx.strokeStyle = 'rgba(221, 208, 255, 0.75)';
  ctx.lineWidth = Math.max(1.6, tile * 0.04);
  ctx.setLineDash([tile * 0.07, tile * 0.05]);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.36, -h * 0.3);
    ctx.lineTo(side * w * 0.36, -h / 2 - tile * 0.1);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
  if (!gate.open) {
    // A big golden padlock: nobody mistakes this for an open door.
    glowDot(ctx, 0, tile * 0.02, tile * 0.55, '245, 197, 96', 0.4);
    ctx.strokeStyle = '#e9e2ff';
    ctx.lineWidth = Math.max(2.4, tile * 0.08);
    ctx.beginPath();
    ctx.arc(0, -tile * 0.1, tile * 0.15, Math.PI, 0);
    ctx.stroke();
    const lockBody = ctx.createLinearGradient(0, -tile * 0.12, 0, tile * 0.24);
    lockBody.addColorStop(0, '#ffe9a8');
    lockBody.addColorStop(1, '#d99a2b');
    ctx.fillStyle = lockBody;
    ctx.beginPath();
    ctx.roundRect(-tile * 0.19, -tile * 0.12, tile * 0.38, tile * 0.36, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(122, 82, 20, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#4a2c14';
    ctx.beginPath();
    ctx.arc(0, tile * 0.03, tile * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-tile * 0.025, tile * 0.03, tile * 0.05, tile * 0.11);
  }
  ctx.restore();
  if (!gate.open) label(ctx, 'LOCKED GATE', mx, my - tile * 0.88, '#ddd0ff');
}

// The wisp is a little lantern: glass belly, dancing flame, brass cap
// and handle, and a brave small face in the glass.
export function drawLantern(ctx, x, y, tile, t, facing = 1, lean = 0) {
  const bob = Math.sin(t * 2.6) * tile * 0.045;
  const cy = y + bob;
  const flicker = 1 + Math.sin(t * 11) * 0.03 + Math.sin(t * 23 + 1.7) * 0.02;
  glowDot(ctx, x, cy, tile * 1.35 * flicker, '255, 200, 110', 0.75);
  // Soft shadow on the floor tiles.
  ctx.fillStyle = 'rgba(6, 4, 16, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + tile * 0.42, tile * 0.3, tile * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate(lean);
  const bw = tile * 0.3;   // half width of the glass
  const bh = tile * 0.34;  // half height of the glass
  // Handle ring and cap.
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = Math.max(2, tile * 0.05);
  ctx.beginPath();
  ctx.arc(0, -bh - tile * 0.17, tile * 0.11, 0, Math.PI * 2);
  ctx.stroke();
  const brass = ctx.createLinearGradient(-bw, 0, bw, 0);
  brass.addColorStop(0, '#7c4a21');
  brass.addColorStop(0.5, '#d99a4d');
  brass.addColorStop(1, '#7c4a21');
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.moveTo(-bw * 0.72, -bh - tile * 0.02);
  ctx.lineTo(-bw * 0.42, -bh - tile * 0.16);
  ctx.lineTo(bw * 0.42, -bh - tile * 0.16);
  ctx.lineTo(bw * 0.72, -bh - tile * 0.02);
  ctx.closePath();
  ctx.fill();
  // Glass belly, warm from the flame inside.
  const glass = ctx.createRadialGradient(0, bh * 0.25, 0, 0, 0, bh * 1.5);
  glass.addColorStop(0, '#fff6dd');
  glass.addColorStop(0.5, '#ffca5f');
  glass.addColorStop(1, '#e08a26');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-bw * 0.78, -bh);
  ctx.quadraticCurveTo(-bw * 1.08, 0, -bw * 0.78, bh);
  ctx.lineTo(bw * 0.78, bh);
  ctx.quadraticCurveTo(bw * 1.08, 0, bw * 0.78, -bh);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // The flame: three nested teardrops, swaying.
  const sway = Math.sin(t * 6.3) * tile * 0.035 - lean * tile * 0.5;
  const flame = (scale, color, lift) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(sway, -bh * 0.62 * scale - lift);
    ctx.bezierCurveTo(bw * 0.52 * scale, -bh * 0.1, bw * 0.4 * scale, bh * 0.55,
      0, bh * 0.72);
    ctx.bezierCurveTo(-bw * 0.4 * scale, bh * 0.55, -bw * 0.52 * scale, -bh * 0.1,
      sway, -bh * 0.62 * scale - lift);
    ctx.fill();
  };
  flame(1, 'rgba(255, 140, 40, 0.9)', 0);
  flame(0.68, 'rgba(255, 196, 80, 0.95)', bh * 0.08);
  flame(0.38, '#fff8e1', bh * 0.16);
  // Glass ribs and a bright edge highlight.
  ctx.strokeStyle = 'rgba(124, 74, 33, 0.55)';
  ctx.lineWidth = Math.max(1.4, tile * 0.035);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * bw * 0.78, -bh);
    ctx.quadraticCurveTo(side * bw * 1.08, 0, side * bw * 0.78, bh);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = Math.max(1.6, tile * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-bw * 0.62, -bh * 0.55);
  ctx.quadraticCurveTo(-bw * 0.85, 0, -bw * 0.6, bh * 0.5);
  ctx.stroke();
  ctx.restore();
  // Base plate.
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.roundRect(-bw * 0.85, bh - tile * 0.02, bw * 1.7, tile * 0.11, 3);
  ctx.fill();
  // A brave small face in the glass.
  ctx.fillStyle = '#4a2c14';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(facing * tile * 0.045 + side * tile * 0.115, -tile * 0.05,
      tile * 0.04, tile * 0.058, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#4a2c14';
  ctx.lineWidth = Math.max(1.4, tile * 0.034);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(facing * tile * 0.045, tile * 0.045, tile * 0.075, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  // Rosy cheeks.
  ctx.fillStyle = 'rgba(255, 130, 90, 0.5)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(facing * tile * 0.045 + side * tile * 0.19, tile * 0.05,
      tile * 0.055, tile * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWisp(ctx, g, view) {
  const { player } = g;
  const tile = view.tile;
  // Grace after a hit: the lantern blinks, untouchable.
  if (g.invulnT > 0 && Math.sin(g.animT * 18) > 0.25) ctx.globalAlpha = 0.45;
  const bump = player.bumpT * tile * 0.1;
  const x = px(view, player.px) + player.bumpDx * bump;
  const y = py(view, player.py) + player.bumpDy * bump;
  // Ember trail drifting behind.
  player.trail.forEach((p, i) => {
    const f = i / Math.max(1, player.trail.length);
    ctx.fillStyle = 'rgba(255, 184, 77, ' + (f * 0.4).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(px(view, p.x), py(view, p.y) - tile * 0.1 * (1 - f),
      tile * 0.08 * f, 0, Math.PI * 2);
    ctx.fill();
  });
  const lean = (player.tx - player.px) * 0.14;
  drawLantern(ctx, x, y, tile, g.animT, player.facing, lean);
  ctx.globalAlpha = 1;
}

// A wraith: tattered cloak, hollow hood, burning eyes. Hunting ones
// lean in with claws out and a fanged grin.
export function drawWraithFigure(ctx, x, y, tile, t, hunting, wobble = 0) {
  const r = tile * 0.42;
  const cy = y + Math.sin(t * 2.2 + wobble) * tile * 0.05;
  glowDot(ctx, x, cy, tile * 0.95, hunting ? '255, 70, 70' : '190, 80, 110',
    hunting ? 0.5 : 0.34);
  // Shadow that does not quite touch the floor.
  ctx.fillStyle = 'rgba(6, 4, 16, 0.5)';
  ctx.beginPath();
  ctx.ellipse(x, y + tile * 0.44, r * 0.85, tile * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, cy);
  if (hunting) ctx.rotate(Math.sin(t * 7 + wobble) * 0.05);
  const cloak = ctx.createLinearGradient(0, -r * 1.25, 0, r * 1.3);
  cloak.addColorStop(0, hunting ? '#d93a4a' : '#a83e5c');
  cloak.addColorStop(0.55, hunting ? '#8e2132' : '#6e2a48');
  cloak.addColorStop(1, 'rgba(38, 10, 26, 0.92)');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-r * 0.92, r * 0.55);
  ctx.bezierCurveTo(-r * 1.05, -r * 0.5, -r * 0.55, -r * 1.28, 0, -r * 1.3);
  ctx.bezierCurveTo(r * 0.55, -r * 1.28, r * 1.05, -r * 0.5, r * 0.92, r * 0.55);
  // Tattered hem: five spikes rippling like torn cloth.
  const spikes = 5;
  for (let i = 0; i < spikes; i++) {
    const fx = r * 0.92 - (i + 0.5) * (r * 1.84 / spikes);
    const dip = r * (1.05 + 0.28 * Math.sin(t * 5 + wobble + i * 1.7));
    ctx.lineTo(fx, dip);
    ctx.lineTo(fx - r * 1.84 / spikes / 2, r * 0.52);
  }
  ctx.closePath();
  ctx.fill();
  // Torn patches and a lighter rim on the hood.
  ctx.strokeStyle = 'rgba(255, 150, 160, 0.4)';
  ctx.lineWidth = Math.max(1.6, tile * 0.04);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -r * 0.42, r * 0.78, Math.PI * 1.12, Math.PI * 1.62);
  ctx.stroke();
  ctx.fillStyle = 'rgba(20, 6, 18, 0.5)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.55, r * 0.28, r * 0.16, r * 0.24, 0.4, 0, Math.PI * 2);
  ctx.fill();
  // Hollow hood: a dark face void.
  const voidGrad = ctx.createRadialGradient(0, -r * 0.5, 0, 0, -r * 0.42, r * 0.72);
  voidGrad.addColorStop(0, '#160510');
  voidGrad.addColorStop(1, 'rgba(22, 5, 16, 0)');
  ctx.fillStyle = voidGrad;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.42, r * 0.62, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  // Burning eyes; hunting brows slant down.
  for (const side of [-1, 1]) {
    const ex = side * r * 0.3;
    const ey = -r * 0.52;
    glowDot(ctx, ex, ey, r * 0.42, '255, 92, 92', 0.85);
    ctx.fillStyle = '#ffd7d7';
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.13, r * 0.17, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.ellipse(ex, ey + r * 0.02, r * 0.065, r * 0.1, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    if (hunting) {
      ctx.strokeStyle = '#2a0a14';
      ctx.lineWidth = Math.max(2, tile * 0.055);
      ctx.beginPath();
      ctx.moveTo(ex - side * r * 0.22, ey - r * 0.3);
      ctx.lineTo(ex + side * r * 0.16, ey - r * 0.12);
      ctx.stroke();
    }
  }
  if (hunting) {
    // A fanged grin in the dark of the hood.
    ctx.fillStyle = 'rgba(10, 2, 8, 0.9)';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.08, r * 0.34, r * 0.17, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#fff1f2';
    for (const fx of [-0.22, -0.07, 0.08, 0.23]) {
      ctx.beginPath();
      ctx.moveTo(fx * r - r * 0.045, -r * 0.08);
      ctx.lineTo(fx * r + r * 0.045, -r * 0.08);
      ctx.lineTo(fx * r, r * 0.05);
      ctx.closePath();
      ctx.fill();
    }
    // Claw wisps reaching out of the cloak.
    ctx.strokeStyle = 'rgba(255, 120, 130, 0.8)';
    ctx.lineWidth = Math.max(1.8, tile * 0.045);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const reach = 1 + 0.16 * Math.sin(t * 8 + i * 1.3 + wobble);
        ctx.beginPath();
        ctx.moveTo(side * r * 0.8, r * (0.05 + i * 0.16));
        ctx.quadraticCurveTo(side * r * 1.12 * reach, r * (0.02 + i * 0.18),
          side * r * 1.3 * reach, r * (-0.08 + i * 0.2));
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawWraith(ctx, g, view, wraith, mode) {
  const tile = view.tile;
  const x = px(view, wraith.px);
  const y = py(view, wraith.py);
  if (mode === 'eyes') {
    // Only the eyes in the dark: scarier, and the fog stays honest.
    const cy = y + Math.sin(g.animT * 2.2 + wraith.wobble) * tile * 0.05;
    glowDot(ctx, x, cy, tile * 0.55, '255, 70, 70', 0.3);
    for (const side of [-1, 1]) {
      const ex = x + side * tile * 0.14;
      glowDot(ctx, ex, cy, tile * 0.2, '255, 92, 92', 0.9);
      ctx.fillStyle = '#ffd7d7';
      ctx.beginPath();
      ctx.ellipse(ex, cy, tile * 0.045, tile * 0.065, side * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  drawWraithFigure(ctx, x, y, tile, g.animT, wraith.hunting, wraith.wobble);
}

function drawMaze(ctx, g, view) {
  const { floor, player, explored } = g;
  const tile = view.tile;
  const pal = floor.spec.palette;
  const light = g.lightRadius;
  const brightness = (x, y) => {
    if (g.scrollT > 0) return 0.94;
    const d = Math.hypot(x - player.px, y - player.py);
    const lit = Math.max(0, Math.min(1, 1.18 - d / (light + 0.7)));
    const smooth = lit * lit * (3 - 2 * lit);
    if (smooth > 0.38) return 0.38 + smooth * 0.62;
    if (explored.has(cellKey(x, y))) return 0.38; // remembered, veiled dark
    return smooth;
  };

  // Floor tiles: inset stone slabs, shade varied by a fixed hash,
  // the odd carved rune catching the light.
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      const b = brightness(x, y);
      if (b <= 0.02) continue;
      const base = (x + y) % 2 === 0 ? pal.floorA : pal.floorB;
      const shade = 0.88 + cellHash(x, y) * 0.24;
      const rgb = mix([16, 12, 34], base, Math.min(1, b * shade + 0.12));
      ctx.fillStyle = rgba(rgb, 1);
      const left = view.ox + x * tile;
      const top = view.oy + y * tile;
      ctx.beginPath();
      ctx.roundRect(left + 1, top + 1, tile - 2, tile - 2, Math.min(6, tile * 0.14));
      ctx.fill();
      if (b > 0.45 && cellHash(x * 3 + 1, y * 5 + 2) > 0.9) {
        ctx.strokeStyle = 'rgba(' + pal.glow + ', ' + (0.22 * b).toFixed(3) + ')';
        ctx.lineWidth = 1.4;
        const cx = left + tile / 2;
        const cy = top + tile / 2;
        const rr = tile * 0.16;
        ctx.beginPath();
        ctx.moveTo(cx, cy - rr);
        ctx.lineTo(cx + rr * 0.7, cy);
        ctx.lineTo(cx, cy + rr);
        ctx.lineTo(cx - rr * 0.7, cy);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  // Walls as bevelled stone: shadow pass, body, lit edge. Each shared
  // edge drawn once (north + west, plus the outer south/east rims).
  const segments = [];
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      const b = Math.max(brightness(x, y),
        brightness(Math.min(x + 1, floor.cols - 1), y),
        brightness(x, Math.min(y + 1, floor.rows - 1)),
        brightness(Math.max(x - 1, 0), y),
        brightness(x, Math.max(y - 1, 0)));
      if (b <= 0.02) continue;
      const left = view.ox + x * tile;
      const top = view.oy + y * tile;
      if (hasWall(floor, x, y, DIRS[0])) segments.push([left, top, left + tile, top, b]);
      if (hasWall(floor, x, y, DIRS[3])) segments.push([left, top, left, top + tile, b]);
      if (y === floor.rows - 1 && hasWall(floor, x, y, DIRS[2])) {
        segments.push([left, top + tile, left + tile, top + tile, b]);
      }
      if (x === floor.cols - 1 && hasWall(floor, x, y, DIRS[1])) {
        segments.push([left + tile, top, left + tile, top + tile, b]);
      }
    }
  }
  ctx.lineCap = 'round';
  const thick = Math.max(3, tile * 0.17);
  for (const [x1, y1, x2, y2, b] of segments) {
    ctx.strokeStyle = 'rgba(5, 3, 14, ' + (0.55 * b).toFixed(3) + ')';
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + thick * 0.32);
    ctx.lineTo(x2, y2 + thick * 0.32);
    ctx.stroke();
  }
  for (const [x1, y1, x2, y2, b] of segments) {
    ctx.strokeStyle = rgba(mix(pal.wallDark, pal.wall, Math.min(1, b)), 0.35 + b * 0.65);
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  for (const [x1, y1, x2, y2, b] of segments) {
    if (b < 0.4) continue;
    ctx.strokeStyle = 'rgba(255, 244, 214, ' + (0.34 * b).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.4, thick * 0.3);
    ctx.beginPath();
    ctx.moveTo(x1, y1 - thick * 0.26);
    ctx.lineTo(x2, y2 - thick * 0.26);
    ctx.stroke();
  }
  return brightness;
}

function drawItems(ctx, g, view, brightness) {
  const { floor } = g;
  const tile = view.tile;
  const visible = (c) => brightness(c.x, c.y) > 0.22;
  for (const f of floor.fireflies) {
    if (f.taken || !visible(f)) continue;
    const x = px(view, f.x) + Math.sin(g.animT * 1.7 + f.x * 2.1) * tile * 0.12;
    const y = py(view, f.y) + Math.cos(g.animT * 2.3 + f.y * 1.3) * tile * 0.1;
    const tw = 0.55 + 0.45 * Math.sin(g.animT * 4 + f.x * 2.1 + f.y * 1.3);
    glowDot(ctx, x, y, tile * 0.34, '190, 242, 150', 0.55 * tw);
    ctx.fillStyle = 'rgba(230, 255, 190, ' + tw.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.2, tile * 0.07), 0, Math.PI * 2);
    ctx.fill();
    // Tiny wings, beating.
    ctx.strokeStyle = 'rgba(220, 252, 200, ' + (0.6 * tw).toFixed(3) + ')';
    ctx.lineWidth = 1.3;
    const flap = Math.sin(g.animT * 16 + f.x) * tile * 0.05;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + side * tile * 0.14, y - tile * 0.1 - flap,
        x + side * tile * 0.2, y - tile * 0.02);
      ctx.stroke();
    }
  }
  if (floor.oil && !floor.oil.taken && visible(floor.oil)) {
    const x = px(view, floor.oil.x);
    const y = py(view, floor.oil.y);
    drawOilIcon(ctx, x, y, tile * 0.34, g.animT);
    label(ctx, 'OIL', x, y - tile * 0.72, '#bae6fd');
  }
  if (floor.scroll && !floor.scroll.taken && visible(floor.scroll)) {
    const x = px(view, floor.scroll.x);
    const y = py(view, floor.scroll.y);
    drawScrollIcon(ctx, x, y, tile * 0.36, g.animT);
    label(ctx, 'MAP', x, y - tile * 0.72, '#f1f5f9');
  }
  if (floor.key && !floor.key.taken && visible(floor.key)) {
    const x = px(view, floor.key.x);
    const y = py(view, floor.key.y) + Math.sin(g.animT * 2.8) * tile * 0.05;
    // The key glints even in remembered dark: it is the objective.
    glowDot(ctx, x, y, tile * 1.05, '245, 197, 96', 0.8);
    drawKeyIcon(ctx, x, y, tile * 0.82, '#ffe9a8');
    const tw = 0.5 + 0.5 * Math.sin(g.animT * 3.8);
    sparkle(ctx, x + tile * 0.34, y - tile * 0.22, tile * 0.16, 0.4 + tw * 0.6);
    label(ctx, 'KEY', x, y - tile * 0.76, '#ffe9a8');
  }
  for (const shard of floor.shards) {
    if (!shard.taken && visible(shard)) {
      drawShardIcon(ctx, px(view, shard.x), py(view, shard.y), tile * 0.32, g.animT);
    }
  }
}

function drawParticles(ctx, g, view) {
  for (const p of g.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.beginPath();
    ctx.arc(px(view, p.x), py(view, p.y), p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Floating score text: +100 rises from every pickup.
function drawFloaters(ctx, g, view) {
  ctx.save();
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of g.floaters || []) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.fillText(f.text, px(view, f.x), py(view, f.y) - (1.1 - f.life) * view.tile * 0.9);
  }
  ctx.restore();
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function heartPath(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.85);
  ctx.bezierCurveTo(x - r * 1.25, y, x - r * 0.72, y - r * 1.05, x, y - r * 0.38);
  ctx.bezierCurveTo(x + r * 0.72, y - r * 1.05, x + r * 1.25, y, x, y + r * 0.85);
  ctx.closePath();
}

function drawHud(ctx, g) {
  ctx.save();
  const bar = ctx.createLinearGradient(0, 0, 0, HUD_H);
  bar.addColorStop(0, 'rgba(30, 22, 56, 0.97)');
  bar.addColorStop(1, 'rgba(18, 13, 38, 0.97)');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, HUD_H);
  ctx.lineTo(VIEW_W, HUD_H);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  // Floor name with a five-pip descent tracker under it.
  ctx.fillStyle = INK;
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText('Floor ' + (g.floorIndex + 1) + ' / 5 — ' + g.floor.spec.name, 20, 22);
  for (let i = 0; i < 5; i++) {
    const cx = 26 + i * 22;
    const cy = HUD_H - 13;
    if (i < g.floorIndex) diamond(ctx, cx, cy, 6, GOLD, null);
    else if (i === g.floorIndex) {
      glowDot(ctx, cx, cy, 13, '255, 200, 110', 0.8);
      diamond(ctx, cx, cy, 7, '#ffe9a8', '#fff6dd');
    } else diamond(ctx, cx, cy, 6, 'rgba(245, 197, 96, 0.22)', null);
  }

  let x = 372;
  for (let i = 0; i < SHARDS_PER_FLOOR; i++) {
    if (i < g.shardsHeld) drawShardIcon(ctx, x + i * 30, HUD_H / 2, 12, g.animT + i);
    else diamond(ctx, x + i * 30, HUD_H / 2, 11, 'rgba(255, 196, 107, 0.16)',
      'rgba(255, 196, 107, 0.45)');
  }
  x += SHARDS_PER_FLOOR * 30 + 6;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(g.shardsHeld + ' / ' + SHARDS_PER_FLOOR, x, HUD_H / 2);
  x += 56;
  const slots = Math.max(3, g.hearts);
  for (let i = 0; i < slots; i++) {
    const hx = x + i * 27;
    if (i < g.hearts) {
      glowDot(ctx, hx, HUD_H / 2, 16, '251, 113, 133', 0.5);
      const hg = ctx.createLinearGradient(hx, HUD_H / 2 - 11, hx, HUD_H / 2 + 11);
      hg.addColorStop(0, '#fda4af');
      hg.addColorStop(1, '#e11d48');
      ctx.fillStyle = hg;
      heartPath(ctx, hx, HUD_H / 2, 11);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(hx - 4, HUD_H / 2 - 5, 3, 2, -0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.4)';
      ctx.lineWidth = 1.6;
      heartPath(ctx, hx, HUD_H / 2, 11);
      ctx.stroke();
    }
  }
  x += slots * 27 + 12;
  if (g.floor.gate) {
    const lit = g.hasKey || g.floor.gate.open;
    if (lit) glowDot(ctx, x + 12, HUD_H / 2, 20, '245, 197, 96', 0.55);
    drawKeyIcon(ctx, x + 12, HUD_H / 2, 21, lit ? '#ffd97a' : 'rgba(233, 226, 255, 0.38)');
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = lit ? '#ffe9a8' : DIM;
    ctx.fillText(g.floor.gate.open ? 'gate open' : g.hasKey ? 'key held' : 'no key',
      x + 36, HUD_H / 2);
    x += 132;
  }
  // Timed boosts: icon, seconds, and a draining bar so the end is seen coming.
  const boost = (draw, seconds, total, color) => {
    draw(x + 11, HUD_H / 2 - 4);
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(Math.ceil(seconds) + 's', x + 28, HUD_H / 2 - 4);
    ctx.fillStyle = 'rgba(243, 234, 210, 0.18)';
    ctx.beginPath();
    ctx.roundRect(x, HUD_H - 14, 62, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, HUD_H - 14, 62 * Math.max(0, Math.min(1, seconds / total)), 5, 2.5);
    ctx.fill();
    x += 84;
  };
  if (g.oilT > 0) {
    boost((bx, by) => drawOilIcon(ctx, bx, by, 11, g.animT), g.oilT, 12, '#bae6fd');
  }
  if (g.scrollT > 0) {
    boost((bx, by) => drawScrollIcon(ctx, bx, by, 12, g.animT), g.scrollT, 9, '#f1f5f9');
  }

  ctx.textAlign = 'right';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(formatTime(g.elapsed) + '   ' + g.steps + ' steps   ' + g.score + ' pts',
    VIEW_W - 20, HUD_H / 2);
  ctx.restore();
}

function drawToast(ctx, g) {
  if (!g.toast || g.toast.t <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, g.toast.t);
  ctx.font = '600 23px Georgia, serif';
  const w = ctx.measureText(g.toast.text).width + 52;
  const cx = (VIEW_W - MAP_PANEL_W - 32) / 2;
  const cy = VIEW_H - 32;
  ctx.fillStyle = 'rgba(16, 11, 34, 0.88)';
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.6)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - 21, w, 42, 21);
  ctx.fill();
  ctx.stroke();
  drawShardIcon(ctx, cx - w / 2 + 24, cy, 9, g.animT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(g.toast.text, cx + 12, cy + 1);
  ctx.restore();
}

export function drawScene(ctx, g) {
  const view = computeView(g.floor);
  g.view = view;
  ctx.fillStyle = '#100c24';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (g.shake > 0) {
    // A short, sharp shudder when a wraith lands its bite.
    const s = g.shake * 7;
    ctx.translate(Math.sin(g.animT * 71) * s, Math.cos(g.animT * 83) * s * 0.7);
  }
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
  drawFloaters(ctx, g, view);
  ctx.restore();
  // Warm light pool around the lantern, darkness gathering beyond it.
  const cx = px(view, g.player.px);
  const cy = py(view, g.player.py);
  const flicker = 1 + Math.sin(g.animT * 11) * 0.02 + Math.sin(g.animT * 23 + 1.7) * 0.014;
  const warm = ctx.createRadialGradient(cx, cy, 0, cx, cy,
    view.tile * g.lightRadius * flicker);
  warm.addColorStop(0, 'rgba(255, 196, 110, 0.20)');
  warm.addColorStop(0.6, 'rgba(255, 176, 92, 0.08)');
  warm.addColorStop(1, 'rgba(255, 176, 92, 0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, HUD_H, VIEW_W - MAP_PANEL_W - 24, VIEW_H - HUD_H);
  const fall = ctx.createRadialGradient(cx, cy, view.tile * g.lightRadius * 0.6,
    cx, cy, view.tile * (g.lightRadius + 1.9));
  fall.addColorStop(0, 'rgba(9, 6, 22, 0)');
  fall.addColorStop(1, 'rgba(9, 6, 22, 0.48)');
  ctx.fillStyle = fall;
  ctx.fillRect(0, HUD_H, VIEW_W - MAP_PANEL_W - 24, VIEW_H - HUD_H);
  // Danger vignette: the edges of the world pulse red while hunted.
  if (g.danger > 0) {
    const pulse = 0.72 + 0.28 * Math.sin(g.animT * 6.5);
    const edge = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.54,
      VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.98);
    edge.addColorStop(0, 'rgba(190, 30, 45, 0)');
    edge.addColorStop(1, 'rgba(190, 30, 45, ' + (0.27 * g.danger * pulse).toFixed(3) + ')');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (g.hurtT > 0) {
    ctx.fillStyle = 'rgba(220, 38, 60, ' + (0.3 * Math.min(1, g.hurtT)).toFixed(3) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  drawSidePanel(ctx, g);
  drawHud(ctx, g);
  drawToast(ctx, g);
  if (g.fadeT > 0) {
    ctx.fillStyle = 'rgba(5, 3, 14, ' + Math.min(1, g.fadeT).toFixed(3) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

// ---- screens: title, pause, floor-clear, victory, game over ----

function panel(ctx, w, h) {
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  const body = ctx.createLinearGradient(x, y, x, y + h);
  body.addColorStop(0, 'rgba(34, 25, 64, 0.97)');
  body.addColorStop(1, 'rgba(20, 14, 42, 0.97)');
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 7, y + 7, w - 14, h - 14, 13);
  ctx.stroke();
  // Corner diamonds, like rivets on a treasure chest.
  for (const [cx, cy] of [[x + 18, y + 18], [x + w - 18, y + 18],
    [x + 18, y + h - 18], [x + w - 18, y + h - 18]]) {
    diamond(ctx, cx, cy, 6, GOLD, null);
  }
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
    const y = top + i * 35;
    ctx.fillStyle = DIM;
    ctx.textAlign = 'left';
    ctx.fillText(row[0], VIEW_W / 2 - 195, y);
    // Dotted leader between the name and its number.
    const nameW = ctx.measureText(row[0]).width;
    ctx.fillStyle = 'rgba(243, 234, 210, 0.3)';
    for (let dx = VIEW_W / 2 - 185 + nameW; dx < VIEW_W / 2 + 130; dx += 12) {
      ctx.beginPath();
      ctx.arc(dx, y + 6, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(row[1], VIEW_W / 2 + 195, y);
  });
  return top + rows.length * 35;
}

// Drifting embers for the title and victory screens. Positions come
// from a fixed hash so a frozen frame is always the same frame.
function driftingEmbers(ctx, t, count, area) {
  for (let i = 0; i < count; i++) {
    const hx = cellHash(i * 7 + 1, 13);
    const hy = cellHash(i * 11 + 3, 29);
    const speed = 0.014 + hx * 0.02;
    const yy = area.y + ((hy - t * speed) % 1 + 1) % 1 * area.h;
    const xx = area.x + hx * area.w + Math.sin(t * 0.9 + i * 1.7) * 14;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.6 + i * 2.3));
    glowDot(ctx, xx, yy, 9 + hx * 10, '255, 184, 77', 0.35 * tw);
    ctx.fillStyle = 'rgba(255, 214, 140, ' + (0.85 * tw).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(xx, yy, 1.6 + hx * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTitle(ctx, g) {
  // The first floor, dimmed, behind the title: a promise of the dark.
  // No labels back here — only the maze silhouette and its light.
  const view = computeView(g.floor);
  g.view = view;
  ctx.fillStyle = '#100c24';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const savedScroll = g.scrollT;
  g.scrollT = 1; // reveal the whole silhouette for the backdrop
  drawMaze(ctx, g, view);
  g.scrollT = savedScroll;
  const veil = ctx.createRadialGradient(VIEW_W / 2, 300, 120, VIEW_W / 2, 340, 760);
  veil.addColorStop(0, 'rgba(12, 9, 28, 0.62)');
  veil.addColorStop(1, 'rgba(10, 7, 24, 0.9)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  driftingEmbers(ctx, g.animT, 42, { x: 60, y: 30, w: VIEW_W - 120, h: VIEW_H - 60 });

  // The lantern itself, hanging over its own name.
  drawLantern(ctx, VIEW_W / 2, 104, 92, g.animT, 1, Math.sin(g.animT * 0.9) * 0.05);
  ctx.save();
  ctx.shadowColor = 'rgba(255, 176, 92, 0.55)';
  ctx.shadowBlur = 26;
  const titleGrad = ctx.createLinearGradient(0, 168, 0, 238);
  titleGrad.addColorStop(0, '#fff3c4');
  titleGrad.addColorStop(0.55, '#ffe9a8');
  titleGrad.addColorStop(1, '#e8a83e');
  centreText(ctx, 'LENTERA LABIRIN', 204, '700 74px Georgia, serif', titleGrad);
  ctx.restore();
  // Ornamental rule under the title.
  ctx.strokeStyle = 'rgba(245, 197, 96, 0.65)';
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2 + side * 26, 248);
    ctx.lineTo(VIEW_W / 2 + side * 300, 248);
    ctx.stroke();
  }
  diamond(ctx, VIEW_W / 2, 248, 8, GOLD, null);
  centreText(ctx, 'a lantern maze — light the way out, floor by floor', 282,
    'italic 24px Georgia, serif', DIM);
  centreText(ctx, 'Collect 3 ember shards on each floor, then reach the golden EXIT.',
    332, '600 21px system-ui, sans-serif');
  centreText(ctx, 'Five floors down. The wraiths are already awake.',
    362, '600 21px system-ui, sans-serif', DIM);

  // Legend chips: every icon the maze will show you, named.
  const legend = [
    ['shard', 'ember shard'], ['key', 'key'], ['oil', 'lantern oil'],
    ['map', 'map scroll'], ['wraith', 'wraith — run'],
  ];
  ctx.font = '600 17px system-ui, sans-serif';
  const widths = legend.map(([, text]) => ctx.measureText(text).width + 74);
  let lx = VIEW_W / 2 - widths.reduce((a, b) => a + b, 0) / 2;
  const ly = 432;
  legend.forEach(([kind, text], i) => {
    ctx.fillStyle = 'rgba(22, 16, 46, 0.82)';
    ctx.strokeStyle = 'rgba(245, 197, 96, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(lx + 4, ly - 27, widths[i] - 8, 54, 14);
    ctx.fill();
    ctx.stroke();
    const ix = lx + 34;
    if (kind === 'shard') drawShardIcon(ctx, ix, ly, 15, g.animT);
    if (kind === 'key') {
      glowDot(ctx, ix, ly, 24, '245, 197, 96', 0.5);
      drawKeyIcon(ctx, ix, ly, 30, '#ffd97a');
    }
    if (kind === 'oil') drawOilIcon(ctx, ix, ly + 2, 16, g.animT);
    if (kind === 'map') drawScrollIcon(ctx, ix, ly, 17, g.animT);
    if (kind === 'wraith') drawWraithFigure(ctx, ix, ly + 2, 40, g.animT, true, 0);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, lx + 60, ly);
    lx += widths[i];
  });

  centreText(ctx, 'WASD / arrows to walk · click a lit tile to path there · P pause · M mute',
    512, '600 19px system-ui, sans-serif', DIM);
  const pulse = 0.72 + 0.28 * Math.sin(g.animT * 2.4);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.shadowColor = 'rgba(255, 176, 92, 0.6)';
  ctx.shadowBlur = 16;
  centreText(ctx, 'Press Enter or click to light the lantern', 592,
    '700 30px Georgia, serif', GOLD);
  ctx.restore();
}

export function drawCard(ctx, g) {
  drawScene(ctx, g);
  ctx.fillStyle = 'rgba(10, 7, 24, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const b = g.breakdown || {};
  if (g.screen === 'pause') {
    panel(ctx, 540, 310);
    drawLantern(ctx, VIEW_W / 2, VIEW_H / 2 - 96, 56, g.animT, 1, 0);
    centreText(ctx, 'Paused', VIEW_H / 2 - 8, '700 46px Georgia, serif', '#ffe9a8');
    centreText(ctx, 'The lantern waits.', VIEW_H / 2 + 38,
      'italic 21px Georgia, serif', DIM);
    centreText(ctx, 'P or Enter to keep walking · R twice to restart the run',
      VIEW_H / 2 + 96, '600 18px system-ui, sans-serif');
    return;
  }
  if (g.screen === 'floorClear') {
    panel(ctx, 640, 460);
    driftingEmbers(ctx, g.animT, 26,
      { x: VIEW_W / 2 - 300, y: VIEW_H / 2 - 210, w: 600, h: 420 });
    centreText(ctx, 'Floor lit!', VIEW_H / 2 - 172, '700 54px Georgia, serif', '#ffe9a8');
    centreText(ctx, g.floor.spec.name + ' is behind you. One heart mended.',
      VIEW_H / 2 - 116, 'italic 20px Georgia, serif', DIM);
    const end = breakdownRows(ctx, [
      ['Ember shards', '+' + b.shards],
      ['Fireflies', '+' + b.fireflies],
      ['Floor bonus', '+' + b.floorBonus],
      ['Time bonus', '+' + b.timeBonus],
      ['Score so far', String(g.score)],
    ], VIEW_H / 2 - 60);
    centreText(ctx, 'Enter — down to floor ' + (g.floorIndex + 2), end + 46,
      '700 25px Georgia, serif', GOLD);
    return;
  }
  if (g.screen === 'victory') {
    panel(ctx, 680, 530);
    driftingEmbers(ctx, g.animT, 30,
      { x: VIEW_W / 2 - 320, y: VIEW_H / 2 - 245, w: 640, h: 490 });
    drawLantern(ctx, VIEW_W / 2 - 288, VIEW_H / 2 - 192, 52, g.animT, 1, 0);
    drawLantern(ctx, VIEW_W / 2 + 288, VIEW_H / 2 - 192, 52, g.animT + 2, -1, 0);
    ctx.save();
    ctx.shadowColor = 'rgba(255, 176, 92, 0.55)';
    ctx.shadowBlur = 22;
    centreText(ctx, 'THE LAST EMBER IS LIT', VIEW_H / 2 - 200,
      '700 43px Georgia, serif', '#ffe9a8');
    ctx.restore();
    centreText(ctx, 'Five floors, one small lantern, all the way out.',
      VIEW_H / 2 - 148, 'italic 21px Georgia, serif', DIM);
    const end = breakdownRows(ctx, [
      ['Time', formatTime(g.elapsed)],
      ['Steps', String(g.steps)],
      ['Ember shards', '+' + b.shards],
      ['Fireflies', '+' + b.fireflies],
      ['Floor bonuses', '+' + b.floorBonus],
      ['Time bonuses', '+' + b.timeBonus],
    ], VIEW_H / 2 - 104);
    ctx.strokeStyle = 'rgba(245, 197, 96, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2 - 195, end + 2);
    ctx.lineTo(VIEW_W / 2 + 195, end + 2);
    ctx.stroke();
    centreText(ctx, 'FINAL SCORE', end + 30, '700 17px system-ui, sans-serif', DIM);
    ctx.save();
    ctx.shadowColor = 'rgba(255, 176, 92, 0.65)';
    ctx.shadowBlur = 18;
    centreText(ctx, String(g.score), end + 72, '700 54px Georgia, serif', '#ffe9a8');
    ctx.restore();
    const pulse = 0.72 + 0.28 * Math.sin(g.animT * 2.4);
    ctx.globalAlpha = pulse;
    centreText(ctx, 'Enter — light it again', end + 122, '700 24px Georgia, serif', GOLD);
    ctx.globalAlpha = 1;
    return;
  }
  if (g.screen === 'gameOver') {
    panel(ctx, 620, 440);
    // The lantern, out: grey glass, a curl of smoke.
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2 - 138);
    ctx.strokeStyle = 'rgba(200, 200, 220, 0.5)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.bezierCurveTo(14, -52, -12, -66, 2, -86);
    ctx.bezierCurveTo(12, -100, 0, -108, 6, -122);
    ctx.stroke();
    ctx.fillStyle = 'rgba(90, 88, 110, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-20, -26);
    ctx.quadraticCurveTo(-28, 0, -20, 26);
    ctx.lineTo(20, 26);
    ctx.quadraticCurveTo(28, 0, 20, -26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a3a30';
    ctx.beginPath();
    ctx.roundRect(-24, 24, 48, 9, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-17, -36, 34, 11, 3);
    ctx.fill();
    ctx.restore();
    centreText(ctx, 'The lantern goes out', VIEW_H / 2 - 52,
      '700 46px Georgia, serif', '#fda4af');
    centreText(ctx, 'The wraiths keep floor ' + (g.floorIndex + 1) + ' tonight.',
      VIEW_H / 2 - 2, 'italic 20px Georgia, serif', DIM);
    const end = breakdownRows(ctx, [
      ['Time', formatTime(g.elapsed)],
      ['Steps', String(g.steps)],
      ['Score', String(g.score)],
    ], VIEW_H / 2 + 48);
    centreText(ctx, 'Enter — try again from floor 1', end + 52,
      '700 24px Georgia, serif', GOLD);
  }
}
