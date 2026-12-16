import type { CsMapMeta } from '../types/map';
import type { GrenadeType, ReplayEvent } from '../types/replay';
import { getEntityFloor, worldToRadar } from './CoordMapper';
import { isRadarWalkable, snapToNearestWalkable } from './mapPathfinder';

export interface SmokeBreakHole {
  x: number;
  y: number;
  z: number;
  radiusWorld: number;
  strength: number; // 0..1 hole visibility
  ageSec: number;
  shockProgress: number; // 0..1 shockwave expansion
}

export interface VolumetricSmokeLobe {
  dxRadar: number;
  dyRadar: number;
  radiusRadar: number;
  phase: number;
}

export interface FireSpreadLobe {
  dxRadar: number;
  dyRadar: number;
  radiusRadar: number;
  ignitionDelaySec: number;
  phase: number;
}

export interface PlayerEnvState {
  inSmoke: boolean;
  inFire: boolean;
  recentlyHurt: number; // 0..1 decaying hit flash
  isFiring: boolean;
}

export interface GrenadeEventLike {
  id: string;
  grenadeType: GrenadeType;
  throwTick: number;
  detonateTick: number;
  expireTick: number;
  from: [number, number, number];
  to: [number, number, number];
  extinguishedTick?: number;
}

export interface ActiveUtilityLike {
  id: string;
  type: GrenadeType;
  phase: 'flight' | 'active';
  to: [number, number, number];
  ageSec: number;
  totalSec: number;
  smokeBreaks?: SmokeBreakHole[];
  extinguishedSteam?: number;
}

const SMOKE_RADIUS_WORLD = 144;
const HE_BREAK_RADIUS_WORLD = 118;
const HE_SMOKE_INTERACT_WORLD = 290;
const FIRE_EXTINGUISH_DIST_WORLD = 178;

const smokeLobeCache = new Map<string, VolumetricSmokeLobe[]>();
const fireLobeCache = new Map<string, FireSpreadLobe[]>();

function seededHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function sameVerticalZone(zA: number, zB: number, map?: CsMapMeta): boolean {
  if (!map || !map.hasLower) return Math.abs(zA - zB) < 190;
  return getEntityFloor(zA, map) === getEntityFloor(zB, map) && Math.abs(zA - zB) < 220;
}

/**
 * Deterministic CS2 HE-in-smoke dispersal calculation ("炸烟").
 * Blows open a clearing window over 0.14s, holds open through 0.95s, then volumetrically refills by 1.85s.
 */
export function computeSmokeBreakState(
  smokePos: [number, number, number],
  smokeDetTick: number,
  smokeExpTick: number,
  heEvents: readonly GrenadeEventLike[],
  currentTick: number,
  tickRate: number,
  map?: CsMapMeta
): SmokeBreakHole[] {
  if (currentTick < smokeDetTick || currentTick > smokeExpTick) return [];
  const holes: SmokeBreakHole[] = [];

  for (const he of heEvents) {
    if (he.grenadeType !== 'he') continue;
    if (he.detonateTick < smokeDetTick - 6 || he.detonateTick > smokeExpTick) continue;
    const dt = (currentTick - he.detonateTick) / tickRate;
    if (dt < 0 || dt > 1.85) continue;

    const dist = Math.hypot(he.to[0] - smokePos[0], he.to[1] - smokePos[1]);
    if (dist > HE_SMOKE_INTERACT_WORLD) continue;
    if (!sameVerticalZone(smokePos[2], he.to[2], map)) continue;

    let strength = 0;
    if (dt < 0.14) strength = dt / 0.14;
    else if (dt <= 0.95) strength = 1;
    else strength = Math.max(0, 1 - (dt - 0.95) / 0.9);

    if (strength <= 0.02) continue;

    holes.push({
      x: he.to[0],
      y: he.to[1],
      z: he.to[2],
      radiusWorld: HE_BREAK_RADIUS_WORLD * (0.42 + 0.58 * strength),
      strength,
      ageSec: dt,
      shockProgress: Math.min(1, dt / 0.45),
    });
  }

  return holes;
}

/**
 * Deterministic CS2 smoke-extinguishes-fire check ("烟灭火").
 * Returns extinguished flag + 0..1 steam dissipation progress when a smoke detonates on top of burning fire.
 */
