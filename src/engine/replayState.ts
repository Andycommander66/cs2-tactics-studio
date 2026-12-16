import type { CsMapMeta } from '../types/map';
import type {
  CompactPlayerFrame,
  GrenadeType,
  ReplayEvent,
  ReplayPlayerMeta,
  ReplayRound,
  TeamSide,
} from '../types/replay';
import { getEntityFloor, worldToRadar } from './CoordMapper';
import {
  computeFireExtinguishBySmoke,
  computeSmokeBreakState,
  type GrenadeEventLike,
  type SmokeBreakHole,
} from './utilityPhysics';

export interface DeterministicC4State {
  status: 'none' | 'carried' | 'dropped' | 'planting' | 'planted' | 'defusing' | 'defused' | 'exploded';
  x: number;
  y: number;
  z: number;
  site?: 'A' | 'B';
  carrierId?: number;
  planterId?: number;
  defuserId?: number;
  plantProgress?: number; // 0..1 (~3.2s)
  bombTimeRemaining?: number; // 40.0..0.0s
  defuseProgress?: number; // 0..1
  defuseDuration?: 5 | 10;
  defuseTimeRemaining?: number;
}

export interface DeterministicUtility {
  id: string;
  type: GrenadeType;
  side: TeamSide;
  throwerId?: number;
  from: [number, number, number];
  to: [number, number, number];
  path?: [number, number, number, number][];
  bounces?: [number, number, number][];
  currentPos: [number, number, number];
  phase: 'flight' | 'active';
  progress: number;
  ageSec: number;
  remainingSec: number;
  totalSec: number;
  smokeBreaks?: SmokeBreakHole[];
  extinguishedSteam?: number;
}

/**
 * Determines whether world position (x, y, z) belongs to Bombsite A or B.
 * Respects floor separation on multi-level maps (e.g. Nuke Upper=A, Lower=B).
 */
export function resolveBombsite(
  x: number,
  y: number,
  z: number,
  map: CsMapMeta
): 'A' | 'B' {
  if (!map.sites.length) return 'A';
  const floor = getEntityFloor(z, map);
  if (map.hasLower) {
    const floorSites = map.sites.filter((s) => s.floor === floor);
    if (floorSites.length === 1) return floorSites[0].label;
  }
  const [rx, ry] = worldToRadar(x, y, map);
  let bestSite: 'A' | 'B' = map.sites[0].label;
  let bestDist = Infinity;
  for (const s of map.sites) {
    const d = (s.rx - rx) ** 2 + (s.ry - ry) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestSite = s.label;
    }
  }
  return bestSite;
}

/**
 * Resolves a player's true side (CT/T) for a frame.
 * Prefers explicit per-frame encoded team bits (flags & 256 -> bit 128 = CT),
 * falling back to halftime swap rule for legacy/compact fixtures without team bits.
 */
export function resolvePlayerSide(
  pf: CompactPlayerFrame,
  meta: ReplayPlayerMeta | undefined,
  round: ReplayRound
): TeamSide {
  const flags = pf[11];
  if ((flags & 256) !== 0) {
    return (flags & 128) !== 0 ? 'CT' : 'T';
  }
  const initialSide: TeamSide = meta?.initialSide || (pf[0] <= 5 ? 'CT' : 'T');
  // Standard MR12 halftime swap (R13..R24), overtime swaps every 3 rounds after R24
  let swapped = false;
  if (round.number >= 13 && round.number <= 24) {
    swapped = true;
  } else if (round.number > 24) {
    const otIndex = Math.floor((round.number - 25) / 3);
    swapped = otIndex % 2 === 1;
  }
  return swapped ? (initialSide === 'CT' ? 'T' : 'CT') : initialSide;
}

/**
 * Pure deterministic C4 lifecycle evaluation at an arbitrary tick.
 * Guarantees 100% clean rollback on timeline scrubbing, rewinding, or round switching.
 */
