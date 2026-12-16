import { MAP_NAV_GRIDS, NAV_GRID_SIZE } from '../data/navGrids';
import type { CsMapMeta, MapId } from '../types/map';
import { getEntityFloor, radarToWorld, worldToRadar } from './CoordMapper';

interface NavCacheEntry {
  walk: Uint8Array;
  clearance: Uint8Array;
}

const navCache = new Map<string, NavCacheEntry>();
const pathLru = new Map<string, [number, number, number][]>();
const PATH_LRU_LIMIT = 512;

function decodeBase64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function getNavKey(mapId: MapId, floor: 'upper' | 'lower'): string {
  if (floor === 'lower') {
    const lowerKey = `${mapId}_lower`;
    if (lowerKey in MAP_NAV_GRIDS) return lowerKey;
  }
  return mapId;
}

function getNavData(mapId: MapId, floor: 'upper' | 'lower' = 'upper'): NavCacheEntry | null {
  const key = getNavKey(mapId, floor);
  const existing = navCache.get(key);
  if (existing) return existing;

  const b64 = MAP_NAV_GRIDS[key];
  if (!b64) return null;

  const bytes = decodeBase64Bytes(b64);
  const n = NAV_GRID_SIZE;
  const total = n * n;
  const walk = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if ((bytes[i >> 3] & (1 << (i & 7))) !== 0) {
      walk[i] = 1;
    }
  }

  // Fast 2-pass Chamfer distance field from walls/void (0 = blocked, >=1 = walkable clearance)
  const clearance = new Uint8Array(total);
  const INF = 250;
  for (let i = 0; i < total; i++) clearance[i] = walk[i] ? INF : 0;

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (!clearance[i]) continue;
      let d = clearance[i];
      if (x > 0) d = Math.min(d, clearance[i - 1] + 1);
      if (y > 0) d = Math.min(d, clearance[i - n] + 1);
      clearance[i] = d;
    }
  }
  for (let y = n - 1; y >= 0; y--) {
    for (let x = n - 1; x >= 0; x--) {
      const i = y * n + x;
      if (!clearance[i]) continue;
      let d = clearance[i];
      if (x < n - 1) d = Math.min(d, clearance[i + 1] + 1);
      if (y < n - 1) d = Math.min(d, clearance[i + n] + 1);
      clearance[i] = d;
    }
  }

  const entry = { walk, clearance };
  navCache.set(key, entry);
  return entry;
}

function radarToCell(rx: number, ry: number): [number, number] {
  const cx = Math.max(0, Math.min(NAV_GRID_SIZE - 1, Math.floor((rx / 1024) * NAV_GRID_SIZE)));
  const cy = Math.max(0, Math.min(NAV_GRID_SIZE - 1, Math.floor((ry / 1024) * NAV_GRID_SIZE)));
  return [cx, cy];
}

function cellToRadar(cx: number, cy: number): [number, number] {
  const step = 1024 / NAV_GRID_SIZE;
  return [(cx + 0.5) * step, (cy + 0.5) * step];
}

export function isRadarWalkable(
  mapId: MapId,
  floor: 'upper' | 'lower',
  rx: number,
  ry: number
): boolean {
  const nav = getNavData(mapId, floor);
  if (!nav) return true;
  if (rx < 0 || rx >= 1024 || ry < 0 || ry >= 1024) return false;
  const [cx, cy] = radarToCell(rx, ry);
  return nav.walk[cy * NAV_GRID_SIZE + cx] === 1;
}

function isCellWalkable(walk: Uint8Array, cx: number, cy: number): boolean {
  if (cx < 0 || cx >= NAV_GRID_SIZE || cy < 0 || cy >= NAV_GRID_SIZE) return false;
  return walk[cy * NAV_GRID_SIZE + cx] === 1;
}

function hasWalkableLosRadar(
  walk: Uint8Array,
  rx0: number,
  ry0: number,
  rx1: number,
  ry1: number
): boolean {
  const steps = Math.max(3, Math.ceil(Math.hypot(rx1 - rx0, ry1 - ry0) / 2.0));
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const [cx, cy] = radarToCell(rx0 + (rx1 - rx0) * t, ry0 + (ry1 - ry0) * t);
    if (!isCellWalkable(walk, cx, cy)) return false;
  }
  return true;
}

