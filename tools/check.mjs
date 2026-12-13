// check.mjs — logic checks for Lentera Labirin (node tools/check.mjs).
// Floors must be deterministic and solvable, the gate must truly guard
// its shard while the key stays reachable, wraiths must never cross a
// wall, the wisp must walk a clicked route to its end, and the entry
// artefacts (screenshots, shots.json) must match the hand-in caps.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIRS, FLOORS, SHARDS_PER_FLOOR } from '../game/src/config.js';
import { buildFloor, canStep, hasWall } from '../game/src/maze.js';
import { cellKey, distanceField, findPath } from '../game/src/pathfind.js';
import { floorSeed, makeRng } from '../game/src/random.js';
import { makePlayer, updatePlayer } from '../game/src/player.js';
import { makeWraith, updateWraiths } from '../game/src/wraiths.js';
import { celebration, formatTime } from '../game/src/render.js';
import { goalSteps } from '../game/src/minimap.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) { passed++; } else { failed++; console.log('FAIL: ' + name); }
}

const openEdge = (floor) => (x, y, dir) => !hasWall(floor, x, y, dir);
const stepEdge = (floor) => (x, y, dir) => canStep(floor, x, y, dir);
const reach = (floor, edge) => distanceField(floor.cols, floor.rows, edge,
  floor.start.x, floor.start.y);

// ---- floors: deterministic, solvable, honestly gated ----
for (let seed = 1; seed <= 40; seed++) {
  FLOORS.forEach((spec, i) => {
    const a = buildFloor(spec, floorSeed(seed, i));
    const b = buildFloor(spec, floorSeed(seed, i));
    const tag = 'seed ' + seed + ' floor ' + (i + 1);
    check(tag + ' deterministic walls',
      Buffer.from(a.walls).equals(Buffer.from(b.walls)));
    check(tag + ' deterministic items',
      JSON.stringify([a.start, a.exit, a.shards, a.key, a.oil, a.scroll])
        === JSON.stringify([b.start, b.exit, b.shards, b.key, b.oil, b.scroll]));

    const all = reach(a, openEdge(a));
    check(tag + ' every cell reachable', all.size === a.cols * a.rows);
    check(tag + ' shard count', a.shards.length === SHARDS_PER_FLOOR);
    const spots = [a.exit, ...a.shards, a.oil, a.scroll, ...(a.key ? [a.key] : [])]
      .map((c) => cellKey(c.x, c.y));
    check(tag + ' items on distinct cells', new Set(spots).size === spots.length);
    check(tag + ' nothing spawns on the start',
      !spots.includes(cellKey(a.start.x, a.start.y)));
    check(tag + ' wraith spawns match spec', a.wraithSpawns.length === spec.wraiths);
    check(tag + ' palette complete',
      ['floorA', 'floorB', 'wall', 'wallDark', 'glow']
        .every((k) => spec.palette && spec.palette[k] !== undefined));

    if (spec.gated) {
      check(tag + ' gate placed', a.gate !== null && a.key !== null);
      if (a.gate && a.key) {
        const shut = reach(a, stepEdge(a));
        const guarded = a.shards.find((s) => s.guarded);
        check(tag + ' guarded shard unreachable while gate shut',
          !shut.has(cellKey(guarded.x, guarded.y)));
        check(tag + ' key reachable while gate shut',
          shut.has(cellKey(a.key.x, a.key.y)));
        const opened = { ...a, gate: { ...a.gate, open: true } };
        const through = reach(opened, stepEdge(opened));
        check(tag + ' everything reachable once gate open',
          through.size === a.cols * a.rows);
      }
    } else {
      check(tag + ' first floor ungated', a.gate === null && a.key === null);
    }
  });
}

// ---- wraiths never cross a wall (simulated hunt) ----
{
  const floor = buildFloor(FLOORS[4], floorSeed(7, 4));
  // Stand four route-steps from the first wraith: inside chase range,
  // so hunting must switch on and follow the real corridor.
  const fromSpawn = distanceField(floor.cols, floor.rows, stepEdge(floor),
    floor.wraithSpawns[0].x, floor.wraithSpawns[0].y);
  const nearKey = [...fromSpawn.entries()].find(([, d]) => d === 4)[0];
  const [nearX, nearY] = nearKey.split(',').map(Number);
  const player = makePlayer({ x: nearX, y: nearY });
  const wraiths = floor.wraithSpawns.map(makeWraith);
  const rng = makeRng(99);
  let crossed = false;
  let hunted = false;
  const prev = wraiths.map((w) => ({ x: w.x, y: w.y }));
  for (let step = 0; step < 6000; step++) {
    updateWraiths(wraiths, floor, player, 1 / 60, rng);
    wraiths.forEach((w, i) => {
      if (w.hunting) hunted = true;
      if (w.x !== prev[i].x || w.y !== prev[i].y) {
        const dir = DIRS.find((d) => prev[i].x + d.dx === w.x && prev[i].y + d.dy === w.y);
        if (!dir || hasWall(floor, prev[i].x, prev[i].y, dir)) crossed = true;
        prev[i] = { x: w.x, y: w.y };
      }
      // Smooth position must stay on the corridor between tile centres.
      if (Math.abs(w.px - w.x) > 1.001 || Math.abs(w.py - w.y) > 1.001) crossed = true;
    });
  }
  check('wraiths never cross a wall in 6000 steps', !crossed);
  check('wraiths eventually hunt along the route', hunted);
}