export function computeFireExtinguishBySmoke(
  fireEv: GrenadeEventLike,
  smokeEvents: readonly GrenadeEventLike[],
  currentTick: number,
  tickRate: number,
  map?: CsMapMeta
): { extinguished: boolean; steamProgress: number; extinguishTick: number | null } {
  let extTick: number | null = fireEv.extinguishedTick ?? null;

  for (const sm of smokeEvents) {
    if (sm.grenadeType !== 'smoke') continue;
    if (sm.detonateTick < fireEv.detonateTick - 6 || sm.detonateTick > fireEv.expireTick) continue;
    const dist = Math.hypot(sm.to[0] - fireEv.to[0], sm.to[1] - fireEv.to[1]);
    if (dist > FIRE_EXTINGUISH_DIST_WORLD) continue;
    if (!sameVerticalZone(fireEv.to[2], sm.to[2], map)) continue;
    if (extTick === null || sm.detonateTick < extTick) {
      extTick = sm.detonateTick;
    }
  }

  if (extTick === null || currentTick < extTick) {
    return { extinguished: false, steamProgress: 0, extinguishTick: extTick };
  }

  const dt = (currentTick - extTick) / tickRate;
  return {
    extinguished: true,
    steamProgress: Math.min(1, Math.max(0.01, dt / 1.05)),
    extinguishTick: extTick,
  };
}

/**
 * Generates wall-respecting volumetric smoke billows via BFS flood-fill over the map NavGrid.
 * Ensures smoke fills corridors/doorways naturally without leaking far through thick walls.
 */
export function getVolumetricSmokeLobes(
  map: CsMapMeta,
  worldPos: [number, number, number],
  seed: number
): VolumetricSmokeLobe[] {
  const floor = getEntityFloor(worldPos[2], map);
  const [rx0, ry0] = worldToRadar(worldPos[0], worldPos[1], map);
  const stepPx = 1024 / 160;
  const maxR = SMOKE_RADIUS_WORLD / map.scale;

  const key = `${map.id}:${floor}:${Math.round(rx0 / 8)}:${Math.round(ry0 / 8)}:${Math.round(seed * 100)}`;
  const cached = smokeLobeCache.get(key);
  if (cached) return cached;

  const [sx, sy] = snapToNearestWalkable(map.id, floor, rx0, ry0, 3);
  const startCx = Math.floor(sx / stepPx);
  const startCy = Math.floor(sy / stepPx);
  const maxCells = Math.ceil(maxR / stepPx) + 1;

  const visited = new Set<number>();
  const queue: [number, number, number][] = [[startCx, startCy, 0]];
  visited.add(startCy * 200 + startCx);
  const candidates: { dx: number; dy: number; dist: number }[] = [];

  let head = 0;
  while (head < queue.length) {
    const [cx, cy, gDist] = queue[head++];
    const crx = (cx + 0.5) * stepPx;
    const cry = (cy + 0.5) * stepPx;
    const dx = crx - rx0;
    const dy = cry - ry0;
    if (Math.hypot(dx, dy) <= maxR * 0.92 && gDist <= maxR * 1.15) {
      candidates.push({ dx, dy, dist: gDist });
    }
    if (Math.abs(cx - startCx) >= maxCells || Math.abs(cy - startCy) >= maxCells) continue;

    for (const [ox, oy, cost] of [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41],
    ] as const) {
      const nx = cx + ox;
      const ny = cy + oy;
      if (nx < 0 || nx >= 160 || ny < 0 || ny >= 160) continue;
      const k = ny * 200 + nx;
      if (visited.has(k)) continue;
      const nrx = (nx + 0.5) * stepPx;
      const nry = (ny + 0.5) * stepPx;
      const nDist = gDist + cost * stepPx;
      if (nDist > maxR * 1.08) continue;
      if (!isRadarWalkable(map.id, floor, nrx, nry)) continue;
      visited.add(k);
      queue.push([nx, ny, nDist]);
    }
  }

  const lobes: VolumetricSmokeLobe[] = [
    { dxRadar: 0, dyRadar: 0, radiusRadar: maxR * 0.68, phase: 0 },
  ];

  // Pick well-spaced walkable billows inside the flooded region
  const minSpacing = maxR * 0.34;
  // Deterministic shuffle by distance ring + seeded jitter
  candidates.sort((a, b) => {
    const da = Math.abs(a.dist - maxR * 0.48) + seededHash(a.dx + a.dy + seed * 31) * 4;
    const db = Math.abs(b.dist - maxR * 0.48) + seededHash(b.dx + b.dy + seed * 31) * 4;
    return da - db;
  });

  for (const c of candidates) {
    if (lobes.length >= 13) break;
    const tooClose = lobes.some((l) => Math.hypot(l.dxRadar - c.dx, l.dyRadar - c.dy) < minSpacing);
    if (tooClose) continue;
    const edgeFactor = Math.max(0.45, 1 - (c.dist / maxR) * 0.42);
    lobes.push({
      dxRadar: c.dx,
      dyRadar: c.dy,
      radiusRadar: maxR * (0.44 + 0.16 * edgeFactor),
      phase: seededHash(c.dx * 1.7 + c.dy * 2.3 + seed) * Math.PI * 2,
    });
  }

  // Fallback symmetry puffs if nav-cell near tiny edge returned too few
  if (lobes.length < 6) {
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3 + seed;
      lobes.push({
        dxRadar: Math.cos(ang) * maxR * 0.35,
        dyRadar: Math.sin(ang) * maxR * 0.35,
        radiusRadar: maxR * 0.54,
        phase: k * 1.1,
      });
    }
  }

  if (smokeLobeCache.size > 400) smokeLobeCache.clear();
  smokeLobeCache.set(key, lobes);
  return lobes;
}