export function snapToNearestWalkable(
  mapId: MapId,
  floor: 'upper' | 'lower',
  rx: number,
  ry: number,
  maxRadiusCells = 12
): [number, number] {
  const nav = getNavData(mapId, floor);
  if (!nav) return [rx, ry];
  const [cx0, cy0] = radarToCell(rx, ry);
  if (nav.walk[cy0 * NAV_GRID_SIZE + cx0] === 1) return [rx, ry];

  for (let rad = 1; rad <= maxRadiusCells; rad++) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const cx = cx0 + dx;
        const cy = cy0 + dy;
        if (!isCellWalkable(nav.walk, cx, cy)) continue;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = [cx, cy];
        }
      }
    }
    if (best) return cellToRadar(best[0], best[1]);
  }
  return [rx, ry];
}

// Binary min-heap for fast A* search on 160x160 grid
class MinHeap {
  private idx: number[] = [];
  private fScore: Float32Array;
  constructor(fScore: Float32Array) {
    this.fScore = fScore;
  }
  get size(): number {
    return this.idx.length;
  }
  push(node: number): void {
    this.idx.push(node);
    this.up(this.idx.length - 1);
  }
  pop(): number {
    const top = this.idx[0];
    const last = this.idx.pop()!;
    if (this.idx.length > 0) {
      this.idx[0] = last;
      this.down(0);
    }
    return top;
  }
  private up(i: number): void {
    const v = this.idx[i];
    const fv = this.fScore[v];
    while (i > 0) {
      const p = (i - 1) >> 1;
      const pv = this.idx[p];
      if (this.fScore[pv] <= fv) break;
      this.idx[i] = pv;
      i = p;
    }
    this.idx[i] = v;
  }
  private down(i: number): void {
    const n = this.idx.length;
    const v = this.idx[i];
    const fv = this.fScore[v];
    while (true) {
      const l = (i << 1) + 1;
      if (l >= n) break;
      let best = l;
      const r = l + 1;
      if (r < n && this.fScore[this.idx[r]] < this.fScore[this.idx[l]]) best = r;
      if (this.fScore[this.idx[best]] >= fv) break;
      this.idx[i] = this.idx[best];
      i = best;
    }
    this.idx[i] = v;
  }
}

