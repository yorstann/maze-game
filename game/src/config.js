// config.js — every tuning number for Lentera Labirin in one table:
// the five floors (bigger, darker, more wraiths each time), speeds,
// scoring, and how long the oil and scroll last.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 58;          // top bar: floor, shards, hearts, timers
export const MAP_PANEL_W = 216;   // right panel: goal + minimap only (legend lives on pause)

// One row per floor. The maze grows, the lantern light shrinks, and the
// wraiths multiply and quicken: harder for a reason you can point at.
// Each floor also wears its own colours — warm ember stone at the top,
// root-green, echo-violet, drowned teal, and moon-silver indigo at the
// bottom — so descending feels like going somewhere, not replaying a
// level. The last floor is deliberately NOT gold: gold belongs to the
// exit, the key, the shards, and the lantern, and they must pop.
export const FLOORS = [
  { name: 'Ember Steps',  cols: 15, rows: 11, wraiths: 1, light: 4.4, chaseRatio: 0.55, gated: false,
    palette: { floorA: [74, 52, 44], floorB: [62, 42, 38], wall: [232, 164, 96], wallDark: [120, 74, 44], glow: '255, 176, 92' } },
  { name: 'Root Hollow',  cols: 17, rows: 12, wraiths: 2, light: 4.0, chaseRatio: 0.61, gated: true,
    palette: { floorA: [44, 62, 46], floorB: [36, 50, 38], wall: [150, 214, 140], wallDark: [62, 104, 62], glow: '168, 230, 150' } },
  { name: 'Echo Halls',   cols: 19, rows: 13, wraiths: 2, light: 3.7, chaseRatio: 0.67, gated: true,
    palette: { floorA: [58, 46, 99], floorB: [48, 38, 84], wall: [167, 139, 250], wallDark: [88, 70, 150], glow: '183, 160, 255' } },
  { name: 'The Drowned',  cols: 21, rows: 14, wraiths: 3, light: 3.4, chaseRatio: 0.73, gated: true,
    palette: { floorA: [34, 58, 74], floorB: [28, 48, 62], wall: [110, 200, 220], wallDark: [48, 102, 124], glow: '130, 216, 235' } },
  { name: 'Last Lantern', cols: 23, rows: 15, wraiths: 4, light: 3.1, chaseRatio: 0.79, gated: true,
    palette: { floorA: [54, 46, 78], floorB: [45, 38, 66], wall: [198, 204, 228], wallDark: [96, 100, 134], glow: '199, 206, 255' } },
];

export const SHARDS_PER_FLOOR = 3;
export const PLAYER_SPEED = 6.5;      // tiles per second
export const WANDER_RATIO = 0.34;     // wraith patrol speed, of player speed
export const CHASE_RANGE = 6;         // BFS route length at which a wraith hunts
export const TOUCH_RANGE = 0.55;      // tiles; closer than this and it bites
export const INVULN_SECONDS = 1.5;    // grace after a wraith hit
export const HIT_TIME_PENALTY = 10;   // seconds added to the clock per hit
export const START_HEARTS = 3;
export const MAX_HEARTS = 5;

export const OIL_SECONDS = 12;        // lantern oil: wider light
export const OIL_LIGHT_BONUS = 1.9;   // extra light radius while it burns
export const SCROLL_SECONDS = 9;      // map scroll: whole floor revealed
export const EYES_RANGE = 5;          // tiles at which wraith eyes show in dark

export const SCORE_SHARD = 100;
export const SCORE_FIREFLY = 25;
export const SCORE_KEY = 50;
export const SCORE_FLOOR = 250;
export const TIME_BONUS_MAX = 500;
export const TIME_BONUS_PER_SECOND = 4;

// Wall bits on each cell. A set bit is a wall on that side.
export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S },
  { name: 'east',  dx: 1, dy: 0,  wall: WALL_E, opposite: WALL_W },
  { name: 'south', dx: 0, dy: 1,  wall: WALL_S, opposite: WALL_N },
  { name: 'west',  dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E },
];