/**
 * Generates progressive wall-conforming fire spread lobes via NavGrid BFS flood-fill.
 * Models authentic CS2 Molotov (wider, 7s) vs CT Incendiary (tighter, 5.5s) spreading around corners.
 */
export function getFireSpreadLobes(
  map: CsMapMeta,
  worldPos: [number, number, number],
  type: 'molotov' | 'incendiary',
  seed: number
): FireSpreadLobe[] {
  const floor = getEntityFloor(worldPos[2], map);
  const [rx0, ry0] = worldToRadar(worldPos[0], worldPos[1], map);
  const stepPx = 1024 / 160;
  const maxWorldR = type === 'incendiary' ? 118 : 138;
  const maxR = maxWorldR / map.scale;

  const key = `${map.id}:${floor}:${Math.round(rx0 / 8)}:${Math.round(ry0 / 8)}:${type}:${Math.round(seed * 100)}`;
  const cached = fireLobeCache.get(key);
  if (cached) return cached;

  const [sx, sy] = snapToNearestWalkable(map.id, floor, rx0, ry0, 3);
  const startCx = Math.floor(sx / stepPx);
  const startCy = Math.floor(sy / stepPx);
  const maxCells = Math.ceil(maxR / stepPx) + 1;

  const visited = new Set<number>();
  const queue: [number, number, number][] = [[startCx, startCy, 0]];
  visited.add(startCy * 200 + startCx);
  const candidates: { dx: number; dy: number; dist: number }[] = [];

  let head = 0;
  while (head < queue.length) {
    const [cx, cy, gDist] = queue[head++];
    const crx = (cx + 0.5) * stepPx;
    const cry = (cy + 0.5) * stepPx;
    const dx = crx - rx0;
    const dy = cry - ry0;
    if (Math.hypot(dx, dy) <= maxR * 0.94 && gDist <= maxR * 1.18) {
      candidates.push({ dx, dy, dist: gDist });
    }
    if (Math.abs(cx - startCx) >= maxCells || Math.abs(cy - startCy) >= maxCells) continue;

    for (const [ox, oy, cost] of [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41],
    ] as const) {
      const nx = cx + ox;
      const ny = cy + oy;
      if (nx < 0 || nx >= 160 || ny < 0 || ny >= 160) continue;
      const k = ny * 200 + nx;
      if (visited.has(k)) continue;
      const nrx = (nx + 0.5) * stepPx;
      const nry = (ny + 0.5) * stepPx;
      const nDist = gDist + cost * stepPx;
      if (nDist > maxR * 1.12) continue;
      if (!isRadarWalkable(map.id, floor, nrx, nry)) continue;
      visited.add(k);
      queue.push([nx, ny, nDist]);
    }
  }

  const lobes: FireSpreadLobe[] = [
    {
      dxRadar: 0,
      dyRadar: 0,
      radiusRadar: maxR * 0.44,
      ignitionDelaySec: 0,
      phase: 0,
    },
  ];

  const minSpacing = maxR * 0.25;
  candidates.sort((a, b) => a.dist - b.dist);

  for (const c of candidates) {
    if (lobes.length >= 20) break;
    const tooClose = lobes.some((l) => Math.hypot(l.dxRadar - c.dx, l.dyRadar - c.dy) < minSpacing);
    if (tooClose) continue;
    const normDist = Math.min(1, c.dist / Math.max(1, maxR));
    const jitter = seededHash(c.dx * 3.1 + c.dy * 1.9 + seed * 17) * 0.16;
    lobes.push({
      dxRadar: c.dx,
      dyRadar: c.dy,
      radiusRadar: maxR * (0.34 - normDist * 0.1 + seededHash(c.dx + seed) * 0.06),
      ignitionDelaySec: Math.min(1.35, normDist * 1.15 + jitter),
      phase: seededHash(c.dx * 2.1 - c.dy * 1.3 + seed) * Math.PI * 2,
    });
  }

  if (lobes.length < 6) {
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3 + seed * 2;
      lobes.push({
        dxRadar: Math.cos(ang) * maxR * 0.36,
        dyRadar: Math.sin(ang) * maxR * 0.36,
        radiusRadar: maxR * 0.38,
        ignitionDelaySec: 0.18 + k * 0.12,
        phase: k * 1.3,
      });
    }
  }

  if (fireLobeCache.size > 400) fireLobeCache.clear();
  fireLobeCache.set(key, lobes);
  return lobes;
}