function filletCorridorCorners(
  pts: [number, number][],
  walk: Uint8Array
): [number, number][] {
  if (pts.length <= 2) return pts;
  const out: [number, number][] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const next = pts[i + 1];
    const len1 = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    const len2 = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    if (len1 < 10 || len2 < 10) {
      out.push(cur);
      continue;
    }
    const trim = Math.min(26, len1 * 0.34, len2 * 0.34);
    const pIn: [number, number] = [
      cur[0] + ((prev[0] - cur[0]) / len1) * trim,
      cur[1] + ((prev[1] - cur[1]) / len1) * trim,
    ];
    const pOut: [number, number] = [
      cur[0] + ((next[0] - cur[0]) / len2) * trim,
      cur[1] + ((next[1] - cur[1]) / len2) * trim,
    ];
    const curvePts: [number, number][] = [];
    const steps = 4;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const omt = 1 - u;
      curvePts.push([
        omt * omt * pIn[0] + 2 * omt * u * cur[0] + u * u * pOut[0],
        omt * omt * pIn[1] + 2 * omt * u * cur[1] + u * u * pOut[1],
      ]);
    }
    let curveWalkable = true;
    for (let s = 0; s < curvePts.length - 1; s++) {
      if (
        !hasWalkableLosRadar(
          walk,
          curvePts[s][0],
          curvePts[s][1],
          curvePts[s + 1][0],
          curvePts[s + 1][1]
        )
      ) {
        curveWalkable = false;
        break;
      }
    }
    if (curveWalkable) {
      out.push(...curvePts);
    } else {
      out.push(cur);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function findCorridorPathWorld(
  map: CsMapMeta,
  from: [number, number, number],
  to: [number, number, number],
  opts: { smoothCorners?: boolean } = {}
): [number, number, number][] {
  const smoothCorners = opts.smoothCorners !== false;
  const dist2d = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (dist2d < 4) return [from, to];

  const floorFrom = getEntityFloor(from[2], map);
  const floorTo = getEntityFloor(to[2], map);

  // Across-floor transition (e.g. Nuke Secret -> B Lower, Vertigo Lower -> A Upper)
  if (floorFrom !== floorTo) {
    return [from, to];
  }

  const nav = getNavData(map.id, floorFrom);
  if (!nav) return [from, to];

  const [rawRx1, rawRy1] = worldToRadar(from[0], from[1], map);
  const [rawRx2, rawRy2] = worldToRadar(to[0], to[1], map);
  const fromSnapped = !isRadarWalkable(map.id, floorFrom, rawRx1, rawRy1);
  const toSnapped = !isRadarWalkable(map.id, floorFrom, rawRx2, rawRy2);

  const lruKey = `${map.id}|${floorFrom}|${Math.round(rawRx1 / 4)},${Math.round(rawRy1 / 4)}|${Math.round(rawRx2 / 4)},${Math.round(rawRy2 / 4)}|${smoothCorners ? 1 : 0}`;
  const cached = pathLru.get(lruKey);
  if (cached) {
    if (cached.length === 2 && !fromSnapped && !toSnapped) return [from, to];
    return [
      fromSnapped ? cached[0] : from,
      ...cached.slice(1, -1),
      toSnapped ? cached[cached.length - 1] : to,
    ];
  }

  const [rx1, ry1] = snapToNearestWalkable(map.id, floorFrom, rawRx1, rawRy1, 14);
  const [rx2, ry2] = snapToNearestWalkable(map.id, floorFrom, rawRx2, rawRy2, 14);
  const startWorld: [number, number, number] = fromSnapped
    ? [...radarToWorld(rx1, ry1, map), from[2]]
    : from;
  const endWorld: [number, number, number] = toSnapped
    ? [...radarToWorld(rx2, ry2, map), to[2]]
    : to;

  // Fast direct LOS check
  if (hasWalkableLosRadar(nav.walk, rx1, ry1, rx2, ry2)) {
    const res: [number, number, number][] = [startWorld, endWorld];
    pathLru.set(lruKey, res);
    return res;
  }

  // 8-dir A* search
  const n = NAV_GRID_SIZE;
  const total = n * n;
  const [sx, sy] = radarToCell(rx1, ry1);
  const [gx, gy] = radarToCell(rx2, ry2);
  const startIdx = sy * n + sx;
  const goalIdx = gy * n + gx;

  const gScore = new Float32Array(total).fill(1e9);
  const fScore = new Float32Array(total).fill(1e9);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);

  const octile = (cx: number, cy: number) => {
    const dx = Math.abs(cx - gx);
    const dy = Math.abs(cy - gy);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  };

  gScore[startIdx] = 0;
  fScore[startIdx] = octile(sx, sy);
  const open = new MinHeap(fScore);
  open.push(startIdx);

  const dirs: [number, number, number][] = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];

  let found = false;
  let expansions = 0;
  while (open.size > 0 && expansions < total) {
    const cur = open.pop();
    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;
    expansions++;

    const cx = cur % n;
    const cy = Math.floor(cur / n);

    for (const [dx, dy, baseCost] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= n || ny < 0 || ny >= n) continue;
      const ni = ny * n + nx;
      if (closed[ni] || !nav.walk[ni]) continue;

      // Prevent diagonal corner clipping across walls
      if (dx !== 0 && dy !== 0) {
        if (!nav.walk[cy * n + nx] || !nav.walk[ny * n + cx]) continue;
      }

      // Soft centerline preference keeps players naturally clear of wall edges
      const clr = nav.clearance[ni];
      const wallPenalty = clr <= 1 ? 1.8 : clr === 2 ? 0.55 : 0;
      const tentative = gScore[cur] + baseCost + wallPenalty;

      if (tentative < gScore[ni]) {
        cameFrom[ni] = cur;
        gScore[ni] = tentative;
        fScore[ni] = tentative + octile(nx, ny);
        open.push(ni);
      }
    }
  }

  if (!found) {
    const res: [number, number, number][] = [from, to];
    pathLru.set(lruKey, res);
    return res;
  }

  // Reconstruct cell path and convert to exact radar coords for dense LOS string-pulling
  const cells: [number, number][] = [];
  let trace = goalIdx;
  while (trace !== -1) {
    cells.push([trace % n, Math.floor(trace / n)]);
    trace = cameFrom[trace];
  }
  cells.reverse();

  const rawPts: [number, number][] = cells.map(([cx, cy], idx) => {
    if (idx === 0) return [rx1, ry1];
    if (idx === cells.length - 1) return [rx2, ry2];
    return cellToRadar(cx, cy);
  });

  // Greedy LOS string-pulling directly on emitted radar coords (guarantees 100% walkable segments)
  let radarPts: [number, number][] = [rawPts[0]];
  let anchorIdx = 0;
  while (anchorIdx < rawPts.length - 1) {
    let farthest = rawPts.length - 1;
    while (farthest > anchorIdx + 1) {
      if (
        hasWalkableLosRadar(
          nav.walk,
          rawPts[anchorIdx][0],
          rawPts[anchorIdx][1],
          rawPts[farthest][0],
          rawPts[farthest][1]
        )
      ) {
        break;
      }
      farthest--;
    }
    radarPts.push(rawPts[farthest]);
    anchorIdx = farthest;
  }

  if (smoothCorners && radarPts.length >= 3) {
    radarPts = filletCorridorCorners(radarPts, nav.walk);
  }

  // Compute polyline cumulative length to interpolate Z smoothly across intermediate points
  const cumLen = [0];
  for (let i = 1; i < radarPts.length; i++) {
    cumLen.push(
      cumLen[i - 1] + Math.hypot(radarPts[i][0] - radarPts[i - 1][0], radarPts[i][1] - radarPts[i - 1][1])
    );
  }
  const tot = Math.max(0.001, cumLen[cumLen.length - 1]);

  const worldPts: [number, number, number][] = radarPts.map(([rx, ry], idx) => {
    if (idx === 0) return startWorld;
    if (idx === radarPts.length - 1) return endWorld;
    const frac = cumLen[idx] / tot;
    const wz = from[2] + (to[2] - from[2]) * frac;
    const [wx, wy] = radarToWorld(rx, ry, map);
    return [wx, wy, wz];
  });

  if (pathLru.size >= PATH_LRU_LIMIT) {
    const firstKey = pathLru.keys().next().value;
    if (firstKey) pathLru.delete(firstKey);
  }
  pathLru.set(lruKey, worldPts);
  return worldPts;
}

