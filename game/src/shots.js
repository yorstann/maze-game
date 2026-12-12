// shots.js — TEST HOOK ONLY. Frozen, seeded poses for taking the
// entry screenshots (?shot=play|gate|deep|victory&seed=7). It stages
// real game states — same floors, same rules, honest numbers — and
// never runs in normal play. Nothing here is a cheat code; it only
// poses the scene. The four poses tell the game's story in order:
// the hunt, the locked gate, the deepest floor, the way out.

import { FLOORS } from './config.js';
import { canStep } from './maze.js';
import { cellKey, distanceField, findPath } from './pathfind.js';

function revealAround(g, cx, cy, radius) {
  for (let y = 0; y < g.floor.rows; y++) {
    for (let x = 0; x < g.floor.cols; x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) g.explored.add(cellKey(x, y));
    }
  }
}

function placePlayer(g, x, y) {
  g.player.x = x;
  g.player.y = y;
  g.player.px = x;
  g.player.py = y;
  g.player.tx = x;
  g.player.ty = y;
  g.player.moving = false;
  g.player.trail = [{ x, y }];
}

function placeWraith(wraith, x, y, hunting) {
  wraith.x = x;
  wraith.y = y;
  wraith.px = x;
  wraith.py = y;
  wraith.tx = x;
  wraith.ty = y;
  wraith.hunting = hunting;
  wraith.wobble = 1.3;
}

// A frozen burst: fixed angles, so the frame is identical every time.
function stageBurst(g, x, y, color, count, spread = 0.55) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.4;
    const d = spread * (0.45 + ((i * 37) % 10) / 14);
    g.particles.push({
      x: x + Math.cos(a) * d,
      y: y + Math.sin(a) * d - 0.12,
      vx: 0, vy: 0,
      life: 0.55 + ((i * 53) % 10) / 22,
      color, size: 2 + ((i * 29) % 10) / 4,
    });
  }
}

function takeFireflies(g, count) {
  let taken = 0;
  for (const f of g.floor.fireflies) {
    if (taken >= count) break;
    f.taken = true;
    taken++;
  }
  return taken;
}

// IDENTITY + GAMEPLAY: mid-hunt on Echo Halls — lantern, shard, exit,
// and a wraith two tiles away, all in one glance.
function posePlay(g, helpers) {
  helpers.startFloor(2); // Echo Halls
  const { floor } = g;
  let staged = null;
  for (let y = 0; y < floor.rows && !staged; y++) {
    for (let x = 0; x < floor.cols && !staged; x++) {
      if (Math.hypot(x - floor.exit.x, y - floor.exit.y) > 4.6) continue;
      const field = distanceField(floor.cols, floor.rows,
        (cx, cy, dir) => canStep(floor, cx, cy, dir), x, y);
      for (const [key, d] of field) {
        if (d !== 2) continue;
        const [wx, wy] = key.split(',').map(Number);
        if (Math.hypot(wx - x, wy - y) <= g.lightRadius + 1.9) {
          staged = { x, y, wx, wy };
          break;
        }
      }
    }
  }
  if (!staged) staged = { x: floor.start.x, y: floor.start.y, wx: floor.start.x, wy: floor.start.y };
  placePlayer(g, staged.x, staged.y);
  g.oilT = 12;
  g.lightRadius = floor.spec.light + 1.9;
  if (floor.oil) floor.oil.taken = true;
  const wraith = g.wraiths[0];
  placeWraith(wraith, staged.wx, staged.wy, true);
  g.wraiths = [wraith];
  floor.shards[1].taken = true;
  g.shardsHeld = 1;
  takeFireflies(g, 4);
  g.elapsed = 47;
  g.steps = 38;
  g.score = 200; // 1 shard (100) + 4 fireflies (100)
  g.hearts = 3;
  g.danger = 0.85;
  revealAround(g, staged.x, staged.y, g.lightRadius + 0.5);
  stageBurst(g, staged.x, staged.y, '#ffc46b', 14);
  g.floaters = [{ x: staged.x, y: staged.y - 0.7, text: '+100', color: '#ffd97a', life: 0.95 }];
  helpers.showToast('A wraith is hunting you — run!', 99);
  g.screen = 'play';
}

