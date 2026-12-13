// main.js — the game itself: state, input, the loop, pickups and
// scoring. The maze, the wisp, the wraiths and the drawing each live
// in their own file; this one conducts them.

import {
  DIRS, FLOORS, HIT_TIME_PENALTY, INVULN_SECONDS, MAX_HEARTS, OIL_LIGHT_BONUS,
  OIL_SECONDS, SCORE_FIREFLY, SCORE_FLOOR, SCORE_KEY, SCORE_SHARD,
  SCROLL_SECONDS, SHARDS_PER_FLOOR, START_HEARTS, TIME_BONUS_MAX,
  TIME_BONUS_PER_SECOND, TOUCH_RANGE,
} from './config.js';
import { buildFloor, canStep } from './maze.js';
import { makePlayer, respawnPlayer, updatePlayer } from './player.js';
import { makeWraith, updateWraiths } from './wraiths.js';
import { cellKey, findPath } from './pathfind.js';
import { floorSeed, makeRng } from './random.js';
import { drawCard, drawScene, drawTitle } from './render.js';
import { initAudio, sfx, toggleMute } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const live = document.getElementById('live');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') || 7);

const g = {
  screen: 'title',           // title | play | pause | floorClear | victory | gameOver
  runSeed: shotName ? shotSeed : (Date.now() % 2147483647),
  floorIndex: 0,
  floor: null,
  player: null,
  wraiths: [],
  explored: new Set(),
  route: [],
  held: [],                  // direction names currently held, last first
  shardsHeld: 0,
  hearts: START_HEARTS,
  hasKey: false,
  score: 0,
  steps: 0,
  elapsed: 0,
  floorStart: 0,
  oilT: 0,
  scrollT: 0,
  invulnT: 0,
  lightRadius: 4,
  toast: null,
  particles: [],
  floaters: [],              // floating +score text over pickups
  shake: 0,                  // screen shudder after a wraith bite
  hurtT: 0,                  // red flash after a hit
  danger: 0,                 // 0..1, how close the nearest hunter is
  gateAnim: 1,               // 0..1, portcullis sliding up
  celebrateT: null,          // seconds since floor clear; drives the chain-lighting
  camFocus: null,            // optional camera focus override (screenshot poses)
  fadeT: 0,                  // fade-in when a floor begins
  emberT: 0,                 // timer for ambient embers off the lantern
  breakdown: null,
  totals: { shards: 0, fireflies: 0, floorBonus: 0, timeBonus: 0 },
  floorScore: { shards: 0, fireflies: 0 },
  animT: 0,
  view: null,
  restartArmT: 0,
  warnT: 0,
};
let wraithRng = makeRng(1);

function announce(text) {
  if (live) live.textContent = text;
}

// The icon matches the news: a wraith warning wears a wraith, the
// key toast a key — never a stray shard for everything.
function showToast(text, seconds = 2.6, icon = 'lantern') {
  g.toast = { text, t: seconds, icon };
  announce(text);
}

function burst(x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.6 + Math.random() * 1.6;
    g.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.4,
      life: 0.7 + Math.random() * 0.5, color, size: 2 + Math.random() * 2.5,
    });
  }
}

// Score you can see: +100 floats up beside the lantern, clear of
// its face and halo, never across either.
function floater(x, y, text, color) {
  g.floaters.push({ x: x + 0.92, y: y - 0.92, text, color, life: 1.1 });
}

export function startFloor(index) {
  g.floorIndex = index;
  const spec = FLOORS[index];
  g.floor = buildFloor(spec, floorSeed(g.runSeed, index));
  g.player = makePlayer(g.floor.start);
  g.wraiths = g.floor.wraithSpawns.map(makeWraith);
  wraithRng = makeRng(floorSeed(g.runSeed, index) ^ 0x5eed);
  g.explored = new Set();
  g.route = [];
  g.shardsHeld = 0;
  g.hasKey = false;
  g.oilT = 0;
  g.scrollT = 0;
  g.invulnT = 0;
  g.floorStart = g.elapsed;
  g.floorScore = { shards: 0, fireflies: 0 };
  g.lightRadius = spec.light;
  g.floaters = [];
  g.danger = 0;
  g.gateAnim = 1;
  g.celebrateT = null;
  g._chain = null;
  g.camFocus = null;
  g.fadeT = 0.85; // the lantern fades up as the floor begins
  markExplored();
}