export interface PolylineMetrics {
  points: [number, number, number][];
  cumLen: number[];
  totalLen: number;
  sampleAtDist: (dist: number, fallbackYaw?: number) => {
    x: number;
    y: number;
    z: number;
    tangentYaw: number;
  };
}

export function computePolylineMetrics(points: [number, number, number][]): PolylineMetrics {
  const cumLen: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const seg = Math.hypot(
      points[i][0] - points[i - 1][0],
      points[i][1] - points[i - 1][1]
    );
    cumLen.push(cumLen[i - 1] + seg);
  }
  const totalLen = cumLen[cumLen.length - 1] || 0;

  const evalPosAtDist = (dist: number): [number, number, number] => {
    if (points.length === 0) return [0, 0, 0];
    if (points.length === 1 || totalLen <= 0.001) return points[0];
    const d = Math.max(0, Math.min(totalLen, dist));
    for (let i = 0; i < points.length - 1; i++) {
      if (d <= cumLen[i + 1] + 1e-4) {
        const segLen = Math.max(1e-4, cumLen[i + 1] - cumLen[i]);
        const frac = Math.max(0, Math.min(1, (d - cumLen[i]) / segLen));
        return [
          points[i][0] + (points[i + 1][0] - points[i][0]) * frac,
          points[i][1] + (points[i + 1][1] - points[i][1]) * frac,
          points[i][2] + (points[i + 1][2] - points[i][2]) * frac,
        ];
      }
    }
    return points[points.length - 1];
  };

  const sampleAtDist = (dist: number, fallbackYaw = 0) => {
    const pos = evalPosAtDist(dist);
    // Look ahead 55 CS2 units along corridor for smooth cornering yaw
    const lookDist = Math.min(totalLen, dist + 55);
    const ahead = evalPosAtDist(lookDist);
    let dx = ahead[0] - pos[0];
    let dy = ahead[1] - pos[1];
    if (Math.hypot(dx, dy) < 2 && totalLen > 2) {
      const back = evalPosAtDist(Math.max(0, dist - 55));
      dx = pos[0] - back[0];
      dy = pos[1] - back[1];
    }
    const tangentYaw =
      Math.hypot(dx, dy) >= 2 ? (Math.atan2(dy, dx) * 180) / Math.PI : fallbackYaw;
    return { x: pos[0], y: pos[1], z: pos[2], tangentYaw };
  };

  return { points, cumLen, totalLen, sampleAtDist };
}

export function estimateRealisticMoveSec(worldDist: number, weaponSpeed = 235): number {
  if (worldDist < 20) return 1.0;
  return Math.max(0.8, Math.round((worldDist / Math.max(100, weaponSpeed)) * 10) / 10);
}
