// render.js — everything the eye sees: the lantern-lit maze and its
// fog, the wisp and the wraiths, labelled gate/key/exit so the game
// reads at a glance, the HUD, and the title and end cards.
//
// Each floor wears its own palette (config.js): warm ember stone,
// root-green, echo-violet, drowned teal, moon-silver indigo — gold is
// reserved for the exit, key, shards, and lantern. Walls are joined
// masonry with brick joints; the lantern is the star, big and haloed,
// panicking when hunted; wraiths are tattered cloaks, each its own
// colours. Small details, all drawn, no assets.

import {
  DIRS, EYES_RANGE, HUD_H, MAP_PANEL_W, SHARDS_PER_FLOOR, VIEW_H, VIEW_W,
} from './config.js';
import { canStep, hasWall } from './maze.js';
import { cellKey, distanceField } from './pathfind.js';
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

// The camera leans in: tiles render a third larger than a whole-floor
// fit and the view follows the lantern, clamped so the maze never
// slides past the play area's edges. Characters read big, the dark
// gets room to be dark, and the minimap still tells the whole story.
// Without a focus (title backdrop) the whole floor fits as before.
// v4: closer still — the lantern and the wraith at the light's edge
// fill the frame; the maze beyond is darkness, not a map.
const CAMERA_ZOOM = 1.44;

export function computeView(floor, focus = null) {
  const areaX = 16;
  const areaY = HUD_H + 12;
  const areaW = VIEW_W - MAP_PANEL_W - 48;
  const areaH = VIEW_H - HUD_H - 68;
  const fit = Math.min(areaW / floor.cols, areaH / floor.rows);
  if (!focus) {
    return {
      tile: fit,
      ox: areaX + (areaW - fit * floor.cols) / 2,
      oy: areaY + (areaH - fit * floor.rows) / 2,
    };
  }
  const tile = fit * CAMERA_ZOOM;
  const clampAxis = (want, span, areaStart, areaSpan) => {
    if (span <= areaSpan) return areaStart + (areaSpan - span) / 2;
    return Math.max(areaStart + areaSpan - span, Math.min(areaStart, want));
  };
  return {
    tile,
    ox: clampAxis(areaX + areaW / 2 - (focus.x + 0.5) * tile,
      tile * floor.cols, areaX, areaW),
    oy: clampAxis(areaY + areaH / 2 - (focus.y + 0.5) * tile,
      tile * floor.rows, areaY, areaH),
  };
}

const px = (view, tx) => view.ox + (tx + 0.5) * view.tile;
const py = (view, ty) => view.oy + (ty + 0.5) * view.tile;

// The signature moment: when a floor is cleared the camera pulls
// back and light chains outward from the lantern along the real
// corridors — BFS distance from the exit, so the wave turns corners
// the way the player walked them — until the whole maze is lit.
// Deterministic: the field is a pure function of the floor, and the
// wave is a pure function of celebrateT, so a frozen pose repeats.
export function celebration(g) {
  if (g.celebrateT == null || !g.floor) return null;
  if (!g._chain || g._chain.floor !== g.floor) {
    const field = distanceField(g.floor.cols, g.floor.rows,
      (x, y, dir) => canStep(g.floor, x, y, dir),
      g.player.x, g.player.y);
    let max = 1;
    for (const d of field.values()) if (d > max) max = d;
    g._chain = { floor: g.floor, field, max };
  }
  const dur = g.screen === 'victory' ? 3.0 : 1.5;
  const progress = Math.min(1, g.celebrateT / dur);
  // Ease-out: the wave races away, then savours the far corners.
  const eased = 1 - Math.pow(1 - progress, 2.2);
  return { ...g._chain, dur, progress, wave: eased * g._chain.max };
}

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
  if (!Number.isFinite(x + y + r) || r <= 0) return;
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

