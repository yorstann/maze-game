// player.js — the lantern wisp: where it is, how it glides from tile
// to tile, and what happens when it bumps a wall or follows a clicked
// route. Movement answers at once; a blocked step still shows.

import { DIRS, PLAYER_SPEED } from './config.js';
import { canStep } from './maze.js';

export function makePlayer(start) {
  return {
    x: start.x, y: start.y,       // current tile
    px: start.x, py: start.y,     // smooth position, in tiles
    tx: start.x, ty: start.y,     // tile being glided toward
    moving: false,
    facing: 1,                    // -1 left, 1 right, for the eyes
    bumpT: 0, bumpDx: 0, bumpDy: 0,
    trail: [],                    // recent positions, for the ember trail
  };
}

export function respawnPlayer(player, start) {
  player.x = start.x;
  player.y = start.y;
  player.px = start.x;
  player.py = start.y;
  player.tx = start.x;
  player.ty = start.y;
  player.moving = false;
  player.trail.length = 0;
}

// One simulation step. `want` is the direction the player is holding
// (or null); `route` is a clicked path of cells, consumed as walked.
// Returns events: {stepped, bumped} for sound and step counting.
export function updatePlayer(player, floor, dt, want, route) {
  const events = { stepped: false, bumped: false };
  if (player.bumpT > 0) player.bumpT = Math.max(0, player.bumpT - dt * 6);

  if (!player.moving) {
    let dir = want;
    if (!dir && route.length > 0) {
      const next = route[0];
      dir = DIRS.find((d) => player.x + d.dx === next.x && player.y + d.dy === next.y) || null;
      if (!dir) route.length = 0; // route no longer connects; drop it
    }
    if (dir) {
      if (canStep(floor, player.x, player.y, dir)) {
        player.tx = player.x + dir.dx;
        player.ty = player.y + dir.dy;
        player.moving = true;
        if (dir.dx !== 0) player.facing = dir.dx;
        if (route.length > 0 && route[0].x === player.tx && route[0].y === player.ty) {
          route.shift();
        }
      } else if (want) {
        // Held against a wall: lean into it briefly so it can be felt.
        if (player.bumpT === 0) events.bumped = true;
        player.bumpT = 1;
        player.bumpDx = dir.dx;
        player.bumpDy = dir.dy;
        if (dir.dx !== 0) player.facing = dir.dx;
      }
    }
  }

  if (player.moving) {
    const dx = player.tx - player.px;
    const dy = player.ty - player.py;
    const dist = Math.hypot(dx, dy);
    const step = PLAYER_SPEED * dt;
    if (dist <= step) {
      player.px = player.tx;
      player.py = player.ty;
      player.x = player.tx;
      player.y = player.ty;
      player.moving = false;
      events.stepped = true;
    } else {
      player.px += (dx / dist) * step;
      player.py += (dy / dist) * step;
    }
  }

  player.trail.push({ x: player.px, y: player.py });
  if (player.trail.length > 22) player.trail.shift();
  return events;
}