function startRun() {
  g.score = 0;
  g.steps = 0;
  g.elapsed = 0;
  g.hearts = START_HEARTS;
  g.totals = { shards: 0, fireflies: 0, floorBonus: 0, timeBonus: 0 };
  startFloor(0);
  g.screen = 'play';
  showToast('Floor 1 — ' + FLOORS[0].name + '. Find 3 ember shards.');
}

function markExplored() {
  const r = Math.ceil(g.lightRadius) + 1;
  for (let y = g.player.y - r; y <= g.player.y + r; y++) {
    for (let x = g.player.x - r; x <= g.player.x + r; x++) {
      if (x < 0 || y < 0 || x >= g.floor.cols || y >= g.floor.rows) continue;
      if (Math.hypot(x - g.player.px, y - g.player.py) <= g.lightRadius + 0.5) {
        g.explored.add(cellKey(x, y));
      }
    }
  }
}

function addScore(points, bucket) {
  g.score += points;
  if (bucket) g.totals[bucket] += points;
}

function floorTimeBonus() {
  const spent = Math.floor(g.elapsed - g.floorStart);
  return Math.max(0, TIME_BONUS_MAX - spent * TIME_BONUS_PER_SECOND);
}

function clearFloor() {
  const timeBonus = floorTimeBonus();
  // The signature moment starts now: camera pulls back, light
  // chains through the corridors from the lantern, card after.
  g.celebrateT = 0;
  g._chain = null;
  g.toast = null;
  g.danger = 0;
  addScore(SCORE_FLOOR, 'floorBonus');
  addScore(timeBonus, 'timeBonus');
  g.breakdown = {
    shards: g.floorScore.shards,
    fireflies: g.floorScore.fireflies,
    floorBonus: SCORE_FLOOR,
    timeBonus,
  };
  if (g.floorIndex >= FLOORS.length - 1) {
    g.breakdown = { ...g.totals };
    g.screen = 'victory';
    // Ember confetti over the open door.
    for (const color of ['#ffc46b', '#ffe9a8', '#bef264', '#7dd3fc']) {
      burst(g.player.x, g.player.y - 0.5, color, 26);
    }
    sfx.victory();
    announce('Victory. Final score ' + g.score);
  } else {
    g.hearts = Math.min(MAX_HEARTS, g.hearts + 1); // floor clear mends one
    g.screen = 'floorClear';
    sfx.floorClear();
    announce('Floor lit. Score ' + g.score);
  }
}

function onEnterTile() {
  const { floor, player } = g;
  const here = (c) => c && !c.taken && c.x === player.x && c.y === player.y;
  for (const shard of floor.shards) {
    if (here(shard)) {
      shard.taken = true;
      g.shardsHeld++;
      addScore(SCORE_SHARD, 'shards');
      g.floorScore.shards += SCORE_SHARD;
      burst(player.x, player.y, '#ffc46b', 22);
      floater(player.x, player.y, '+' + SCORE_SHARD, '#ffd97a');
      sfx.shard();
      showToast(g.shardsHeld >= SHARDS_PER_FLOOR
        ? 'All shards lit — the EXIT is open!'
        : 'Ember shard ' + g.shardsHeld + ' of ' + SHARDS_PER_FLOOR, 2.6, 'shard');
    }
  }
  for (const f of floor.fireflies) {
    if (here(f)) {
      f.taken = true;
      addScore(SCORE_FIREFLY, 'fireflies');
      g.floorScore.fireflies += SCORE_FIREFLY;
      burst(player.x, player.y, '#bef264', 10);
      floater(player.x, player.y, '+' + SCORE_FIREFLY, '#bef264');
      sfx.firefly();
    }
  }
  if (here(floor.key)) {
    floor.key.taken = true;
    g.hasKey = true;
    addScore(SCORE_KEY, null);
    burst(player.x, player.y, '#ffd97a', 18);
    floater(player.x, player.y, '+' + SCORE_KEY + ' KEY', '#ffe9a8');
    sfx.key();
    showToast('Key taken — the gate will open.', 2.6, 'key');
  }
  if (here(floor.oil)) {
    floor.oil.taken = true;
    g.oilT = OIL_SECONDS;
    burst(player.x, player.y, '#7dd3fc', 14);
    floater(player.x, player.y, 'OIL +' + OIL_SECONDS + 's', '#bae6fd');
    sfx.oil();
    showToast('Lantern oil — wider light for ' + OIL_SECONDS + 's.', 2.6, 'oil');
  }
  if (here(floor.scroll)) {
    floor.scroll.taken = true;
    g.scrollT = SCROLL_SECONDS;
    for (let y = 0; y < floor.rows; y++) {
      for (let x = 0; x < floor.cols; x++) g.explored.add(cellKey(x, y));
    }
    burst(player.x, player.y, '#f8fafc', 14);
    floater(player.x, player.y, 'MAP REVEALED', '#f1f5f9');
    sfx.scroll();
    showToast('Map scroll — the whole floor is revealed.', 2.6, 'map');
  }
  // Stepping up to a shut gate with the key swings it open.
  const gate = floor.gate;
  if (gate && !gate.open && g.hasKey) {
    const beside = (gate.ax === player.x && gate.ay === player.y)
      || (gate.bx === player.x && gate.by === player.y);
    if (beside) {
      gate.open = true;
      g.hasKey = false;
      g.gateAnim = 0; // the portcullis rattles up into the lintel
      burst(player.x, player.y, '#ddd0ff', 14);
      sfx.gate();
      showToast('The gate swings open.', 2.6, 'key');
    }
  }
  if (player.x === floor.exit.x && player.y === floor.exit.y
      && g.shardsHeld >= SHARDS_PER_FLOOR) {
    clearFloor();
  }
}

