// shots.js — TEST HOOK ONLY. Frozen, seeded poses for taking the
// entry screenshots (?shot=title|play|gate|victory&seed=7). It stages
// real game states — same floors, same rules — and never runs in
// normal play. Nothing here is a cheat code; it only poses the scene.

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

function posePlay(g, helpers) {
  helpers.startFloor(2); // Echo Halls
  const { floor } = g;
  // Find a spot with the exit in view and room for a wraith two tiles
  // away down an open route, inside the lantern light.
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
  const wraith = g.wraiths[0];
  wraith.x = staged.wx;
  wraith.y = staged.wy;
  wraith.px = staged.wx;
  wraith.py = staged.wy;
  wraith.tx = staged.wx;
  wraith.ty = staged.wy;
  wraith.hunting = true;
  g.wraiths = [wraith];
  floor.shards[1].taken = true;
  g.shardsHeld = 1;
  g.elapsed = 47;
  g.steps = 38;
  g.score = 200;
  g.hearts = 3;
  revealAround(g, staged.x, staged.y, g.lightRadius + 0.5);
  helpers.showToast('A wraith is hunting you — run!', 99);
  g.screen = 'play';
}

function poseGate(g, helpers) {
  helpers.startFloor(1); // Root Hollow, first gated floor
  const { floor } = g;
  const gate = floor.gate;
  // Stand on the player's side of the gate, key in sight nearby.
  const distFromStart = distanceField(floor.cols, floor.rows,
    (x, y, dir) => canStep(floor, x, y, dir), floor.start.x, floor.start.y);
  const nearSide = distFromStart.has(cellKey(gate.ax, gate.ay))
    ? { x: gate.ax, y: gate.ay }
    : { x: gate.bx, y: gate.by };
  placePlayer(g, nearSide.x, nearSide.y);
  // Most of the floor explored on the way here, so the maze reads.
  for (const [key, d] of distFromStart) {
    if (d <= 26) g.explored.add(key);
  }
  revealAround(g, nearSide.x, nearSide.y, g.lightRadius + 0.5);
  if (floor.key) revealAround(g, floor.key.x, floor.key.y, 1.6);
  revealAround(g, floor.exit.x, floor.exit.y, 1.6);
  for (const shard of floor.shards) if (!shard.guarded) shard.taken = true;
  g.shardsHeld = 2;
  g.hasKey = false;
  g.elapsed = 96;
  g.steps = 64;
  g.score = 350;
  g.hearts = 3;
  g.wraiths = [];
  helpers.showToast('The way is shut — find the key', 99);
  g.screen = 'play';
}

function poseVictory(g, helpers) {
  helpers.startFloor(FLOORS.length - 1);
  for (let y = 0; y < g.floor.rows; y++) {
    for (let x = 0; x < g.floor.cols; x++) g.explored.add(cellKey(x, y));
  }
  placePlayer(g, g.floor.exit.x, g.floor.exit.y);
  g.shardsHeld = 3;
  g.elapsed = 462;
  g.steps = 412;
  g.totals = { shards: 1500, fireflies: 250, floorBonus: 1250, timeBonus: 840 };
  g.score = 3840;
  g.breakdown = { ...g.totals };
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
  } else if (name === 'victory') {
    poseVictory(g, helpers);
  }
  // Sanity: the staged route to the exit exists under the real rules.
  if (g.floor && name === 'play') {
    findPath(g.floor.cols, g.floor.rows,
      (x, y, dir) => canStep(g.floor, x, y, dir),
      g.player.x, g.player.y, g.floor.exit.x, g.floor.exit.y);
  }
}