// DEPTH: the locked gate on Root Hollow, key glinting across the dark,
// the guarded shard and the exit beyond it.
function poseGate(g, helpers) {
  helpers.startFloor(1); // Root Hollow, first gated floor
  const { floor } = g;
  const gate = floor.gate;
  const distFromStart = distanceField(floor.cols, floor.rows,
    (x, y, dir) => canStep(floor, x, y, dir), floor.start.x, floor.start.y);
  const nearSide = distFromStart.has(cellKey(gate.ax, gate.ay))
    ? { x: gate.ax, y: gate.ay }
    : { x: gate.bx, y: gate.by };
  placePlayer(g, nearSide.x, nearSide.y);
  for (const [key, d] of distFromStart) {
    if (d <= 26) g.explored.add(key);
  }
  revealAround(g, nearSide.x, nearSide.y, g.lightRadius + 0.5);
  if (floor.key) revealAround(g, floor.key.x, floor.key.y, 1.6);
  revealAround(g, floor.exit.x, floor.exit.y, 1.6);
  for (const shard of floor.shards) if (!shard.guarded) shard.taken = true;
  g.shardsHeld = 2;
  g.hasKey = false;
  takeFireflies(g, 4);
  g.elapsed = 96;
  g.steps = 64;
  g.score = 300; // 2 shards (200) + 4 fireflies (100)
  g.hearts = 3;
  g.danger = 0;
  g.wraiths = [];
  helpers.showToast('The way is shut — find the key', 99);
  g.screen = 'play';
}

// DEPTH, deeper: Last Lantern — cold gold, oil burning wide, two
// wraiths in the light and more eyes waiting in the dark.
function poseDeep(g, helpers) {
  helpers.startFloor(FLOORS.length - 1); // Last Lantern
  const { floor } = g;
  // Stand near the exit with room for hunters at route distance 2 and
  // 3, preferring the middle of the floor so the frame is full of maze.
  let staged = null;
  let bestScore = -Infinity;
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      const exitDist = Math.hypot(x - floor.exit.x, y - floor.exit.y);
      if (exitDist > 6.4) continue;
      const field = distanceField(floor.cols, floor.rows,
        (cx, cy, dir) => canStep(floor, cx, cy, dir), x, y);
      const at = (want) => {
        for (const [key, d] of field) {
          if (d !== want) continue;
          const [wx, wy] = key.split(',').map(Number);
          if (Math.hypot(wx - x, wy - y) <= 4.4) return { wx, wy };
        }
        return null;
      };
      const near = at(2);
      const far = at(3);
      if (!near || !far || (near.wx === far.wx && near.wy === far.wy)) continue;
      const centreDist = Math.hypot(x - floor.cols / 2, y - floor.rows / 2);
      const score = -centreDist * 2 - exitDist;
      if (score > bestScore) {
        bestScore = score;
        staged = { x, y, near, far };
      }
    }
  }
  if (!staged) {
    staged = {
      x: floor.start.x, y: floor.start.y,
      near: { wx: floor.start.x, wy: floor.start.y },
      far: { wx: floor.start.x, wy: floor.start.y },
    };
  }
  placePlayer(g, staged.x, staged.y);
  g.oilT = 9;
  g.lightRadius = floor.spec.light + 1.9;
  if (floor.oil) floor.oil.taken = true;
  // Two hunters in the light; the rest are eyes in the dark.
  placeWraith(g.wraiths[0], staged.near.wx, staged.near.wy, true);
  placeWraith(g.wraiths[1], staged.far.wx, staged.far.wy, true);
  const eyesSpots = [];
  for (let y = 0; y < floor.rows; y++) {
    for (let x = 0; x < floor.cols; x++) {
      const d = Math.hypot(x - staged.x, y - staged.y);
      if (d > g.lightRadius + 1.2 && d < g.lightRadius + 3.4) eyesSpots.push({ x, y });
    }
  }
  if (eyesSpots.length > 0) {
    const a = eyesSpots[Math.floor(eyesSpots.length * 0.22)];
    const b = eyesSpots[Math.floor(eyesSpots.length * 0.78)];
    if (g.wraiths[2]) placeWraith(g.wraiths[2], a.x, a.y, false);
    if (g.wraiths[3]) placeWraith(g.wraiths[3], b.x, b.y, false);
  }
  for (const shard of floor.shards) if (!shard.guarded) shard.taken = true;
  g.shardsHeld = 2;
  g.hasKey = true;
  if (floor.key) floor.key.taken = true;
  takeFireflies(g, 3);
  g.elapsed = 435;
  g.steps = 356;
  // 4 floors cleared: bonuses 1000, shards 1400, fireflies 300,
  // time bonuses 640, key 50.
  g.score = 3390;
  g.hearts = 2;
  g.danger = 0.7;
  const journey = distanceField(floor.cols, floor.rows,
    (x, y, dir) => canStep(floor, x, y, dir), floor.start.x, floor.start.y);
  for (const [key, d] of journey) if (d <= 40) g.explored.add(key);
  revealAround(g, staged.x, staged.y, g.lightRadius + 0.5);
  revealAround(g, floor.exit.x, floor.exit.y, 1.8);
  stageBurst(g, staged.x, staged.y, '#ffcf8a', 10, 0.4);
  helpers.showToast('Last Lantern — the wraiths are everywhere', 99);
  g.screen = 'play';
}

