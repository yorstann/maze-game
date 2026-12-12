// wraiths.js — the things in the dark. They patrol until the route
// to you is short, then hunt along it. A wraith only ever turns at a
// tile centre and only through an open edge, so it never crosses a
// wall or cuts a corner; outrunning one is possible, cornering
// yourself in a dead end is how it gets you.

import { CHASE_RANGE, DIRS, PLAYER_SPEED, WANDER_RATIO } from './config.js';
import { canStep } from './maze.js';
import { cellKey, distanceField } from './pathfind.js';
import { pick } from './random.js';

export function makeWraith(spawn) {
  return {
    x: spawn.x, y: spawn.y,
    px: spawn.x, py: spawn.y,
    tx: spawn.x, ty: spawn.y,
    dir: null,          // DIRS entry it is travelling along
    hunting: false,
    wobble: Math.random() * Math.PI * 2,
  };
}

const atCentre = (w) => w.px === w.x && w.py === w.y;

// Choose the next tile, only from a tile centre. Hunting wraiths take
// the neighbour with the shortest route to the player; patrolling
// ones keep their heading where they can and turn at junctions.
function chooseNext(wraith, floor, distToPlayer, rng) {
  const open = DIRS.filter((dir) => canStep(floor, wraith.x, wraith.y, dir));
  if (open.length === 0) { wraith.dir = null; return; }
  const myDist = distToPlayer.get(cellKey(wraith.x, wraith.y));
  wraith.hunting = myDist !== undefined && myDist <= CHASE_RANGE && myDist > 0;
  let dir;
  if (wraith.hunting) {
    dir = open.reduce((best, d) => {
      const nd = distToPlayer.get(cellKey(wraith.x + d.dx, wraith.y + d.dy));
      const bd = distToPlayer.get(cellKey(wraith.x + best.dx, wraith.y + best.dy));
      return nd !== undefined && (bd === undefined || nd < bd) ? d : best;
    }, open[0]);
  } else {
    const reverse = wraith.dir
      ? DIRS.find((d) => d.dx === -wraith.dir.dx && d.dy === -wraith.dir.dy)
      : null;
    const forward = open.filter((d) => d !== reverse);
    const pool = forward.length > 0 ? forward : open;
    dir = wraith.dir && pool.includes(wraith.dir) && rng() < 0.72
      ? wraith.dir
      : pick(rng, pool);
  }
  wraith.dir = dir;
  wraith.tx = wraith.x + dir.dx;
  wraith.ty = wraith.y + dir.dy;
}

// Advance every wraith. The distance field to the player is built once
// per step and shared, so hunting follows real routes, not straight
// lines through walls.
export function updateWraiths(wraiths, floor, player, dt, rng) {
  const distToPlayer = distanceField(floor.cols, floor.rows,
    (x, y, dir) => canStep(floor, x, y, dir), player.x, player.y);
  for (const wraith of wraiths) {
    if (atCentre(wraith)) chooseNext(wraith, floor, distToPlayer, rng);
    if (!wraith.dir) continue;
    const ratio = wraith.hunting ? floor.spec.chaseRatio : WANDER_RATIO;
    const step = PLAYER_SPEED * ratio * dt;
    const dx = wraith.tx - wraith.px;
    const dy = wraith.ty - wraith.py;
    const dist = Math.hypot(dx, dy);
    if (dist <= step) {
      wraith.px = wraith.tx;
      wraith.py = wraith.ty;
      wraith.x = wraith.tx;
      wraith.y = wraith.ty;
    } else {
      wraith.px += (dx / dist) * step;
      wraith.py += (dy / dist) * step;
    }
  }
}
