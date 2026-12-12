// pathfind.js — breadth-first search over the maze grid. Everything
// that needs a route or a distance asks here: placement, click-to-walk,
// and the wraiths deciding whether they can smell you.

import { DIRS } from './config.js';

export const cellKey = (x, y) => x + ',' + y;

// Distance (in steps) from one cell to every reachable cell.
// canStep(x, y, dir) says whether the edge out of (x, y) is open.
export function distanceField(cols, rows, canStep, fromX, fromY) {
  const dist = new Map();
  const queue = [[fromX, fromY]];
  dist.set(cellKey(fromX, fromY), 0);
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const d = dist.get(cellKey(x, y));
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (dist.has(cellKey(nx, ny))) continue;
      if (!canStep(x, y, dir)) continue;
      dist.set(cellKey(nx, ny), d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

// The shortest route from one cell to another, as a list of cells
// (start excluded, goal included), or null when there is no way through.
export function findPath(cols, rows, canStep, fromX, fromY, toX, toY) {
  if (fromX === toX && fromY === toY) return [];
  const cameFrom = new Map();
  const queue = [[fromX, fromY]];
  cameFrom.set(cellKey(fromX, fromY), null);
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (cameFrom.has(cellKey(nx, ny))) continue;
      if (!canStep(x, y, dir)) continue;
      cameFrom.set(cellKey(nx, ny), [x, y]);
      if (nx === toX && ny === toY) {
        const path = [];
        let cur = [nx, ny];
        while (cur && !(cur[0] === fromX && cur[1] === fromY)) {
          path.push({ x: cur[0], y: cur[1] });
          cur = cameFrom.get(cellKey(cur[0], cur[1]));
        }
        return path.reverse();
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}