export function computeC4StateAtTick(
  round: ReplayRound,
  players: { id: number; x: number; y: number; z: number; alive: boolean; hasC4: boolean; hasKit: boolean; planting: boolean; defusing: boolean }[],
  tick: number,
  map: CsMapMeta,
  tickRate: number
): DeterministicC4State {
  const plantDurationTicks = Math.round(3.15 * tickRate);
  const c4TimerSec = 40;

  let droppedPos: [number, number, number] | null = null;
  let plantStart: { tick: number; playerId?: number; x: number; y: number; z: number; site?: 'A' | 'B' } | null = null;
  let planterKilledAt: number | null = null;
  let planted: { tick: number; x: number; y: number; z: number; site: 'A' | 'B' } | null = null;
  let defuseStart: { tick: number; playerId?: number; hasKit: boolean; x: number; y: number; z: number } | null = null;
  let defusedTick: number | null = null;
  let explodedTick: number | null = null;

  for (const ev of round.events) {
    if (ev.type === 'grenade') continue;
    if (ev.tick > tick) break;

    switch (ev.type) {
      case 'bomb_dropped':
        droppedPos = [ev.x, ev.y, ev.z];
        break;
      case 'bomb_pickup':
        droppedPos = null;
        break;
      case 'bomb_plant_start':
        plantStart = {
          tick: ev.tick,
          playerId: ev.playerId,
          x: ev.x,
          y: ev.y,
          z: ev.z,
          site: ev.site || resolveBombsite(ev.x, ev.y, ev.z, map),
        };
        planterKilledAt = null;
        break;
      case 'bomb_plant_abort':
        plantStart = null;
        planterKilledAt = null;
        break;
      case 'kill':
        if (
          plantStart &&
          !planted &&
          plantStart.playerId !== undefined &&
          ev.victimId === plantStart.playerId &&
          ev.tick >= plantStart.tick &&
          ev.tick < plantStart.tick + plantDurationTicks
        ) {
          planterKilledAt = ev.tick;
        }
        break;
      case 'bomb_planted':
        droppedPos = null;
        plantStart = null;
        planterKilledAt = null;
        planted = {
          tick: ev.tick,
          x: ev.x,
          y: ev.y,
          z: ev.z,
          site: ev.site || resolveBombsite(ev.x, ev.y, ev.z, map),
        };
        break;
      case 'bomb_defuse_start': {
        const p = players.find((pl) => pl.id === ev.playerId);
        const hasKit = ev.hasKit !== undefined ? ev.hasKit : Boolean(p?.hasKit);
        defuseStart = {
          tick: ev.tick,
          playerId: ev.playerId,
          hasKit,
          x: ev.x,
          y: ev.y,
          z: ev.z,
        };
        break;
      }
      case 'bomb_defuse_abort':
        defuseStart = null;
        break;
      case 'bomb_defused':
        defuseStart = null;
        defusedTick = ev.tick;
        break;
      case 'bomb_exploded':
        defuseStart = null;
        explodedTick = ev.tick;
        break;
    }
  }

  // Fallback promotion for demos that omit bomb_planted event (e.g. certain MatchZy configs)
  if (
    !planted &&
    plantStart &&
    (defuseStart ||
      defusedTick !== null ||
      explodedTick !== null ||
      (tick >= plantStart.tick + plantDurationTicks && planterKilledAt === null))
  ) {
    planted = {
      tick: plantStart.tick + plantDurationTicks,
      x: plantStart.x,
      y: plantStart.y,
      z: plantStart.z,
      site: plantStart.site || resolveBombsite(plantStart.x, plantStart.y, plantStart.z, map),
    };
    plantStart = null;
    droppedPos = null;
  }

  if (planted) {
    if (defusedTick !== null) {
      return {
        status: 'defused',
        x: planted.x,
        y: planted.y,
        z: planted.z,
        site: planted.site,
      };
    }
    if (explodedTick !== null) {
      return {
        status: 'exploded',
        x: planted.x,
        y: planted.y,
        z: planted.z,
        site: planted.site,
        bombTimeRemaining: 0,
      };
    }

    const elapsedSec = (tick - planted.tick) / tickRate;
    const bombTimeRemaining = Math.max(0, c4TimerSec - elapsedSec);

    // Check active defuser (either from event or frame flag)
    const activeDefuser = defuseStart
      ? players.find((p) => p.id === defuseStart!.playerId)
      : players.find((p) => p.alive && p.defusing);

    if (defuseStart && (!activeDefuser || activeDefuser.alive)) {
      const defuseDuration: 5 | 10 = defuseStart.hasKit ? 5 : 10;
      const defElapsed = (tick - defuseStart.tick) / tickRate;
      if (defElapsed >= 0 && defElapsed <= defuseDuration + 0.5) {
        return {
          status: 'defusing',
          x: planted.x,
          y: planted.y,
          z: planted.z,
          site: planted.site,
          defuserId: defuseStart.playerId,
          bombTimeRemaining,
          defuseDuration,
          defuseProgress: Math.min(1, defElapsed / defuseDuration),
          defuseTimeRemaining: Math.max(0, defuseDuration - defElapsed),
        };
      }
    }

    return {
      status: 'planted',
      x: planted.x,
      y: planted.y,
      z: planted.z,
      site: planted.site,
      bombTimeRemaining,
    };
  }

  if (plantStart) {
    const planter = players.find((p) => p.id === plantStart!.playerId);
    if (!planter || planter.alive) {
      const progress = Math.min(1, Math.max(0, (tick - plantStart.tick) / plantDurationTicks));
      return {
        status: 'planting',
        x: plantStart.x,
        y: plantStart.y,
        z: plantStart.z,
        site: plantStart.site,
        planterId: plantStart.playerId,
        plantProgress: progress,
      };
    }
  }

  const carrier = players.find((p) => p.alive && p.hasC4);
  if (carrier) {
    return {
      status: 'carried',
      x: carrier.x,
      y: carrier.y,
      z: carrier.z,
      carrierId: carrier.id,
    };
  }

  if (droppedPos) {
    return {
      status: 'dropped',
      x: droppedPos[0],
      y: droppedPos[1],
      z: droppedPos[2],
    };
  }

  return { status: 'none', x: 0, y: 0, z: 0 };
}

