import type { MapLayoutData } from '../data/maps';

type Point = { x: number; z: number };
// One clearance grid per layout. Search only on a new patrol destination, never per frame.
const grids = new WeakMap<MapLayoutData, Uint8Array>();
export function forestRoute(layout: MapLayoutData, from: Point, to: Point): Point[] {
  const { maxX: x, maxZ: z } = layout.preset.bounds;
  const width = 2 * x + 1,
    size = width * (2 * z + 1);
  const coords = (i: number) => ({ x: (i % width) - x, z: Math.floor(i / width) - z });
  let grid = grids.get(layout);
  if (!grid) {
    grid = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      const p = coords(i);
      if (
        layout.colliders.some(
          (c) =>
            c.collidable !== false &&
            c.y < 1.72 &&
            Math.abs(c.x - p.x) < c.w / 2 + 0.62 &&
            Math.abs(c.z - p.z) < c.d / 2 + 0.62,
        )
      )
        grid[i] = 1;
    }
    grids.set(layout, grid);
  }
  const nearest = (p: Point) => {
    let best = Infinity,
      candidate = 0;
    for (let i = 0; i < size; i++) {
      if (grid[i]) continue;
      const q = coords(i),
        d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < best) {
        candidate = i;
        best = d;
      }
    }
    return candidate;
  };
  const start = nearest(from),
    goal = nearest(to);
  const parent = new Int32Array(size).fill(-1),
    queue = new Int32Array(size);
  queue[0] = start;
  parent[start] = start;
  let end = 1;
  for (let k = 0; k < end && parent[goal] === -1; k++) {
    const i = queue[k];
    for (const step of [1, -1, width, -width]) {
      const j = i + step;
      if (!grid[j] && parent[j] === -1) {
        queue[end++] = j;
        parent[j] = i;
      }
    }
  }
  if (parent[goal] === -1) return [];
  const route: Point[] = [];
  let prev = 0;
  for (let i = goal; i !== start; i = parent[i]) {
    const step = parent[i] - i;
    if (step !== prev) route.push(coords(i));
    prev = step;
  }
  return route.reverse();
}