// ---- the wisp walks a clicked route to the exit ----
{
  const floor = buildFloor(FLOORS[0], floorSeed(7, 0));
  const player = makePlayer(floor.start);
  const route = findPath(floor.cols, floor.rows, stepEdge(floor),
    floor.start.x, floor.start.y, floor.exit.x, floor.exit.y);
  check('route to exit exists', Array.isArray(route) && route.length > 0);
  const routeLen = route.length; // updatePlayer consumes the route
  let steps = 0;
  for (let t = 0; t < 60 * 30 && (player.x !== floor.exit.x || player.y !== floor.exit.y); t++) {
    const events = updatePlayer(player, floor, 1 / 60, null, route);
    if (events.stepped) steps++;
  }
  check('wisp arrives at the exit', player.x === floor.exit.x && player.y === floor.exit.y);
  check('steps counted along the route', steps === routeLen);
}

// ---- the GOAL checklist never lies ----
{
  const states = (g) => goalSteps(g).map((s) => s.id + ':' + s.state).join(' ');
  const gated = (over) => ({
    floor: { gate: { open: false } }, hasKey: false, shardsHeld: 1,
    screen: 'play', ...over,
  });
  // Shards are a parallel objective: active from the start, even
  // while the key is still missing — the checklist must not claim
  // an order the game does not enforce.
  check('goal: key active first, shards active alongside',
    states(gated({})) === 'key:active gate:waiting shards:active exit:waiting');
  check('goal: gate active with key held',
    states(gated({ hasKey: true })) === 'key:done gate:active shards:active exit:waiting');
  check('goal: shards active once gate open',
    states(gated({ floor: { gate: { open: true } }, shardsHeld: 2 }))
      === 'key:done gate:done shards:active exit:waiting');
  check('goal: exit active at 3 shards',
    states(gated({ floor: { gate: { open: true } }, shardsHeld: 3 }))
      === 'key:done gate:done shards:done exit:active');
  check('goal: victory ticks everything',
    states(gated({ floor: { gate: { open: true } }, shardsHeld: 3, screen: 'victory' }))
      === 'key:done gate:done shards:done exit:done');
  check('goal: ungated floor is shards then exit',
    states({ floor: { gate: null }, hasKey: false, shardsHeld: 0, screen: 'play' })
      === 'shards:active exit:waiting');
  // Gold belongs to exit/key/shards/lantern: the last floor's walls
  // and floor must not be gold-dominant (blue channel beats red).
  const last = FLOORS[FLOORS.length - 1].palette;
  check('last floor walls are not gold', last.wall[2] > last.wall[0]);
  check('last floor ground is not gold',
    last.floorA[2] > last.floorA[0] && last.floorB[2] > last.floorB[0]);
}

// ---- the chain-lighting wave covers the whole floor ----
{
  const floor = buildFloor(FLOORS[4], floorSeed(7, 4));
  floor.gate.open = true;
  const g = {
    floor, screen: 'victory', celebrateT: 0,
    player: { x: floor.exit.x, y: floor.exit.y },
  };
  const start = celebration(g);
  check('chain field reaches every cell', start.field.size === floor.cols * floor.rows);
  check('chain wave starts at the lantern', start.wave === 0);
  g.celebrateT = start.dur / 2;
  const mid = celebration(g);
  check('chain wave advances mid-celebration', mid.wave > 0 && mid.wave < mid.max);
  g.celebrateT = start.dur + 1;
  const done = celebration(g);
  check('chain wave lights the whole maze', done.wave >= done.max && done.progress === 1);
  g.celebrateT = null;
  check('no celebration, no chain', celebration(g) === null);
}

// ---- small pure helpers ----
check('formatTime 0', formatTime(0) === '00:00');
check('formatTime 462', formatTime(462) === '07:42');
check('formatTime clamps negative', formatTime(-5) === '00:00');

// ---- entry artefacts ----
{
  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  check('shots.json lists 4 shots', shots.shots.length === 4);
  const onDisk = readdirSync(join(root, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  check('screenshots/ holds exactly the listed files',
    JSON.stringify(onDisk) === JSON.stringify(shots.shots.map((s) => s.file.split('/')[1]).sort()));
  for (const shot of shots.shots) {
    const path = join(root, shot.file);
    const size = statSync(path).size;
    const head = readFileSync(path).subarray(0, 3);
    check(shot.file + ' under 256 KiB (' + size + ' bytes)', size <= 262144);
    check(shot.file + ' is a JPEG', head[0] === 0xff && head[1] === 0xd8);
  }
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const badges = readme.match(/make\.fun\/badge\/best-maze-game-20261212-1200/g) || [];
  check('README carries the 3 make.fun badges', badges.length === 3);
}

console.log(passed + ' passed, ' + failed + ' failed');
process.exitCode = failed > 0 ? 1 : 0;