function wraithTouch() {
  if (g.invulnT > 0) return;
  for (const wraith of g.wraiths) {
    const d = Math.hypot(wraith.px - g.player.px, wraith.py - g.player.py);
    if (d >= TOUCH_RANGE) continue;
    g.hearts--;
    g.elapsed += HIT_TIME_PENALTY;
    g.invulnT = INVULN_SECONDS;
    g.route = [];
    g.shake = 1;
    g.hurtT = 1;
    burst(g.player.x, g.player.y, '#fb7185', 26);
    floater(g.player.x, g.player.y, '+' + HIT_TIME_PENALTY + 's', '#fda4af');
    sfx.hit();
    if (g.hearts <= 0) {
      g.screen = 'gameOver';
      sfx.gameOver();
      announce('The lantern goes out. Score ' + g.score);
    } else {
      respawnPlayer(g.player, g.floor.start);
      markExplored();
      showToast('A wraith got you! +' + HIT_TIME_PENALTY + 's, back to the entrance.', 2.6, 'wraith');
    }
    return;
  }
}

function update(dt) {
  g.animT += dt;
  if (g.celebrateT != null) g.celebrateT += dt;
  if (g.toast) g.toast.t -= dt;
  for (const p of g.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.rise ? -0.55 : 1.6) * dt; // embers float up, sparks fall
    p.life -= dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  for (const f of g.floaters) f.life -= dt * 0.85;
  g.floaters = g.floaters.filter((f) => f.life > 0);
  g.shake = Math.max(0, g.shake - dt * 2.4);
  g.hurtT = Math.max(0, g.hurtT - dt * 1.7);
  g.fadeT = Math.max(0, g.fadeT - dt * 1.5);
  if (g.gateAnim < 1) g.gateAnim = Math.min(1, g.gateAnim + dt * 1.7);
  if (g.screen !== 'play') return;

  // Ambient embers drift up off the lantern as you walk.
  g.emberT -= dt;
  if (g.emberT <= 0) {
    g.emberT = 0.14;
    g.particles.push({
      x: g.player.px + (Math.random() - 0.5) * 0.4,
      y: g.player.py - 0.25,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.55 - Math.random() * 0.4,
      life: 0.9 + Math.random() * 0.7,
      color: '#ffcf8a', size: 1.4 + Math.random() * 1.6, rise: true,
    });
  }

  g.elapsed += dt;
  if (g.oilT > 0) g.oilT -= dt;
  if (g.scrollT > 0) g.scrollT -= dt;
  if (g.invulnT > 0) g.invulnT -= dt;
  if (g.restartArmT > 0) g.restartArmT -= dt;
  g.lightRadius = g.floor.spec.light + (g.oilT > 0 ? OIL_LIGHT_BONUS : 0);

  const want = g.held.length > 0
    ? DIRS.find((d) => d.name === g.held[0])
    : null;
  const events = updatePlayer(g.player, g.floor, dt, want, g.route);
  if (events.bumped) sfx.bump();
  if (events.stepped) {
    g.steps++;
    sfx.step();
    markExplored();
    onEnterTile();
    if (g.screen !== 'play') return;
  }
  updateWraiths(g.wraiths, g.floor, g.player, dt, wraithRng);
  // Danger level drives the red vignette: the nearer the hunter, the
  // harder the edges of the world pulse.
  let nearestHunter = Infinity;
  for (const w of g.wraiths) {
    if (!w.hunting) continue;
    nearestHunter = Math.min(nearestHunter,
      Math.hypot(w.px - g.player.px, w.py - g.player.py));
  }
  const dangerTarget = nearestHunter === Infinity ? 0
    : Math.max(0, Math.min(1, 1.15 - nearestHunter / (g.lightRadius + 1)));
  g.danger += (dangerTarget - g.danger) * Math.min(1, dt * 5);
  // A hunting wraith close by makes the lantern shiver.
  g.warnT -= dt;
  const hunted = g.wraiths.some((w) => w.hunting
    && Math.hypot(w.px - g.player.px, w.py - g.player.py) <= g.lightRadius + 1);
  if (hunted && g.warnT <= 0) {
    g.warnT = 1.4;
    sfx.warn();
    if (!g.toast || g.toast.t <= 0) showToast('A wraith is hunting you — run!', 1.4, 'wraith');
  }
  wraithTouch();
}