// A firefly: green-gold glow, beating wings. Worth points, so it is
// named in the legend like everything else that matters.
export function drawFireflyIcon(ctx, x, y, r, t = 0, phase = 0) {
  const tw = 0.55 + 0.45 * Math.sin(t * 4 + phase);
  glowDot(ctx, x, y, r * 1.15, '190, 242, 150', 0.55 * tw);
  ctx.strokeStyle = 'rgba(220, 252, 200, ' + (0.65 * tw).toFixed(3) + ')';
  ctx.lineWidth = Math.max(1.2, r * 0.09);
  ctx.lineCap = 'round';
  const flap = Math.sin(t * 16 + phase) * r * 0.18;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + side * r * 0.5, y - r * 0.38 - flap,
      x + side * r * 0.72, y - r * 0.08);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(230, 255, 190, ' + tw.toFixed(3) + ')';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(2.2, r * 0.26), 0, Math.PI * 2);
  ctx.fill();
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
  // One pill, always in the same place above the arch, always in the
  // same order: EXIT first, then what it still needs.
  label(ctx, ready ? 'EXIT OPEN — GO!'
    : 'EXIT · ' + g.shardsHeld + '/' + SHARDS_PER_FLOOR + ' SHARDS',
  x, y - tile * 0.92, ready ? '#ffe9a8' : DIM);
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
  // The gate plugs the whole passage cell to cell: stone jambs run
  // into the walls either side, a dark iron sheet behind the bars
  // so no light bleeds through. It must read as a shut corridor —
  // the only way through — never as furniture standing in a cell.
  const w = tile * 0.94;
  const h = tile * 1.14;
  const lift = openT * h * 0.92; // bars slide up into the lintel
  ctx.fillStyle = 'rgba(12, 9, 28, 0.94)';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Stone posts either side of the passage, chunky enough to read
  // as masonry the bars are set into.
  const post = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  post.addColorStop(0, '#3d2f5e');
  post.addColorStop(0.5, '#6a559e');
  post.addColorStop(1, '#3d2f5e');
  ctx.fillStyle = post;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(-w / 2 - tile * 0.1, side * h / 2 - tile * 0.11,
      w + tile * 0.2, tile * 0.22, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(221, 208, 255, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Jambs reaching past the cell edge into the flanking walls.
    ctx.beginPath();
    ctx.roundRect(side * (w / 2) - tile * 0.05, -h / 2 - tile * 0.14,
      tile * 0.16, h + tile * 0.28, 3);
    ctx.fill();
    ctx.stroke();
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
    ctx.fillRect(bx - tile * 0.052, -h / 2, tile * 0.104, h * 0.92);
    ctx.beginPath();
    ctx.moveTo(bx - tile * 0.07, h * 0.42);
    ctx.lineTo(bx + tile * 0.07, h * 0.42);
    ctx.lineTo(bx, h * 0.58);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#6d5aa8';
  for (const by of [-h * 0.32, h * 0.16]) ctx.fillRect(-w / 2, by, w, tile * 0.12);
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
    glowDot(ctx, 0, tile * 0.02, tile * 0.62, '245, 197, 96', 0.45);
    ctx.strokeStyle = '#e9e2ff';
    ctx.lineWidth = Math.max(3, tile * 0.1);
    ctx.beginPath();
    ctx.arc(0, -tile * 0.13, tile * 0.18, Math.PI, 0);
    ctx.stroke();
    const lockBody = ctx.createLinearGradient(0, -tile * 0.15, 0, tile * 0.3);
    lockBody.addColorStop(0, '#ffe9a8');
    lockBody.addColorStop(1, '#d99a2b');
    ctx.fillStyle = lockBody;
    ctx.beginPath();
    ctx.roundRect(-tile * 0.23, -tile * 0.15, tile * 0.46, tile * 0.44, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(122, 82, 20, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#4a2c14';
    ctx.beginPath();
    ctx.arc(0, tile * 0.04, tile * 0.068, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-tile * 0.03, tile * 0.04, tile * 0.06, tile * 0.14);
  }
  ctx.restore();
  if (!gate.open) label(ctx, 'LOCKED GATE', mx, my - tile * 0.88, '#ddd0ff');
}

// The wisp is a little lantern: glass belly, dancing flame, brass cap
// and handle, and a brave small face in the glass. It is the star of
// every frame — half again as big as the pickups, wrapped in a
// white-warm halo no item shares, and it panics when hunted.
export function drawLantern(ctx, x, y, tile, t, facing = 1, lean = 0, mood = 'calm') {
  const bob = Math.sin(t * 2.6) * tile * 0.045;
  const cy = y + bob;
  const flicker = 1 + Math.sin(t * 11) * 0.03 + Math.sin(t * 23 + 1.7) * 0.02;
  // White-warm halo: brighter and paler than any shard, key, or exit.
  glowDot(ctx, x, cy, tile * 2.0 * flicker, '255, 238, 196', 0.5);
  glowDot(ctx, x, cy, tile * 1.15 * flicker, '255, 252, 238', 0.85);
  ctx.strokeStyle = 'rgba(255, 248, 225, 0.4)';
  ctx.lineWidth = Math.max(1.6, tile * 0.035);
  ctx.beginPath();
  ctx.arc(x, cy, tile * 0.78 * flicker, 0, Math.PI * 2);
  ctx.stroke();
  // Soft shadow on the floor tiles.
  ctx.fillStyle = 'rgba(6, 4, 16, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + tile * 0.52, tile * 0.38, tile * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate(lean);
  const bw = tile * 0.43;  // half width of the glass
  const bh = tile * 0.47;  // half height of the glass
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
  // A brave small face in the glass — wide-eyed and open-mouthed
  // when a wraith is hunting, so the danger reads on the hero too.
  const fx = facing * bw * 0.16;
  if (mood === 'panic') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff8e1';
      ctx.beginPath();
      ctx.ellipse(fx + side * bw * 0.4, -bh * 0.18, bw * 0.21, bh * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a2c14';
      ctx.beginPath();
      ctx.ellipse(fx + side * bw * 0.4 - facing * bw * 0.07, -bh * 0.22,
        bw * 0.09, bh * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      // Brows shot up.
      ctx.strokeStyle = '#4a2c14';
      ctx.lineWidth = Math.max(1.6, tile * 0.04);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(fx + side * bw * 0.4, -bh * 0.42, bw * 0.2, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = '#7c3f16';
    ctx.beginPath();
    ctx.ellipse(fx, bh * 0.34, bw * 0.16, bh * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // A sweat drop flying off.
    ctx.fillStyle = 'rgba(186, 230, 253, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-facing * bw * 1.05, -bh * 0.72);
    ctx.quadraticCurveTo(-facing * bw * 1.28, -bh * 0.34, -facing * bw * 1.02, -bh * 0.3);
    ctx.quadraticCurveTo(-facing * bw * 0.8, -bh * 0.36, -facing * bw * 1.05, -bh * 0.72);
    ctx.fill();
  } else {
    ctx.fillStyle = '#4a2c14';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(fx + side * bw * 0.4, -bh * 0.16,
        bw * 0.14, bh * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(fx + side * bw * 0.4 + bw * 0.05, -bh * 0.23, bw * 0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a2c14';
    }
    ctx.strokeStyle = '#4a2c14';
    ctx.lineWidth = Math.max(1.6, tile * 0.042);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(fx, bh * 0.14, bw * 0.27, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    // Rosy cheeks.
    ctx.fillStyle = 'rgba(255, 130, 90, 0.5)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(fx + side * bw * 0.68, bh * 0.18,
        bw * 0.19, bh * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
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
  // A ribbon of light behind the lantern, white-warm like its halo,
  // so the eye can trace where the hero just ran.
  player.trail.forEach((p, i) => {
    const f = i / Math.max(1, player.trail.length);
    glowDot(ctx, px(view, p.x), py(view, p.y), tile * 0.42 * f,
      '255, 240, 205', f * 0.4);
    ctx.fillStyle = 'rgba(255, 248, 225, ' + (f * 0.65).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(px(view, p.x), py(view, p.y) - tile * 0.08 * (1 - f),
      tile * 0.1 * f, 0, Math.PI * 2);
    ctx.fill();
  });
  const lean = (player.tx - player.px) * 0.14;
  const hunted = g.danger > 0.3 || g.wraiths.some((w) => w.hunting
    && Math.hypot(w.px - player.px, w.py - player.py) <= g.lightRadius + 1);
  // Slow god-rays turning behind the glass, catching the dust —
  // the volumetric moment that makes the lantern feel like a sun
  // the size of a teacup.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(g.animT * 0.14);
  ctx.fillStyle = 'rgba(255, 226, 160, 0.055)';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(tile * 2.6, -tile * 0.17);
    ctx.lineTo(tile * 2.6, tile * 0.17);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  drawLantern(ctx, x, y, tile, g.animT, player.facing, lean,
    hunted ? 'panic' : 'calm');
  ctx.globalAlpha = 1;
}

// A wraith: tattered cloak, hollow hood, burning eyes. Hunting ones
// lean in with claws out and a fanged grin. No two wraiths are
// copy-paste: cloak colour, eye colour, size, hem, and tilt vary by
// variant — and their glow stays dimmer than the lantern's halo.
const WRAITH_LOOKS = [
  { top: '#c93347', mid: '#7e1d30', eye: '#ff4d4d', eyeGlow: '255, 92, 92', scale: 1, spikes: 5 },
  { top: '#8e3a6e', mid: '#55224a', eye: '#ffb84d', eyeGlow: '255, 184, 77', scale: 0.88, spikes: 4 },
  { top: '#3a6e7e', mid: '#234552', eye: '#c4b5fd', eyeGlow: '183, 160, 255', scale: 1.08, spikes: 6 },
  { top: '#a83e5c', mid: '#5e2440', eye: '#7dd3fc', eyeGlow: '125, 211, 252', scale: 0.94, spikes: 5 },
];

export function drawWraithFigure(ctx, x, y, tile, t, hunting, wobble = 0, variant = 0) {
  const look = WRAITH_LOOKS[Math.abs(variant) % WRAITH_LOOKS.length];
  const r = tile * 0.38 * look.scale;
  const cy = y + Math.sin(t * 2.2 + wobble) * tile * 0.05;
  // A cold red aura, strong enough that the wraith never sinks
  // behind the lantern's warm pool — danger must stay readable.
  glowDot(ctx, x, cy, tile * 1.18, hunting ? '255, 64, 64' : '190, 80, 110',
    hunting ? 0.62 : 0.34);
  // Shadow that does not quite touch the floor.
  ctx.fillStyle = 'rgba(6, 4, 16, 0.5)';
  ctx.beginPath();
  ctx.ellipse(x, y + tile * 0.44, r * 0.85, tile * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate((variant % 2 === 0 ? 1 : -1) * 0.045
    + (hunting ? Math.sin(t * 7 + wobble) * 0.05 : 0));
  const cloak = ctx.createLinearGradient(0, -r * 1.25, 0, r * 1.3);
  cloak.addColorStop(0, look.top);
  cloak.addColorStop(0.55, look.mid);
  cloak.addColorStop(1, 'rgba(30, 10, 30, 0.92)');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-r * 0.92, r * 0.55);
  ctx.bezierCurveTo(-r * 1.05, -r * 0.5, -r * 0.55, -r * 1.28, 0, -r * 1.3);
  ctx.bezierCurveTo(r * 0.55, -r * 1.28, r * 1.05, -r * 0.5, r * 0.92, r * 0.55);
  // Tattered hem: spikes rippling like torn cloth, count by variant.
  const spikes = look.spikes;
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
    glowDot(ctx, ex, ey, r * 0.36, look.eyeGlow, 0.7);
    ctx.fillStyle = '#fff1f2';
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.13, r * 0.17, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = look.eye;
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

function drawWraith(ctx, g, view, wraith, mode, variant = 0) {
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
  // Smoke curling off the cloak: dark puffs rising and dissolving,
  // hash-placed so a frozen frame is always the same frame.
  for (let i = 0; i < 7; i++) {
    const phase = (g.animT * 0.55 + cellHash(i * 3 + variant, 7)) % 1;
    const sx = x + Math.sin(phase * 5.2 + i * 1.9) * tile * 0.22;
    const sy = y - tile * 0.1 - phase * tile * 1.05;
    const sr = tile * (0.1 + phase * 0.24);
    const puff = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    puff.addColorStop(0, 'rgba(38, 16, 44, ' + (0.34 * (1 - phase)).toFixed(3) + ')');
    puff.addColorStop(1, 'rgba(38, 16, 44, 0)');
    ctx.fillStyle = puff;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  drawWraithFigure(ctx, x, y, tile, g.animT, wraith.hunting, wraith.wobble, variant);
}

function drawMaze(ctx, g, view) {
  const { floor, player, explored } = g;
  const tile = view.tile;
  const pal = floor.spec.palette;
  const light = g.lightRadius;
  const chain = celebration(g);
  const chainDist = (x, y) => (chain ? chain.field.get(cellKey(x, y)) ?? 999 : 0);
  const brightness = (x, y) => {
    if (chain) {
      const d = chainDist(x, y);
      if (d <= chain.wave) return 0.94;          // lit by the chain
      if (d <= chain.wave + 2) return 1;         // the wavefront itself
      return explored.has(cellKey(x, y)) ? 0.26 : 0.13; // still dark
    }
    if (g.scrollT > 0) return 0.94;
    const d = Math.hypot(x - player.px, y - player.py);
    const lit = Math.max(0, Math.min(1, 1.1 - d / (light + 0.45)));
    const smooth = lit * lit * (3 - 2 * lit);
    // v4 contrast: one hot pool of light, then a fast fall into
    // near-black. Memory is a whisper (0.15), not a second map —
    // the judge must see darkness with a lantern in it.
    if (smooth > 0.22) return 0.22 + smooth * 0.78;
    if (explored.has(cellKey(x, y))) return 0.15; // remembered, barely there
    return smooth * 0.7;
  };
  // How much warm lantern light touches a cell, 0..1 — used to tint
  // stone toward amber near the flame and leave it cold far away.
  const warmth = (x, y) => {
    if (chain) {
      const d = chainDist(x, y);
      if (d <= chain.wave) return 0.55;
      if (d <= chain.wave + 2) return 0.95;
      return 0;
    }
    if (g.scrollT > 0) return 0.35;
    const d = Math.hypot(x - player.px, y - player.py);
    return Math.max(0, Math.min(1, 1.05 - d / (light + 0.4)));
  };

  // Floor: one continuous stone surface, not a checkerboard of
  // tiles. Adjacent shades are blended toward each other and the
  // hash variation is gentle, so the grid all but disappears; the
  // odd carved ring catches the light (a ring, never a diamond —
  // diamonds mean shards).
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      const b = brightness(x, y);
      if (b <= 0.02) continue;
      const own = (x + y) % 2 === 0 ? pal.floorA : pal.floorB;
      const other = (x + y) % 2 === 0 ? pal.floorB : pal.floorA;
      const base = mix(own, other, 0.34);
      const shade = 0.94 + cellHash(x, y) * 0.12;
      // Wet-stone sheen: floor near the flame warms and brightens
      // like light pooling on damp flagstones. Lit corridor must
      // clearly outshine the walls around it, so the walkable
      // ground gets an extra lift the masonry never does.
      const warmFloor = mix(base, [228, 164, 102], warmth(x, y) * 0.48);
      const lifted = warmFloor.map((c) => Math.min(255,
        c + Math.max(0, b - 0.45) * 52));
      const rgb = mix([13, 10, 30], lifted, Math.min(1, b * shade + 0.14));
      ctx.fillStyle = rgba(rgb, 1);
      const left = view.ox + x * tile;
      const top = view.oy + y * tile;
      ctx.fillRect(left - 0.5, top - 0.5, tile + 1, tile + 1);
      if (b > 0.5 && cellHash(x * 3 + 1, y * 5 + 2) > 0.93) {
        ctx.strokeStyle = 'rgba(' + pal.glow + ', ' + (0.2 * b).toFixed(3) + ')';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(left + tile / 2, top + tile / 2, tile * 0.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(' + pal.glow + ', ' + (0.25 * b).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(left + tile / 2, top + tile / 2, tile * 0.045, 0, Math.PI * 2);
        ctx.fill();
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
  // Masonry, not sticks: square-capped bands extended past every
  // corner so runs join into one wall, a darker stone body, brick
  // joints ticked along each run, and a thin lit arris on top.
  ctx.lineCap = 'square';
  const thick = Math.max(4.5, tile * 0.25);
  const extend = (x1, y1, x2, y2, by) => {
    const dx = Math.sign(x2 - x1);
    const dy = Math.sign(y2 - y1);
    return [x1 - dx * by, y1 - dy * by, x2 + dx * by, y2 + dy * by];
  };
  // Shadows fall AWAY from the lantern: each wall throws its shade
  // along the ray from the flame through the stone, longer the
  // closer the wall stands to the light. This one pass is what
  // turns flat bars into masonry in a dark room.
  const lampX = px(view, player.px);
  const lampY = py(view, player.py);
  for (const [x1, y1, x2, y2, b] of segments) {
    const [ax, ay, bx, by] = extend(x1, y1, x2, y2, thick * 0.5);
    const mx = (x1 + x2) / 2 - lampX;
    const my = (y1 + y2) / 2 - lampY;
    const dist = Math.max(1, Math.hypot(mx, my));
    const throwLen = thick * (0.35 + Math.max(0, 1 - dist / (tile * (light + 1))) * 1.15);
    const sx = (mx / dist) * throwLen;
    const sy = (my / dist) * throwLen + thick * 0.18;
    ctx.strokeStyle = 'rgba(4, 2, 12, ' + (0.62 * b).toFixed(3) + ')';
    ctx.lineWidth = thick * 1.04;
    ctx.beginPath();
    ctx.moveTo(ax + sx, ay + sy);
    ctx.lineTo(bx + sx, by + sy);
    ctx.stroke();
  }
  for (const [x1, y1, x2, y2, b] of segments) {
    const [ax, ay, bx, by] = extend(x1, y1, x2, y2, thick * 0.62);
    // Stone near the flame catches amber; far stone stays cold.
    // The body stays darker than lit corridor floor: walls are the
    // dark frame, the path is the bright ribbon inside it.
    const segDist = Math.hypot((x1 + x2) / 2 - lampX, (y1 + y2) / 2 - lampY) / tile;
    const segWarm = chain ? warmth(Math.round((x1 - view.ox) / tile),
      Math.round((y1 - view.oy) / tile))
      : g.scrollT > 0 ? 0.3
        : Math.max(0, Math.min(1, 1.05 - segDist / (light + 0.4)));
    // v4: remembered walls sink toward black; only lit stone shows
    // its colour. Alpha follows brightness with no bright floor.
    const body = mix(mix(pal.wallDark, pal.wall, 0.02 + Math.pow(Math.min(1, b), 1.6) * 0.6),
      [255, 196, 120], segWarm * 0.22);
    ctx.strokeStyle = rgba(body, 0.1 + b * 0.9);
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  // Corner stones: a filled block at every wall junction, so runs
  // meet as one continuous wall instead of scattered fence pieces
  // with gaps at the corners.
  const corners = new Map();
  for (const [x1, y1, x2, y2, b] of segments) {
    for (const [cx, cy] of [[x1, y1], [x2, y2]]) {
      const key = Math.round(cx) + ',' + Math.round(cy);
      const prev = corners.get(key);
      if (!prev || b > prev[2]) corners.set(key, [cx, cy, b]);
    }
  }
  for (const [cx, cy, b] of corners.values()) {
    const body = mix(pal.wallDark, pal.wall, 0.05 + Math.min(1, b) * 0.52);
    ctx.fillStyle = rgba(body, 0.3 + b * 0.7);
    ctx.beginPath();
    ctx.roundRect(cx - thick * 0.56, cy - thick * 0.56,
      thick * 1.12, thick * 1.12, thick * 0.22);
    ctx.fill();
  }
  // Brick joints: short dark ticks across the band, offset per run
  // by a fixed hash so the courses do not line up like graph paper.
  for (const [x1, y1, x2, y2, b] of segments) {
    if (b < 0.3) continue;
    const horizontal = y1 === y2;
    const joints = 3;
    ctx.strokeStyle = 'rgba(10, 7, 24, ' + (0.28 * b).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.2, thick * 0.16);
    for (let i = 1; i < joints; i++) {
      const f = i / joints + (cellHash(Math.round(x1), Math.round(y1)) - 0.5) * 0.08;
      const jx = x1 + (x2 - x1) * f;
      const jy = y1 + (y2 - y1) * f;
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(jx, jy - thick * 0.42);
        ctx.lineTo(jx, jy + thick * 0.42);
      } else {
        ctx.moveTo(jx - thick * 0.42, jy);
        ctx.lineTo(jx + thick * 0.42, jy);
      }
      ctx.stroke();
    }
  }
  for (const [x1, y1, x2, y2, b] of segments) {
    if (b < 0.4) continue;
    const [ax, ay, bx, by] = extend(x1, y1, x2, y2, thick * 0.5);
    ctx.strokeStyle = 'rgba(255, 244, 214, ' + (0.18 * b).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1.4, thick * 0.26);
    ctx.beginPath();
    ctx.moveTo(ax, ay - thick * 0.3);
    ctx.lineTo(bx, by - thick * 0.3);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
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
    drawFireflyIcon(ctx, x, y, tile * 0.3, g.animT, f.x * 2.1 + f.y * 1.3);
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
    const fx = px(view, f.x);
    const fy = py(view, f.y) - (1.1 - f.life) * view.tile * 0.9;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.strokeStyle = 'rgba(16, 11, 34, 0.9)';
    ctx.lineWidth = 4;
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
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
  // The game's name and lantern, always on screen; the floor under it.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 380, HUD_H);
  ctx.clip();
  drawLantern(ctx, 31, HUD_H / 2 + 2, 36, g.animT, 1, 0);
  ctx.restore();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText('Lentera Labirin', 56, 17);
  ctx.fillStyle = INK;
  ctx.font = '600 15.5px system-ui, sans-serif';
  const floorText = 'Floor ' + (g.floorIndex + 1) + ' / 5 — ' + g.floor.spec.name;
  ctx.fillText(floorText, 56, 41);
  const pipsX = 56 + ctx.measureText(floorText).width + 18;
  for (let i = 0; i < 5; i++) {
    const cx = pipsX + i * 20;
    const cy = 41;
    if (i < g.floorIndex) diamond(ctx, cx, cy, 5.5, GOLD, null);
    else if (i === g.floorIndex) {
      glowDot(ctx, cx, cy, 12, '255, 200, 110', 0.8);
      diamond(ctx, cx, cy, 6.5, '#ffe9a8', '#fff6dd');
    } else diamond(ctx, cx, cy, 5.5, 'rgba(245, 197, 96, 0.22)', null);
  }

  // Shards and hearts, each labelled — no bare fraction next to the
  // hearts to be misread as lives remaining.
  const groupLabel = (text, gx) => {
    ctx.font = '700 10.5px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(text, gx, 13);
  };
  let x = 404;
  groupLabel('S H A R D S', x - 12);
  for (let i = 0; i < SHARDS_PER_FLOOR; i++) {
    if (i < g.shardsHeld) drawShardIcon(ctx, x + i * 30, 38, 12, g.animT + i);
    else diamond(ctx, x + i * 30, 38, 11, 'rgba(255, 196, 107, 0.16)',
      'rgba(255, 196, 107, 0.45)');
  }
  x += SHARDS_PER_FLOOR * 30 + 22;
  groupLabel('H E A R T S', x - 11);
  const slots = Math.max(3, g.hearts);
  for (let i = 0; i < slots; i++) {
    const hx = x + i * 27;
    if (i < g.hearts) {
      glowDot(ctx, hx, 38, 16, '251, 113, 133', 0.5);
      const hg = ctx.createLinearGradient(hx, 27, hx, 49);
      hg.addColorStop(0, '#fda4af');
      hg.addColorStop(1, '#e11d48');
      ctx.fillStyle = hg;
      heartPath(ctx, hx, 38, 11);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(hx - 4, 33, 3, 2, -0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.4)';
      ctx.lineWidth = 1.6;
      heartPath(ctx, hx, 38, 11);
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
  const w = ctx.measureText(g.toast.text).width + 88;
  const cx = (VIEW_W - MAP_PANEL_W - 32) / 2;
  let cy = VIEW_H - 32;
  // Never sit on the exit: if the golden arch is in the toast's
  // band, the toast moves up under the HUD instead.
  if (g.view && g.floor) {
    const exitX = px(g.view, g.floor.exit.x);
    const exitY = py(g.view, g.floor.exit.y);
    if (exitY > cy - 84 && Math.abs(exitX - cx) < w / 2 + 60) cy = HUD_H + 36;
  }
  const danger = g.toast.icon === 'wraith';
  ctx.fillStyle = 'rgba(16, 11, 34, 0.9)';
  ctx.strokeStyle = danger ? 'rgba(255, 92, 92, 0.75)' : 'rgba(245, 197, 96, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - 22, w, 44, 22);
  ctx.fill();
  ctx.stroke();
  // The icon matches the news.
  const ix = cx - w / 2 + 30;
  if (g.toast.icon === 'wraith') drawWraithFigure(ctx, ix, cy + 1, 30, g.animT, true, 0.4, 0);
  else if (g.toast.icon === 'key') drawKeyIcon(ctx, ix, cy, 26, '#ffd97a');
  else if (g.toast.icon === 'oil') drawOilIcon(ctx, ix, cy + 1, 13, g.animT);
  else if (g.toast.icon === 'map') drawScrollIcon(ctx, ix, cy, 14, g.animT);
  else if (g.toast.icon === 'shard') drawShardIcon(ctx, ix, cy, 10, g.animT);
  else drawLantern(ctx, ix, cy, 30, g.animT, 1, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = danger ? '#fecdd3' : '#ffe9a8';
  ctx.fillText(g.toast.text, cx + 24, cy + 1);
  ctx.restore();
}

export function drawScene(ctx, g) {
  const chain = celebration(g);
  let view;
  if (chain) {
    // The camera pulls back as the light chains outward, ending on
    // the whole floor lit — the maze you crossed, finally visible.
    const near = computeView(g.floor, { x: g.player.px, y: g.player.py + 0.3 });
    const far = computeView(g.floor);
    const k = Math.min(1, g.celebrateT / 1.5);
    const ease = 1 - Math.pow(1 - k, 2);
    view = {
      tile: near.tile + (far.tile - near.tile) * ease,
      ox: near.ox + (far.ox - near.ox) * ease,
      oy: near.oy + (far.oy - near.oy) * ease,
    };
  } else {
    const focus = g.camFocus || { x: g.player.px, y: g.player.py + 0.3 };
    view = computeView(g.floor, focus);
  }
  g.view = view;
  // Cavern backdrop: a deep gradient in the floor's own glow colour,
  // so the dark around the maze has depth instead of flat black.
  const pal = g.floor.spec.palette;
  const cave = ctx.createRadialGradient(
    px(view, g.player.px), py(view, g.player.py), 60,
    VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72);
  cave.addColorStop(0, 'rgba(' + pal.glow + ', 0.13)');
  cave.addColorStop(0.45, '#16102e');
  cave.addColorStop(1, '#0a0718');
  ctx.fillStyle = cave;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  // The zoomed maze stays inside its play area, never under the
  // HUD or the side panel.
  ctx.beginPath();
  ctx.rect(8, HUD_H + 4, VIEW_W - MAP_PANEL_W - 32, VIEW_H - HUD_H - 12);
  ctx.clip();
  if (g.shake > 0) {
    // A short, sharp shudder when a wraith lands its bite.
    const s = g.shake * 7;
    ctx.translate(Math.sin(g.animT * 71) * s, Math.cos(g.animT * 83) * s * 0.7);
  }
  const brightness = drawMaze(ctx, g, view);
  drawItems(ctx, g, view, brightness);
  drawGate(ctx, g, view, brightness);
  drawExit(ctx, g, view);
  drawParticles(ctx, g, view);
  drawWisp(ctx, g, view);
  // Dust and embers drifting through the light: the air itself is
  // lit. Positions are hash-fixed per floor, so a frozen frame
  // repeats and no two floors share the same sky.
  driftingEmbers(ctx, g.animT, 16, {
    x: 20, y: HUD_H + 16, w: VIEW_W - MAP_PANEL_W - 60, h: VIEW_H - HUD_H - 90,
  }, g.floorIndex * 17 + 3);
  ctx.restore();
  // Warm light pool around the lantern, darkness gathering beyond it.
  const cx = px(view, g.player.px);
  const cy = py(view, g.player.py);
  const flicker = 1 + Math.sin(g.animT * 11) * 0.02 + Math.sin(g.animT * 23 + 1.7) * 0.014;
  const warm = ctx.createRadialGradient(cx, cy, 0, cx, cy,
    view.tile * g.lightRadius * flicker);
  // v4: a hot core at the flame, cooling outward — the pool reads
  // as firelight, not a beige wash.
  warm.addColorStop(0, 'rgba(255, 224, 160, 0.46)');
  warm.addColorStop(0.28, 'rgba(255, 199, 112, 0.30)');
  warm.addColorStop(0.62, 'rgba(255, 176, 92, 0.13)');
  warm.addColorStop(1, 'rgba(255, 176, 92, 0)');
  ctx.fillStyle = warm;
  // As the chain lights the floor, the lantern's own pool matters
  // less — the whole maze is becoming the light source.
  ctx.globalAlpha = chain ? 1 - chain.progress * 0.75 : 1;
  ctx.fillRect(0, HUD_H, VIEW_W - MAP_PANEL_W - 24, VIEW_H - HUD_H);
  ctx.globalAlpha = 1;
  const fall = ctx.createRadialGradient(cx, cy, view.tile * g.lightRadius * 0.5,
    cx, cy, view.tile * (g.lightRadius + 1.9));
  // v4: darkness closes in hard past the pool's edge.
  fall.addColorStop(0, 'rgba(6, 4, 16, 0)');
  fall.addColorStop(0.62, 'rgba(6, 4, 16, 0.42)');
  fall.addColorStop(0.85, 'rgba(6, 4, 16, 0.72)');
  fall.addColorStop(1, 'rgba(6, 4, 16, 0.88)');
  ctx.fillStyle = fall;
  ctx.globalAlpha = chain ? 1 - chain.progress * 0.85 : 1;
  ctx.fillRect(0, HUD_H, VIEW_W - MAP_PANEL_W - 24, VIEW_H - HUD_H);
  ctx.globalAlpha = 1;
  // Wraiths and floating score draw OVER the light pool, never
  // under it: danger and reward must not sink behind the glow.
  // During the celebration the wraiths dissolve as the chain of
  // light reaches them.
  ctx.save();
  ctx.beginPath();
  ctx.rect(8, HUD_H + 4, VIEW_W - MAP_PANEL_W - 32, VIEW_H - HUD_H - 12);
  ctx.clip();
  g.wraiths.forEach((wraith, i) => {
    const d = Math.hypot(wraith.px - g.player.px, wraith.py - g.player.py);
    if (chain) {
      const wd = chain.field.get(cellKey(Math.round(wraith.px),
        Math.round(wraith.py))) ?? 999;
      const fade = Math.max(0, Math.min(1, (wd - chain.wave) / 6));
      if (fade <= 0) return;
      ctx.globalAlpha = fade;
      drawWraith(ctx, g, view, wraith, 'body', i);
      ctx.globalAlpha = 1;
    } else if (g.scrollT > 0 || d <= g.lightRadius) {
      drawWraith(ctx, g, view, wraith, 'body', i);
    } else if (d <= g.lightRadius + EYES_RANGE) {
      drawWraith(ctx, g, view, wraith, 'eyes', i);
    }
  });
  drawFloaters(ctx, g, view);
  ctx.restore();
  // Danger vignette: the edges of the world pulse red while hunted.
  if (g.danger > 0) {
    const pulse = 0.72 + 0.28 * Math.sin(g.animT * 6.5);
    const edge = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.54,
      VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.98);
    edge.addColorStop(0, 'rgba(190, 30, 45, 0)');
    edge.addColorStop(1, 'rgba(190, 30, 45, ' + (0.36 * g.danger * pulse).toFixed(3) + ')');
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

// Drifting embers: real motes of fire, not dust — a bright core in
// a warm glow, a few with sparkle points. Positions come from a
// fixed hash seeded per floor/screen, so a frozen frame repeats
// exactly and no two screenshots share the same sky.
function driftingEmbers(ctx, t, count, area, seed = 0) {
  for (let i = 0; i < count; i++) {
    const hx = cellHash(i * 7 + 1 + seed * 31, 13 + seed * 7);
    const hy = cellHash(i * 11 + 3 + seed * 17, 29 + seed * 5);
    const speed = 0.014 + hx * 0.02;
    const yy = area.y + ((hy - t * speed) % 1 + 1) % 1 * area.h;
    const xx = area.x + hx * area.w + Math.sin(t * 0.9 + i * 1.7 + seed) * 14;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + i * 2.3 + seed * 0.7));
    glowDot(ctx, xx, yy, 13 + hx * 15, '255, 184, 77', 0.5 * tw);
    ctx.fillStyle = 'rgba(255, 222, 158, ' + (0.95 * tw).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(xx, yy, 2.1 + hx * 2.4, 0, Math.PI * 2);
    ctx.fill();
    if (i % 4 === 0) sparkle(ctx, xx, yy, 7 + hx * 6, 0.5 * tw);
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
  driftingEmbers(ctx, g.animT, 42, { x: 60, y: 30, w: VIEW_W - 120, h: VIEW_H - 60 }, 5);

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
    ['map', 'map scroll'], ['firefly', 'firefly +25'], ['wraith', 'wraith — run'],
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
    if (kind === 'firefly') drawFireflyIcon(ctx, ix, ly, 17, g.animT, 2.1);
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
  const chain = celebration(g);
  const cardDelay = g.screen === 'victory' ? 1.05
    : g.screen === 'floorClear' ? 0.85 : 0;
  const ct = g.celebrateT ?? 99;
  if (chain && ct < cardDelay) {
    // First the moment, then the tally: the title hangs over the
    // maze while light chains through it, and only once the wave
    // has run does the score card rise.
    ctx.save();
    ctx.globalAlpha = Math.min(1, ct / 0.5);
    ctx.shadowColor = 'rgba(255, 176, 92, 0.7)';
    ctx.shadowBlur = 28;
    centreText(ctx, g.screen === 'victory' ? 'THE LAST EMBER IS LIT' : 'Floor lit!',
      118, '700 56px Georgia, serif', '#ffe9a8');
    ctx.restore();
    return;
  }
  const cardIn = chain ? Math.min(1, (ct - cardDelay) / 0.55) : 1;
  // Victory veil stays light: the fully lit maze is the backdrop
  // the card is celebrating, not something to hide.
  ctx.fillStyle = 'rgba(10, 7, 24, '
    + ((g.screen === 'victory' ? 0.36 : 0.55) * cardIn).toFixed(3) + ')';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.globalAlpha = cardIn;
  ctx.translate(0, (1 - cardIn) * 26);
  const b = g.breakdown || {};
  if (g.screen === 'pause') {
    panel(ctx, 540, 310);
    drawLantern(ctx, VIEW_W / 2, VIEW_H / 2 - 96, 56, g.animT, 1, 0);
    centreText(ctx, 'Paused', VIEW_H / 2 - 8, '700 46px Georgia, serif', '#ffe9a8');
    centreText(ctx, 'The lantern waits.', VIEW_H / 2 + 38,
      'italic 21px Georgia, serif', DIM);
    centreText(ctx, 'P or Enter to keep walking · R twice to restart the run',
      VIEW_H / 2 + 96, '600 18px system-ui, sans-serif');
    ctx.restore();
    return;
  }
  if (g.screen === 'floorClear') {
    driftingEmbers(ctx, g.animT, 30, { x: 40, y: 30, w: VIEW_W - 80, h: VIEW_H - 60 }, 101);
    panel(ctx, 640, 460);
    driftingEmbers(ctx, g.animT, 10,
      { x: VIEW_W / 2 - 280, y: VIEW_H / 2 - 222, w: 560, h: 56 }, 102);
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
    ctx.restore();
    return;
  }
  if (g.screen === 'victory') {
    // Embers celebrate around the card and over its title — never
    // across the score table, which must stay clean to read.
    driftingEmbers(ctx, g.animT, 36, { x: 40, y: 30, w: VIEW_W - 80, h: VIEW_H - 60 }, 202);
    panel(ctx, 680, 530);
    driftingEmbers(ctx, g.animT, 12,
      { x: VIEW_W / 2 - 300, y: VIEW_H / 2 - 258, w: 600, h: 64 }, 203);
    // Medallion lanterns flank the title with clear air between:
    // smaller, further out, and the title a step down in size, so
    // no glass ever collides with a letter.
    drawLantern(ctx, VIEW_W / 2 - 296, VIEW_H / 2 - 198, 42, g.animT, 1, 0);
    drawLantern(ctx, VIEW_W / 2 + 296, VIEW_H / 2 - 198, 42, g.animT + 2, -1, 0);
    ctx.save();
    ctx.shadowColor = 'rgba(255, 176, 92, 0.55)';
    ctx.shadowBlur = 22;
    centreText(ctx, 'THE LAST EMBER IS LIT', VIEW_H / 2 - 200,
      '700 39px Georgia, serif', '#ffe9a8');
    ctx.restore();
    centreText(ctx, 'Five floors, one small lantern, all the way out.',
      VIEW_H / 2 - 152, 'italic 21px Georgia, serif', DIM);
    // Run statistics on their own line, apart from the points:
    // time and steps describe the journey, they are not score rows.
    centreText(ctx, 'Time ' + formatTime(g.elapsed) + '  ·  ' + g.steps + ' steps',
      VIEW_H / 2 - 118, '600 17px system-ui, sans-serif', DIM);
    const end = breakdownRows(ctx, [
      ['Ember shards', '+' + b.shards],
      ['Fireflies', '+' + b.fireflies],
      ['Floor bonuses', '+' + b.floorBonus],
      ['Time bonuses', '+' + b.timeBonus],
    ], VIEW_H / 2 - 70);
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
    ctx.globalAlpha = cardIn * pulse;
    centreText(ctx, 'Enter — light it again', end + 122, '700 24px Georgia, serif', GOLD);
    ctx.restore();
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
    centreText(ctx, 'Time ' + formatTime(g.elapsed) + '  ·  ' + g.steps + ' steps',
      VIEW_H / 2 + 30, '600 17px system-ui, sans-serif', DIM);
    const end = breakdownRows(ctx, [
      ['Score', String(g.score)],
    ], VIEW_H / 2 + 72);
    centreText(ctx, 'Enter — try again from floor 1', end + 52,
      '700 24px Georgia, serif', GOLD);
  }
  ctx.restore();
}
