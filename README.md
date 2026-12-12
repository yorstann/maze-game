# Lentera Labirin — a lantern maze game

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/yorstann/maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/yorstann/maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

You are a small lantern wisp in a dark maze. Your light shows only a
few tiles around you; the map in the corner fills in as you explore.
Collect **3 ember shards** on each floor, then reach the golden
**EXIT**. Five floors down — each bigger, darker, wearing its own
colours (ember stone, root-green, echo-violet, drowned teal,
moon-silver indigo), and haunted by more wraiths than the last. The
side panel leads with your goal as a checklist — key, gate, shards,
exit, the current step lit — then the map, then what every icon
means, fireflies included.

## How it plays

- **WASD / arrow keys** walk tile to tile; **click a lit tile** to
  pathfind there (only as far as your light reaches).
- From floor 2, a **locked GATE** guards the farthest shard. The
  **KEY** is somewhere on your side — the gate is the only way through.
- **Lantern oil** widens your light for 12 seconds. A **map scroll**
  reveals the whole floor for 9 seconds. Both sit mid-route, so
  detouring for them is a real choice.
- **Fireflies** glitter in dead ends: points for the wrong turns.
- **Wraiths** patrol until the route to you is short, then hunt along
  it. In the dark you see only their red eyes. A touch costs a heart,
  adds 10 seconds, and sends you back to the entrance. Hearts belong
  to the run; clearing a floor mends one.
- Every floor is timed and counted — steps, score, and a per-floor
  time bonus. **P** pauses, **M** mutes, **R** twice restarts the run.

## Run it

Static files, no build step, no network. Either open `game/index.html`
in a desktop browser, or:

```sh
node serve.ts        # then open http://localhost:8080
```

Hand in (copies `game/` + `screenshots/` out and writes the dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are frozen seeded poses of the real game
(`game/src/shots.js`, test hook only): `?shot=play|gate|deep|victory&seed=7`,
listed in `shots.json` — the hunt, the locked gate, the deepest
floor, and the way out. Logic checks: `node tools/check.mjs`.

## Source layout

One clear job per file under `game/src/`:

| File | Job |
| --- | --- |
| `config.js` | every tuning number: floors, speeds, scoring |
| `random.js` | seeded RNG, so floors repeat exactly |
| `maze.js` | carves floors; BFS-distance placement; gate + key proof |
| `pathfind.js` | breadth-first routes and distance fields |
| `player.js` | the wisp's glide, bump, and clicked routes |
| `wraiths.js` | patrol/hunt AI that only turns at tile centres |
| `audio.js` | synthesized WebAudio chimes, thuds, warnings |
| `render.js` | lantern fog, bevelled walls, labelled gate/key/exit, HUD, cards |
| `minimap.js` | side panel: map that fills as you explore, goal, legend |
| `shots.js` | test hook only: frozen screenshot poses |
| `main.js` | state, input, loop, pickups, scoring |

Vanilla JavaScript, no libraries, no assets — every sound is
synthesized and every pixel is drawn. `vendor/makefun-game.ts` is the
kit's dossier library, unchanged. MIT licensed.