// ---- input ----
const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

function advance() {
  initAudio();
  if (g.screen === 'title' || g.screen === 'victory' || g.screen === 'gameOver') {
    if (!shotName) g.runSeed = Date.now() % 2147483647;
    startRun();
  } else if (g.screen === 'floorClear') {
    startFloor(g.floorIndex + 1);
    g.screen = 'play';
    showToast('Floor ' + (g.floorIndex + 1) + ' — ' + g.floor.spec.name + '.');
  } else if (g.screen === 'pause') {
    g.screen = 'play';
  }
}

window.addEventListener('keydown', (e) => {
  if (KEY_DIRS[e.code]) {
    e.preventDefault();
    initAudio();
    const name = KEY_DIRS[e.code];
    g.held = [name, ...g.held.filter((n) => n !== name)];
    g.route = [];
  } else if (e.code === 'Enter' || e.code === 'Space') {
    e.preventDefault();
    advance();
  } else if (e.code === 'KeyP') {
    if (g.screen === 'play') g.screen = 'pause';
    else if (g.screen === 'pause') g.screen = 'play';
  } else if (e.code === 'KeyM') {
    initAudio();
    showToast(toggleMute() ? 'Sound off.' : 'Sound on.', 1.2);
  } else if (e.code === 'KeyR' && g.screen === 'play') {
    // Restarting wipes the run, so it asks twice.
    if (g.restartArmT > 0) {
      g.restartArmT = 0;
      startRun();
    } else {
      g.restartArmT = 1.5;
      showToast('Press R again to restart the whole run.', 1.5);
    }
  }
});
window.addEventListener('keyup', (e) => {
  if (KEY_DIRS[e.code]) g.held = g.held.filter((n) => n !== KEY_DIRS[e.code]);
});

canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  if (g.screen !== 'play') { advance(); return; }
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
  const my = (e.clientY - rect.top) * (canvas.height / rect.height);
  const view = g.view;
  if (!view) return;
  const tx = Math.floor((mx - view.ox) / view.tile);
  const ty = Math.floor((my - view.oy) / view.tile);
  if (tx < 0 || ty < 0 || tx >= g.floor.cols || ty >= g.floor.rows) return;
  // You can only path to what your light touches.
  if (Math.hypot(tx - g.player.px, ty - g.player.py) > g.lightRadius + 0.5) {
    showToast('Too dark to path there — walk closer.', 1.4);
    return;
  }
  const path = findPath(g.floor.cols, g.floor.rows,
    (x, y, dir) => canStep(g.floor, x, y, dir),
    g.player.x, g.player.y, tx, ty);
  if (path && path.length > 0) g.route = path;
});

// ---- boot + loop ----
startFloor(0);
if (shotName) {
  document.body.classList.add('shot'); // canvas fills the frame exactly
  applyShot(g, shotName, { startFloor, showToast, markExplored });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotName) update(dt);
  if (g.screen === 'title') drawTitle(ctx, g);
  else if (g.screen === 'play') drawScene(ctx, g);
  else drawCard(ctx, g);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
