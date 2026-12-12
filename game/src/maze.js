// maze.js — carves each floor and decides where everything lives.
// Placement is by walking distance along the maze (BFS), never by
// straight-line distance, so the exit is a real journey, the tools sit
// mid-route where taking them is a choice, and the locked gate truly
// guards its shard: the key is verified reachable with the gate shut.

import { DIRS, SHARDS_PER_FLOOR } from './config.js';
import { makeRng, pick, randInt, shuffled } from './random.js';
import { cellKey, distanceField, findPath } from './pathfind.js';

// A perfect maze (exactly one route between any two cells), carved by
// an iterative depth-first walk. Walls are a bitmask per cell.
export function carveMaze(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  visited[0] = 1;
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = pick(rng, options);
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    walls[y * cols + x] &= ~dir.wall;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push([nx, ny]);
  }
  return walls;
}

export function hasWall(floor, x, y, dir) {
  return (floor.walls[y * floor.cols + x] & dir.wall) !== 0;
}

// Is the edge out of (x, y) along dir open right now? Walls always
// block; the locked gate blocks until the key opens it.
export function canStep(floor, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= floor.cols || ny >= floor.rows) return false;
  if (hasWall(floor, x, y, dir)) return false;
  const gate = floor.gate;
  if (gate && !gate.open) {
    const forward = gate.ax === x && gate.ay === y && gate.bx === nx && gate.by === ny;
    const backward = gate.bx === x && gate.by === y && gate.ax === nx && gate.ay === ny;
    if (forward || backward) return false;
  }
  return true;
}

const stepFn = (floor) => (x, y, dir) => canStep(floor, x, y, dir);

function isDeadEnd(floor, x, y) {
  let open = 0;
  for (const dir of DIRS) if (!hasWall(floor, x, y, dir)) open++;
  return open === 1;
}

function allCells(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) cells.push({ x, y });
  return cells;
}

// Choose a cell whose walking distance sits in [lo, hi] of the exit's
// distance: dead ends first (a tool worth detouring for), cells the
// player can reach with the gate shut before cells behind it.
function placeTool(floor, rng, dist, used, reachable, lo, hi) {
  const exitDist = dist.get(cellKey(floor.exit.x, floor.exit.y));
  const inBand = allCells(floor.cols, floor.rows).filter((c) => {
    if (used.has(cellKey(c.x, c.y))) return false;
    const d = dist.get(cellKey(c.x, c.y));
    return d >= lo * exitDist && d <= hi * exitDist;
  });
  const tiers = [
    inBand.filter((c) => reachable.has(cellKey(c.x, c.y)) && isDeadEnd(floor, c.x, c.y)),
    inBand.filter((c) => reachable.has(cellKey(c.x, c.y))),
    inBand.filter((c) => isDeadEnd(floor, c.x, c.y)),
    inBand,
  ];
  for (const tier of tiers) if (tier.length > 0) return pick(rng, tier);
  // Band empty (tiny floor): nearest unused cell to the band's middle.
  const target = ((lo + hi) / 2) * exitDist;
  let best = null;
  let bestGap = Infinity;
  for (const c of allCells(floor.cols, floor.rows)) {
    if (used.has(cellKey(c.x, c.y))) continue;
    const gap = Math.abs(dist.get(cellKey(c.x, c.y)) - target);
    if (gap < bestGap) { bestGap = gap; best = c; }
  }
  return best;
}

// Try to hang a locked gate on the unique route to the guarded shard,
// with the key on the player's side. Returns {gate, key} or nulls when
// no spot works (the floor then simply has no gate).
function placeGateAndKey(floor, rng, dist, used, guarded) {
  const route = findPath(floor.cols, floor.rows,
    (x, y, dir) => !hasWall(floor, x, y, dir),
    floor.start.x, floor.start.y, guarded.x, guarded.y);
  if (!route || route.length < 6) return { gate: null, key: null };
  const cells = [{ x: floor.start.x, y: floor.start.y }, ...route];
  const lo = Math.max(2, Math.floor(cells.length * 0.35));
  const hi = Math.min(cells.length - 2, Math.ceil(cells.length * 0.85));
  const candidates = shuffled(rng, cells.slice(lo, hi + 1).map((c, i) => lo + i));
  for (const i of candidates) {
    const a = cells[i];
    const b = cells[i + 1];
    if (!b) continue;
    const trial = { ...floor, gate: { ax: a.x, ay: a.y, bx: b.x, by: b.y, open: false } };
    const reachable = distanceField(floor.cols, floor.rows, stepFn(trial),
      floor.start.x, floor.start.y);
    if (reachable.has(cellKey(guarded.x, guarded.y))) continue; // must truly guard
    const exitDist = dist.get(cellKey(floor.exit.x, floor.exit.y));
    const keySpots = allCells(floor.cols, floor.rows).filter((c) => {
      if (used.has(cellKey(c.x, c.y))) return false;
      if (!reachable.has(cellKey(c.x, c.y))) return false;
      return dist.get(cellKey(c.x, c.y)) >= Math.max(4, exitDist * 0.18);
    });
    if (keySpots.length === 0) continue;
    const deadEnds = keySpots.filter((c) => isDeadEnd(floor, c.x, c.y));
    const key = pick(rng, deadEnds.length > 0 ? deadEnds : keySpots);
    return { gate: trial.gate, key };
  }
  return { gate: null, key: null };
}