/**
 * Evaluates live tactical environment states for every alive player:
 * inSmoke ("混烟"), inFire (burning), recentlyHurt (damage flash), and isFiring (muzzle active).
 */
export function computePlayerEnvStates(
  players: readonly { id: number; x: number; y: number; z: number; alive: boolean }[],
  activeUtils: readonly ActiveUtilityLike[],
  events: readonly ReplayEvent[],
  currentTick: number,
  tickRate: number,
  map?: CsMapMeta
): Map<number, PlayerEnvState> {
  const out = new Map<number, PlayerEnvState>();
  const hurtWindowTicks = Math.round(tickRate * 0.48);
  const shotWindowTicks = Math.round(tickRate * 0.18);

  const hurtIntensityByPlayer = new Map<number, number>();
  const firingPlayers = new Set<number>();

  for (const ev of events) {
    if (ev.type === 'hurt') {
      if (ev.tick <= currentTick && currentTick - ev.tick <= hurtWindowTicks) {
        const val = 1 - (currentTick - ev.tick) / Math.max(1, hurtWindowTicks);
        hurtIntensityByPlayer.set(ev.victimId, Math.max(hurtIntensityByPlayer.get(ev.victimId) || 0, val));
      }
    } else if (ev.type === 'shot') {
      if (ev.tick <= currentTick && currentTick - ev.tick <= shotWindowTicks) {
        firingPlayers.add(ev.playerId);
      }
    }
  }

  for (const p of players) {
    if (!p.alive) {
      out.set(p.id, { inSmoke: false, inFire: false, recentlyHurt: 0, isFiring: false });
      continue;
    }

    let inSmoke = false;
    let inFire = false;

    for (const u of activeUtils) {
      if (u.phase !== 'active') continue;
      if (!sameVerticalZone(p.z, u.to[2], map)) continue;

      if (u.type === 'smoke' && u.ageSec >= 0.25) {
        const dist = Math.hypot(p.x - u.to[0], p.y - u.to[1]);
        if (dist <= 142) {
          const clearedByHe = u.smokeBreaks?.some(
            (h) => h.strength > 0.35 && Math.hypot(p.x - h.x, p.y - h.y) <= h.radiusWorld * 0.92
          );
          if (!clearedByHe) inSmoke = true;
        }
      } else if ((u.type === 'molotov' || u.type === 'incendiary') && (u.extinguishedSteam ?? 0) === 0) {
        const maxR = u.type === 'incendiary' ? 116 : 134;
        const spreadFrac = Math.min(1, (u.ageSec + 0.25) / 1.15);
        const dist = Math.hypot(p.x - u.to[0], p.y - u.to[1]);
        if (dist <= maxR * spreadFrac) {
          inFire = true;
        }
      }
    }

    out.set(p.id, {
      inSmoke,
      inFire,
      recentlyHurt: hurtIntensityByPlayer.get(p.id) || 0,
      isFiring: firingPlayers.has(p.id),
    });
  }

  return out;
}