/**
 * Pure deterministic grenade evaluation at an arbitrary tick.
 * Ensures zero lingering ghost smokes/molotovs when scrubbing backward or changing rounds.
 */
export function computeActiveUtilitiesAtTick(
  round: ReplayRound,
  tick: number,
  tickRate: number,
  map?: CsMapMeta
): DeterministicUtility[] {
  const grenadeEvents = round.events.filter(
    (e): e is Extract<ReplayEvent, { type: 'grenade' }> => e.type === 'grenade'
  );
  const heEvents: GrenadeEventLike[] = grenadeEvents.filter((e) => e.grenadeType === 'he');
  const smokeEvents: GrenadeEventLike[] = grenadeEvents.filter((e) => e.grenadeType === 'smoke');

  const active: DeterministicUtility[] = [];
  for (const ev of grenadeEvents) {
    if (tick < ev.throwTick || tick > ev.expireTick) continue;

    if (tick < ev.detonateTick) {
      const span = Math.max(1, ev.detonateTick - ev.throwTick);
      const prog = Math.min(1, Math.max(0, (tick - ev.throwTick) / span));
      let curPos: [number, number, number] = [
        ev.from[0] + (ev.to[0] - ev.from[0]) * prog,
        ev.from[1] + (ev.to[1] - ev.from[1]) * prog,
        ev.from[2] + (ev.to[2] - ev.from[2]) * prog,
      ];
      if (ev.path && ev.path.length > 1) {
        if (tick <= ev.path[0][0]) {
          curPos = [ev.path[0][1], ev.path[0][2], ev.path[0][3]];
        } else if (tick >= ev.path[ev.path.length - 1][0]) {
          const last = ev.path[ev.path.length - 1];
          const remSpan = Math.max(1, ev.detonateTick - last[0]);
          const s = Math.min(1, Math.max(0, (tick - last[0]) / remSpan));
          curPos = [
            last[1] + (ev.to[0] - last[1]) * s,
            last[2] + (ev.to[1] - last[2]) * s,
            last[3] + (ev.to[2] - last[3]) * s,
          ];
        } else {
          for (let i = 0; i < ev.path.length - 1; i++) {
            const pA = ev.path[i];
            const pB = ev.path[i + 1];
            if (tick >= pA[0] && tick <= pB[0]) {
              const s = (tick - pA[0]) / Math.max(1, pB[0] - pA[0]);
              curPos = [
                pA[1] + (pB[1] - pA[1]) * s,
                pA[2] + (pB[2] - pA[2]) * s,
                pA[3] + (pB[3] - pA[3]) * s,
              ];
              break;
            }
          }
        }
      }
      active.push({
        id: ev.id,
        type: ev.grenadeType,
        side: ev.throwerSide,
        throwerId: ev.throwerId,
        from: ev.from,
        to: ev.to,
        path: ev.path,
        bounces: ev.bounces,
        currentPos: curPos,
        phase: 'flight',
        progress: prog,
        ageSec: (tick - ev.throwTick) / tickRate,
        remainingSec: 0,
        totalSec: span / tickRate,
      });
    } else {
      const totalSec = Math.max(0.2, (ev.expireTick - ev.detonateTick) / tickRate);
      const remainingSec = Math.max(0, (ev.expireTick - tick) / tickRate);
      const ageSec = Math.max(0, (tick - ev.detonateTick) / tickRate);

      let smokeBreaks: SmokeBreakHole[] | undefined;
      if (ev.grenadeType === 'smoke') {
        const holes = computeSmokeBreakState(
          ev.to,
          ev.detonateTick,
          ev.expireTick,
          heEvents,
          tick,
          tickRate,
          map
        );
        if (holes.length > 0) smokeBreaks = holes;
      }

      let extinguishedSteam = 0;
      if (ev.grenadeType === 'molotov' || ev.grenadeType === 'incendiary') {
        const ext = computeFireExtinguishBySmoke(ev, smokeEvents, tick, tickRate, map);
        if (ext.extinguished) {
          if (ext.steamProgress >= 1) continue;
          extinguishedSteam = ext.steamProgress;
        }
      }

      active.push({
        id: ev.id,
        type: ev.grenadeType,
        side: ev.throwerSide,
        throwerId: ev.throwerId,
        from: ev.from,
        to: ev.to,
        path: ev.path,
        bounces: ev.bounces,
        currentPos: ev.to,
        phase: 'active',
        progress: remainingSec / totalSec,
        ageSec,
        remainingSec,
        totalSec,
        smokeBreaks,
        extinguishedSteam,
      });
    }
  }
  return active;
}

/**
 * Computes flash-blind intensity (0..1) from frame sample and player_blind events.
 */
export function computePlayerFlashAlpha(
  playerId: number,
  frameFlashAlpha: number,
  events: ReplayEvent[],
  tick: number,
  tickRate: number
): number {
  let alpha = frameFlashAlpha;
  for (const ev of events) {
    if (ev.type !== 'blind' || ev.victimId !== playerId) continue;
    if (tick < ev.tick) continue;
    const elapsed = (tick - ev.tick) / tickRate;
    if (elapsed >= 0 && elapsed < ev.duration) {
      const decay = Math.max(0, 1 - elapsed / Math.max(0.2, ev.duration));
      if (decay > alpha) alpha = decay;
    }
  }
  return Math.min(1, Math.max(0, alpha));
}