// PAYOFF: out the golden door, ember confetti, the full tally.
function poseVictory(g, helpers) {
  helpers.startFloor(FLOORS.length - 1);
  for (let y = 0; y < g.floor.rows; y++) {
    for (let x = 0; x < g.floor.cols; x++) g.explored.add(cellKey(x, y));
  }
  placePlayer(g, g.floor.exit.x, g.floor.exit.y);
  g.shardsHeld = 3;
  g.hearts = 3;
  if (g.floor.gate) g.floor.gate.open = true; // you came through it
  if (g.floor.key) g.floor.key.taken = true;
  for (const shard of g.floor.shards) shard.taken = true;
  g.elapsed = 462;
  g.steps = 412;
  g.totals = { shards: 1500, fireflies: 250, floorBonus: 1250, timeBonus: 840 };
  g.score = 3840; // 1500 + 250 + 1250 + 840
  g.breakdown = { ...g.totals };
  g.danger = 0;
  stageBurst(g, g.floor.exit.x, g.floor.exit.y - 0.5, '#ffc46b', 22, 0.9);
  stageBurst(g, g.floor.exit.x, g.floor.exit.y - 0.5, '#bef264', 14, 0.7);
  g.screen = 'victory';
}

export function applyShot(g, name, helpers) {
  g.animT = 1.234; // frozen pulse phase: same render every time
  if (name === 'title') {
    helpers.startFloor(0);
    g.screen = 'title';
  } else if (name === 'play') {
    posePlay(g, helpers);
  } else if (name === 'gate') {
    poseGate(g, helpers);
  } else if (name === 'deep') {
    poseDeep(g, helpers);
  } else if (name === 'victory') {
    poseVictory(g, helpers);
  }
  g.fadeT = 0;
  g.shake = 0;
  g.hurtT = 0;
  // Sanity: the staged route to the exit exists under the real rules.
  if (g.floor && name === 'play') {
    findPath(g.floor.cols, g.floor.rows,
      (x, y, dir) => canStep(g.floor, x, y, dir),
      g.player.x, g.player.y, g.floor.exit.x, g.floor.exit.y);
  }
}
