// random.js — a tiny seeded random source, so every floor is
// reproducible from its seed (the screenshot hook relies on this)
// and a fresh run still gets fresh mazes.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  // mulberry32: small, fast, good enough for maze carving.
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng, n) {
  return Math.floor(rng() * n);
}

export function pick(rng, list) {
  return list[randInt(rng, list.length)];
}

export function shuffled(rng, list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

// Mix a run seed with a floor number so floors differ but repeat exactly.
export function floorSeed(runSeed, floorIndex) {
  let h = (runSeed >>> 0) ^ Math.imul(floorIndex + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}