// Build one floor: maze, start, exit, shards, gate + key, tools,
// fireflies, wraith spawns. Pure data; the game state lives in main.js.
export function buildFloor(spec, seed) {
  const rng = makeRng(seed);
  const { cols, rows } = spec;
  const floor = {
    cols, rows, spec,
    walls: carveMaze(cols, rows, rng),
    start: null, exit: null, shards: [], gate: null, key: null,
    oil: null, scroll: null, fireflies: [], wraithSpawns: [],
  };

  // Start varies: any corner or edge midpoint, so floors do not all
  // run from the same corner to the opposite one.
  const starts = [
    { x: 0, y: 0 }, { x: cols - 1, y: 0 }, { x: 0, y: rows - 1 }, { x: cols - 1, y: rows - 1 },
    { x: cols >> 1, y: 0 }, { x: cols >> 1, y: rows - 1 },
    { x: 0, y: rows >> 1 }, { x: cols - 1, y: rows >> 1 },
  ];
  floor.start = pick(rng, starts);
  const dist = distanceField(cols, rows, (x, y, dir) => !hasWall(floor, x, y, dir),
    floor.start.x, floor.start.y);
  const byDist = allCells(cols, rows)
    .filter((c) => !(c.x === floor.start.x && c.y === floor.start.y))
    .sort((a, b) => dist.get(cellKey(b.x, b.y)) - dist.get(cellKey(a.x, a.y)));

  // Exit: among the farthest tenth of cells by walking distance.
  const farPool = byDist.slice(0, Math.max(3, Math.floor(byDist.length * 0.1)));
  floor.exit = pick(rng, farPool);
  const used = new Set([cellKey(floor.start.x, floor.start.y), cellKey(floor.exit.x, floor.exit.y)]);

  // Shards: the farthest cell first (the one the gate will guard), then
  // greedy far-apart picks so collecting them means crossing the maze.
  const guarded = byDist.find((c) => !used.has(cellKey(c.x, c.y)));
  floor.shards.push({ x: guarded.x, y: guarded.y, taken: false, guarded: true });
  used.add(cellKey(guarded.x, guarded.y));
  while (floor.shards.length < SHARDS_PER_FLOOR) {
    let best = null;
    let bestScore = -1;
    const shardFields = floor.shards.map((s) => distanceField(cols, rows,
      (x, y, dir) => !hasWall(floor, x, y, dir), s.x, s.y));
    for (const c of shuffled(rng, byDist)) {
      if (used.has(cellKey(c.x, c.y))) continue;
      let nearest = Infinity;
      for (const field of shardFields) {
        nearest = Math.min(nearest, field.get(cellKey(c.x, c.y)));
      }
      const score = nearest + dist.get(cellKey(c.x, c.y)) * 0.35 + rng() * 6;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    floor.shards.push({ x: best.x, y: best.y, taken: false, guarded: false });
    used.add(cellKey(best.x, best.y));
  }

  if (spec.gated) {
    const placed = placeGateAndKey(floor, rng, dist, used, guarded);
    floor.gate = placed.gate;
    floor.key = placed.key ? { ...placed.key, taken: false } : null;
    if (floor.key) used.add(cellKey(floor.key.x, floor.key.y));
  }

  // Tools mid-route: oil early enough to help, scroll late enough to
  // be a decision, both preferring the reachable side of the gate.
  const reachable = distanceField(cols, rows, stepFn(floor), floor.start.x, floor.start.y);
  floor.oil = { ...placeTool(floor, rng, dist, used, reachable, 0.3, 0.45), taken: false };
  used.add(cellKey(floor.oil.x, floor.oil.y));
  floor.scroll = { ...placeTool(floor, rng, dist, used, reachable, 0.55, 0.7), taken: false };
  used.add(cellKey(floor.scroll.x, floor.scroll.y));

  // Fireflies glitter in dead ends: points for the wrong turns.
  const deadEnds = shuffled(rng, allCells(cols, rows)
    .filter((c) => !used.has(cellKey(c.x, c.y)) && isDeadEnd(floor, c.x, c.y)));
  floor.fireflies = deadEnds.slice(0, 6).map((c) => ({ x: c.x, y: c.y, taken: false }));

  // Wraiths wake far from the entrance and spread apart.
  const exitDist = dist.get(cellKey(floor.exit.x, floor.exit.y));
  const spawnPool = shuffled(rng, byDist.filter((c) =>
    dist.get(cellKey(c.x, c.y)) >= exitDist * 0.4 && !used.has(cellKey(c.x, c.y))));
  for (const c of spawnPool) {
    if (floor.wraithSpawns.length >= spec.wraiths) break;
    if (floor.wraithSpawns.some((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) < 5)) continue;
    floor.wraithSpawns.push({ x: c.x, y: c.y });
  }
  while (floor.wraithSpawns.length < spec.wraiths && spawnPool.length > 0) {
    floor.wraithSpawns.push(spawnPool[randInt(rng, spawnPool.length)]);
  }
  return floor;
}
