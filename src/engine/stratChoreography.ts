import type { CsMapMeta } from '../types/map';
import type { GrenadeType, TeamSide } from '../types/replay';
import type {
  StratActor,
  StratDocument,
  StratKeyframe,
  StratLoadout,
  StratUtility,
  WaypointAction,
} from '../types/strat';
import {
  computePolylineMetrics,
  estimateRealisticMoveSec,
  findCorridorPathWorld,
} from './mapPathfinder';

export interface LoadoutPresetDef {
  id: 'full_rifle' | 'awp' | 'smg_force' | 'deagle_eco' | 'pistol_util';
  label: string;
  enLabel: string;
  build: (side: TeamSide) => StratLoadout;
}

export const LOADOUT_PRESETS: LoadoutPresetDef[] = [
  {
    id: 'full_rifle',
    label: '步枪全装',
    enLabel: 'Full Rifle',
    build: (side) => ({
      primary: side === 'CT' ? 'm4a1_silencer' : 'ak47',
      secondary: side === 'CT' ? 'usp_silencer' : 'glock',
      armor: 'helmet',
      hasKit: side === 'CT',
      utilities:
        side === 'CT'
          ? ['smoke', 'flash', 'incendiary', 'he']
          : ['smoke', 'flash', 'molotov', 'he'],
    }),
  },
  {
    id: 'awp',
    label: '狙击 AWP',
    enLabel: 'AWP',
    build: (side) => ({
      primary: 'awp',
      secondary: side === 'CT' ? 'usp_silencer' : 'p250',
      armor: 'helmet',
      hasKit: side === 'CT',
      utilities:
        side === 'CT'
          ? ['smoke', 'flash', 'flash', 'he']
          : ['smoke', 'flash', 'molotov', 'flash'],
    }),
  },
  {
    id: 'smg_force',
    label: '半起冲锋',
    enLabel: 'SMG Force',
    build: (side) => ({
      primary: side === 'CT' ? 'mp9' : 'mac10',
      secondary: side === 'CT' ? 'usp_silencer' : 'glock',
      armor: 'helmet',
      hasKit: false,
      utilities:
        side === 'CT'
          ? ['smoke', 'flash', 'incendiary']
          : ['smoke', 'flash', 'molotov'],
    }),
  },
  {
    id: 'deagle_eco',
    label: '强起沙鹰',
    enLabel: 'Deagle',
    build: () => ({
      primary: undefined,
      secondary: 'deagle',
      armor: 'kevlar',
      hasKit: false,
      utilities: ['flash'],
    }),
  },
  {
    id: 'pistol_util',
    label: '手枪道具',
    enLabel: 'Pistol',
    build: (side) => ({
      primary: undefined,
      secondary: side === 'CT' ? 'usp_silencer' : 'glock',
      armor: 'none',
      hasKit: side === 'CT',
      utilities: side === 'CT' ? ['smoke'] : ['smoke', 'flash'],
    }),
  },
];

export const PRIMARY_WEAPON_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: '无主武器' },
  { value: 'ak47', label: 'AK-47' },
  { value: 'm4a1_silencer', label: 'M4A1-S' },
  { value: 'm4a1', label: 'M4A4' },
  { value: 'awp', label: 'AWP' },
  { value: 'ssg08', label: 'SSG 08' },
  { value: 'galilar', label: 'Galil AR' },
  { value: 'famas', label: 'FAMAS' },
  { value: 'mac10', label: 'MAC-10' },
  { value: 'mp9', label: 'MP9' },
  { value: 'ump45', label: 'UMP-45' },
  { value: 'p90', label: 'P90' },
  { value: 'aug', label: 'AUG' },
  { value: 'sg556', label: 'SG 553' },
  { value: 'xm1014', label: 'XM1014' },
  { value: 'mag7', label: 'MAG-7' },
];

export const SECONDARY_WEAPON_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: '无副武器' },
  { value: 'glock', label: 'Glock-18' },
  { value: 'usp_silencer', label: 'USP-S' },
  { value: 'p250', label: 'P250' },
  { value: 'deagle', label: 'Desert Eagle' },
  { value: 'tec9', label: 'Tec-9' },
  { value: 'fiveseven', label: 'Five-SeveN' },
  { value: 'cz75a', label: 'CZ75-Auto' },
  { value: 'elite', label: 'Dual Berettas' },
];

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function updateTimeInLabel(label: string, tThrow: number): string {
  return /@\s*\d+(\.\d+)?s$/.test(label)
    ? label.replace(/@\s*\d+(\.\d+)?s$/, `@ ${tThrow.toFixed(1)}s`)
    : label;
}

function isFireType(g: GrenadeType): boolean {
  return g === 'molotov' || g === 'incendiary';
}

/**
 * Enforces CS2 grenade inventory limits:
 * - max 4 total
 * - max 2 flashbangs
 * - max 1 smoke, max 1 fire (molotov/incendiary), max 1 he, max 1 decoy
 */
export function normalizeCarriedUtilities(list: GrenadeType[]): GrenadeType[] {
  const out: GrenadeType[] = [];
  let flash = 0;
  let smoke = 0;
  let fire = 0;
  let he = 0;
  let decoy = 0;
  for (const g of list) {
    if (out.length >= 4) break;
    if (g === 'flash') {
      if (flash >= 2) continue;
      flash++;
      out.push(g);
    } else if (g === 'smoke') {
      if (smoke >= 1) continue;
      smoke++;
      out.push(g);
    } else if (isFireType(g)) {
      if (fire >= 1) continue;
      fire++;
      out.push(g);
    } else if (g === 'he') {
      if (he >= 1) continue;
      he++;
      out.push(g);
    } else if (g === 'decoy') {
      if (decoy >= 1) continue;
      decoy++;
      out.push(g);
    }
  }
  return out;
}

export function canAddUtilityToList(list: GrenadeType[], type: GrenadeType): boolean {
  if (list.length >= 4) return false;
  if (type === 'flash') return list.filter((g) => g === 'flash').length < 2;
  if (isFireType(type)) return !list.some((g) => isFireType(g));
  return !list.includes(type);
}

export function ensureUtilityInLoadout(
  loadout: StratLoadout | undefined,
  type: GrenadeType,
  side: TeamSide
): StratLoadout {
  const normalizedType: GrenadeType =
    isFireType(type) ? (side === 'CT' ? 'incendiary' : 'molotov') : type;
  const base: StratLoadout = {
    ...loadout,
    utilities: normalizeCarriedUtilities(loadout?.utilities ? [...loadout.utilities] : []),
  };
  if (canAddUtilityToList(base.utilities!, normalizedType)) {
    base.utilities = [...base.utilities!, normalizedType];
  }
  return base;
}

export function setActorLoadoutInStrat(
  strat: StratDocument,
  actorId: string,
  patch: Partial<StratLoadout>
): StratDocument {
  const target = strat.actors.find((a) => a.id === actorId);
  if (!target) return strat;

  const clearOtherC4 = patch.hasC4 === true && target.side === 'T';
  return {
    ...strat,
    actors: strat.actors.map((a) => {
      if (a.id === actorId) {
        const merged: StratLoadout = {
          ...a.loadout,
          ...patch,
        };
        if (patch.utilities !== undefined) {
          merged.utilities = normalizeCarriedUtilities(patch.utilities);
        }
        if (a.side === 'CT' && merged.hasC4) merged.hasC4 = false;
        if (a.side === 'T' && merged.hasKit) merged.hasKit = false;
        return { ...a, loadout: merged };
      }
      if (clearOtherC4 && a.side === 'T' && a.loadout?.hasC4) {
        return { ...a, loadout: { ...a.loadout, hasC4: false } };
      }
      return a;
    }),
  };
}

export function evaluateActorLoadoutAtTime(
  actor: StratActor,
  allUtilities: StratUtility[],
  t: number
): {
  activeWeapon?: string;
  primaryWeapon?: string;
  hasC4: boolean;
  hasKit: boolean;
  armor: number;
  remainingUtilities: GrenadeType[];
} {
  const myThrows = allUtilities
    .filter((u) => u.actorId === actor.id)
    .sort((a, b) => a.tThrow - b.tThrow);

  let remaining: GrenadeType[];
  if (actor.loadout?.utilities !== undefined) {
    remaining = normalizeCarriedUtilities([...actor.loadout.utilities]);
  } else {
    remaining = normalizeCarriedUtilities(myThrows.map((u) => u.type));
  }

  for (const u of myThrows) {
    if (t >= u.tThrow) {
      let idx = remaining.indexOf(u.type);
      if (idx < 0 && isFireType(u.type)) {
        idx = remaining.findIndex((g) => isFireType(g));
      }
      if (idx >= 0) remaining.splice(idx, 1);
    }
  }

  const activeThrow = myThrows.find((u) => t >= u.tThrow - 0.65 && t <= u.tThrow + 0.12);
  const activeWeapon = activeThrow
    ? activeThrow.type
    : actor.loadout?.primary || actor.loadout?.secondary || undefined;

  const armor =
    actor.loadout?.armor === 'helmet' || actor.loadout?.armor === 'kevlar' ? 100 : 0;

  return {
    activeWeapon,
    primaryWeapon: actor.loadout?.primary,
    hasC4: Boolean(actor.loadout?.hasC4),
    hasKit: Boolean(actor.loadout?.hasKit),
    armor,
    remainingUtilities: remaining,
  };
}

export function computeAimYawDeg(
  from: [number, number, number],
  to: [number, number, number]
): number {
  return Math.round((Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI);
}

function extendDurationAndLastPhase(strat: StratDocument, minEnd: number): Pick<StratDocument, 'duration' | 'phases'> {
  const nextDur = Math.max(strat.duration, Math.ceil(minEnd));
  if (nextDur <= strat.duration) return { duration: strat.duration, phases: strat.phases };
  const phases = strat.phases.map((ph, idx) =>
    idx === strat.phases.length - 1 && ph.end >= strat.duration - 0.5
      ? { ...ph, end: nextDur }
      : ph
  );
  return { duration: nextDur, phases };
}

export function setWaypointHold(
  strat: StratDocument,
  actorId: string,
  waypointIdx: number,
  holdSec: number,
  opts: { ripple?: boolean; action?: WaypointAction; yaw?: number } = {}
): StratDocument {
  const actor = strat.actors.find((a) => a.id === actorId);
  if (!actor || waypointIdx < 0 || waypointIdx >= actor.keyframes.length) return strat;

  const ripple = opts.ripple !== false;
  const nextHold = Math.max(0, Math.min(120, round1(holdSec)));
  const oldKfs = actor.keyframes;
  const target = oldKfs[waypointIdx];
  const oldHold = Math.max(0, target.holdSec || 0);
  const oldDepart = target.t + oldHold;
  const newDepart = target.t + nextHold;
  const delta = round1(newDepart - oldDepart);

  const nextKfs: StratKeyframe[] = oldKfs.map((kf, i) => {
    if (i === waypointIdx) {
      const updated: StratKeyframe = {
        ...kf,
        holdSec: nextHold > 0 ? nextHold : undefined,
      };
      if (opts.action !== undefined) {
        updated.action = nextHold > 0 ? opts.action : undefined;
      } else if (nextHold > 0 && !updated.action) {
        updated.action = 'hold';
      } else if (nextHold <= 0) {
        updated.action = undefined;
      }
      if (opts.yaw !== undefined) updated.yaw = opts.yaw;
      return updated;
    }
    if (i > waypointIdx && ripple && delta !== 0) {
      return { ...kf, t: round1(Math.max(0, kf.t + delta)) };
    }
    return { ...kf };
  });

  // Guarantee monotonic departure -> next arrival
  for (let i = Math.max(1, waypointIdx + 1); i < nextKfs.length; i++) {
    const prevDepart = nextKfs[i - 1].t + (nextKfs[i - 1].holdSec || 0);
    if (nextKfs[i].t < prevDepart + 0.2) {
      nextKfs[i] = { ...nextKfs[i], t: round1(prevDepart + 0.2) };
    }
  }

  const shiftedUtilIds = new Set<string>();
  if (ripple && delta !== 0) {
    for (let i = waypointIdx + 1; i < oldKfs.length; i++) {
      if (oldKfs[i].linkedUtilityId) shiftedUtilIds.add(oldKfs[i].linkedUtilityId!);
    }
  }

  const utilities = strat.utilities.map((u) => {
    if (
      ripple &&
      delta !== 0 &&
      u.actorId === actorId &&
      (shiftedUtilIds.has(u.id) || u.tThrow >= oldDepart - 0.05)
    ) {
      const nt = round1(Math.max(0, u.tThrow + delta));
      return { ...u, tThrow: nt, label: updateTimeInLabel(u.label, nt) };
    }
    return u;
  });

  let maxEnd = nextKfs[nextKfs.length - 1].t + (nextKfs[nextKfs.length - 1].holdSec || 0);
  for (const u of utilities) {
    maxEnd = Math.max(maxEnd, u.tThrow + u.flightSec + 0.5);
  }
  const { duration, phases } = extendDurationAndLastPhase(strat, maxEnd);

  return {
    ...strat,
    duration,
    phases,
    actors: strat.actors.map((a) => (a.id === actorId ? { ...a, keyframes: nextKfs } : a)),
    utilities,
  };
}

export function retimeWaypoint(
  strat: StratDocument,
  actorId: string,
  waypointIdx: number,
  newT: number,
  opts: { ripple?: boolean } = {}
): StratDocument {
  const actor = strat.actors.find((a) => a.id === actorId);
  if (!actor || waypointIdx < 0 || waypointIdx >= actor.keyframes.length) return strat;

  const ripple = opts.ripple !== false;
  const oldKfs = actor.keyframes;
  const target = oldKfs[waypointIdx];
  const oldT = target.t;
  const minT =
    waypointIdx === 0
      ? 0
      : round1(oldKfs[waypointIdx - 1].t + (oldKfs[waypointIdx - 1].holdSec || 0) + 0.2);
  const maxT =
    !ripple && waypointIdx < oldKfs.length - 1
      ? round1(oldKfs[waypointIdx + 1].t - (target.holdSec || 0) - 0.2)
      : Math.max(strat.duration + 60, newT);
  const clampedT = round1(Math.min(Math.max(minT, newT), Math.max(minT, maxT)));
  const delta = round1(clampedT - oldT);
  if (Math.abs(delta) < 1e-4) return strat;

  const nextKfs = oldKfs.map((kf, i) => {
    if (i === waypointIdx) return { ...kf, t: clampedT };
    if (i > waypointIdx && ripple) return { ...kf, t: round1(Math.max(0, kf.t + delta)) };
    return kf;
  });

  // Ensure monotonic chain
  for (let i = Math.max(1, waypointIdx + 1); i < nextKfs.length; i++) {
    const prevDepart = nextKfs[i - 1].t + (nextKfs[i - 1].holdSec || 0);
    if (nextKfs[i].t < prevDepart + 0.2) {
      nextKfs[i] = { ...nextKfs[i], t: round1(prevDepart + 0.2) };
    }
  }

  const linkedIds = new Set<string>();
  if (target.linkedUtilityId) linkedIds.add(target.linkedUtilityId);
  if (ripple) {
    for (let i = waypointIdx + 1; i < oldKfs.length; i++) {
      if (oldKfs[i].linkedUtilityId) linkedIds.add(oldKfs[i].linkedUtilityId!);
    }
  }

  const utilities = strat.utilities.map((u) => {
    if (u.actorId !== actorId) return u;
    if (linkedIds.has(u.id) || (ripple && u.tThrow >= oldT - 0.05)) {
      const nt = round1(Math.max(0, u.tThrow + delta));
      return { ...u, tThrow: nt, label: updateTimeInLabel(u.label, nt) };
    }
    return u;
  });

  let maxEnd = nextKfs[nextKfs.length - 1].t + (nextKfs[nextKfs.length - 1].holdSec || 0);
  for (const u of utilities) {
    maxEnd = Math.max(maxEnd, u.tThrow + u.flightSec + 0.5);
  }
  const { duration, phases } = extendDurationAndLastPhase(strat, maxEnd);

  return {
    ...strat,
    duration,
    phases,
    actors: strat.actors.map((a) => (a.id === actorId ? { ...a, keyframes: nextKfs } : a)),
    utilities,
  };
}

export function assignAndRouteThrower(
  strat: StratDocument,
  utilId: string,
  actorId: string,
  opts: {
    map: CsMapMeta;
    autoNav: boolean;
    smoothPaths: boolean;
    autoRoute: boolean;
    holdSec?: number;
  }
): StratDocument {
  const util = strat.utilities.find((u) => u.id === utilId);
  if (!util) return strat;

  // Clear stale linkedUtilityId from any other actors when changing or unbinding thrower
  let actors = strat.actors.map((a) => {
    if (a.id === actorId) return a;
    if (!a.keyframes.some((k) => k.linkedUtilityId === utilId)) return a;
    return {
      ...a,
      keyframes: a.keyframes.map((k) =>
        k.linkedUtilityId === utilId ? { ...k, linkedUtilityId: undefined } : k
      ),
    };
  });

  if (!actorId) {
    return {
      ...strat,
      actors,
      utilities: strat.utilities.map((u) => (u.id === utilId ? { ...u, actorId: '' } : u)),
    };
  }

  const actorIdx = actors.findIndex((a) => a.id === actorId);
  if (actorIdx < 0) return strat;

  const targetActor = actors[actorIdx];
  const updatedLoadout = ensureUtilityInLoadout(targetActor.loadout, util.type, targetActor.side);

  if (!opts.autoRoute) {
    actors = actors.map((a, idx) => (idx === actorIdx ? { ...a, loadout: updatedLoadout } : a));
    return {
      ...strat,
      actors,
      utilities: strat.utilities.map((u) => (u.id === utilId ? { ...u, actorId } : u)),
    };
  }

  const aimYaw = computeAimYawDeg(util.from, util.to);
  const hold = round1(opts.holdSec ?? 1.2);
  const leadSec = round1(Math.min(0.6, hold * 0.5));
  const oldKfs = targetActor.keyframes;
  let nextKfs: StratKeyframe[];
  let newThrowT = util.tThrow;

  const pathLen = (a: StratKeyframe, b: [number, number, number]) => {
    const pts = opts.autoNav
      ? findCorridorPathWorld(opts.map, [a.x, a.y, a.z], b, { smoothCorners: opts.smoothPaths })
      : ([[a.x, a.y, a.z], b] as [number, number, number][]);
    return computePolylineMetrics(pts).totalLen;
  };

  // Look for an already linked waypoint or one practically at u.from (<24u)
  const existingIdx = oldKfs.findIndex(
    (k) => k.linkedUtilityId === utilId || (Math.hypot(k.x - util.from[0], k.y - util.from[1]) < 24 && !k.linkedUtilityId)
  );

  if (existingIdx >= 0) {
    const oldKf = oldKfs[existingIdx];
    const oldDepart = oldKf.t + (oldKf.holdSec || 0);
    let arrivalT = oldKf.t;
    if (existingIdx > 0) {
      const prev = oldKfs[existingIdx - 1];
      const moveSpeed = oldKf.walk ? 130 : updatedLoadout.primary === 'awp' ? 220 : 235;
      const moveSec = estimateRealisticMoveSec(pathLen(prev, util.from), moveSpeed);
      arrivalT = round1(prev.t + (prev.holdSec || 0) + moveSec);
    }
    const newHold = Math.max(oldKf.holdSec || 0, hold);
    const delta = round1(arrivalT + newHold - oldDepart);
    nextKfs = oldKfs.map((kf, i) => {
      if (i === existingIdx) {
        return {
          ...kf,
          t: arrivalT,
          x: util.from[0],
          y: util.from[1],
          z: util.from[2],
          yaw: aimYaw,
          holdSec: newHold,
          action: 'throw',
          linkedUtilityId: utilId,
        };
      }
      if (i > existingIdx && delta !== 0) {
        return { ...kf, t: round1(Math.max(0, kf.t + delta)) };
      }
      return { ...kf };
    });
    newThrowT = round1(arrivalT + leadSec);
  } else {
    // Insert throw waypoint after the latest keyframe at/before u.tThrow (or at start if empty)
    let afterIdx = 0;
    for (let i = 0; i < oldKfs.length; i++) {
      if (oldKfs[i].t <= util.tThrow + 0.05) afterIdx = i;
    }
    const prev = oldKfs[afterIdx];
    const moveSpeed = updatedLoadout.primary === 'awp' ? 220 : 235;
    const moveSec = prev
      ? estimateRealisticMoveSec(pathLen(prev, util.from), moveSpeed)
      : 0;
    const arrivalT = prev ? round1(prev.t + (prev.holdSec || 0) + moveSec) : 0;
    const newWp: StratKeyframe = {
      t: arrivalT,
      x: util.from[0],
      y: util.from[1],
      z: util.from[2],
      yaw: aimYaw,
      holdSec: hold,
      action: 'throw',
      linkedUtilityId: utilId,
    };

    const insertAt = prev ? afterIdx + 1 : 0;
    const shiftDown = prev
      ? round1(Math.max(0, arrivalT + hold - (prev.t + (prev.holdSec || 0))))
      : 0;
    nextKfs = [...oldKfs.slice(0, insertAt), newWp];
    for (let i = insertAt; i < oldKfs.length; i++) {
      nextKfs.push({ ...oldKfs[i], t: round1(oldKfs[i].t + shiftDown) });
    }
    newThrowT = round1(arrivalT + leadSec);
  }

  // Enforce monotonic chain
  for (let i = 1; i < nextKfs.length; i++) {
    const prevDepart = nextKfs[i - 1].t + (nextKfs[i - 1].holdSec || 0);
    if (nextKfs[i].t < prevDepart + 0.2) {
      nextKfs[i] = { ...nextKfs[i], t: round1(prevDepart + 0.2) };
    }
  }

  actors = actors.map((a, idx) =>
    idx === actorIdx ? { ...a, loadout: updatedLoadout, keyframes: nextKfs } : a
  );

  const utilities = strat.utilities.map((u) =>
    u.id === utilId
      ? {
          ...u,
          actorId,
          tThrow: newThrowT,
          label: updateTimeInLabel(u.label, newThrowT),
        }
      : u
  );

  let maxEnd = nextKfs[nextKfs.length - 1].t + (nextKfs[nextKfs.length - 1].holdSec || 0);
  for (const u of utilities) {
    maxEnd = Math.max(maxEnd, u.tThrow + u.flightSec + 0.5);
  }
  const { duration, phases } = extendDurationAndLastPhase(strat, maxEnd);

  return { ...strat, duration, phases, actors, utilities };
}

export function syncLinkedWaypointToUtilityHandle(
  strat: StratDocument,
  utilId: string,
  newFrom: [number, number, number],
  newTo: [number, number, number]
): StratDocument {
  const util = strat.utilities.find((u) => u.id === utilId);
  if (!util || !util.actorId) return strat;
  const aimYaw = computeAimYawDeg(newFrom, newTo);
  let changed = false;
  const actors = strat.actors.map((a) => {
    if (a.id !== util.actorId) return a;
    if (!a.keyframes.some((k) => k.linkedUtilityId === utilId)) return a;
    changed = true;
    return {
      ...a,
      keyframes: a.keyframes.map((k) =>
        k.linkedUtilityId === utilId
          ? { ...k, x: newFrom[0], y: newFrom[1], z: newFrom[2], yaw: aimYaw }
          : k
      ),
    };
  });
  return changed ? { ...strat, actors } : strat;
}

export function calibrateStratRealisticTimings(
  strat: StratDocument,
  opts: { map: CsMapMeta; autoNav: boolean; smoothPaths: boolean }
): StratDocument {
  const oldKfsByActor = new Map<string, StratKeyframe[]>();
  const newKfsByActor = new Map<string, StratKeyframe[]>();
  const anchorsByActor = new Map<string, { oldT: number; newT: number }[]>();

  const nextActors = strat.actors.map((a) => {
    if (a.keyframes.length < 2) {
      oldKfsByActor.set(a.id, a.keyframes);
      newKfsByActor.set(a.id, a.keyframes.map((k) => ({ ...k })));
      anchorsByActor.set(
        a.id,
        a.keyframes.map((k) => ({ oldT: k.t, newT: k.t }))
      );
      return { ...a, keyframes: a.keyframes.map((k) => ({ ...k })) };
    }

    const oldKfs = a.keyframes;
    const kfs: StratKeyframe[] = [{ ...oldKfs[0] }];
    const anchors: { oldT: number; newT: number }[] = [{ oldT: oldKfs[0].t, newT: kfs[0].t }];
    if (oldKfs[0].holdSec) {
      anchors.push({ oldT: oldKfs[0].t + oldKfs[0].holdSec, newT: kfs[0].t + oldKfs[0].holdSec });
    }

    for (let i = 1; i < oldKfs.length; i++) {
      const prevOld = oldKfs[i - 1];
      const prevNew = kfs[i - 1];
      const curOld = oldKfs[i];
      const depart = prevNew.t + (prevNew.holdSec || 0);
      const isLegacyHold = Math.hypot(curOld.x - prevOld.x, curOld.y - prevOld.y) < 12 && !prevOld.holdSec;

      let dt: number;
      if (isLegacyHold) {
        dt = Math.max(0.5, round1(curOld.t - prevOld.t));
      } else {
        const path = opts.autoNav
          ? findCorridorPathWorld(
              opts.map,
              [prevNew.x, prevNew.y, prevNew.z],
              [curOld.x, curOld.y, curOld.z],
              { smoothCorners: opts.smoothPaths }
            )
          : ([[prevNew.x, prevNew.y, prevNew.z], [curOld.x, curOld.y, curOld.z]] as [number, number, number][]);
        const { totalLen } = computePolylineMetrics(path);
        const speed = curOld.walk ? 130 : a.loadout?.primary === 'awp' ? 220 : 235;
        dt = estimateRealisticMoveSec(totalLen, speed);
      }
      const nextT = round1(depart + dt);
      kfs.push({ ...curOld, t: nextT });
      anchors.push({ oldT: curOld.t, newT: nextT });
      if (curOld.holdSec) {
        anchors.push({ oldT: curOld.t + curOld.holdSec, newT: nextT + curOld.holdSec });
      }
    }

    oldKfsByActor.set(a.id, oldKfs);
    newKfsByActor.set(a.id, kfs);
    anchorsByActor.set(a.id, anchors);
    return { ...a, keyframes: kfs };
  });

  const remapActorTime = (actorId: string, oldT: number): number => {
    const anchors = anchorsByActor.get(actorId);
    if (!anchors || !anchors.length) return oldT;
    if (oldT <= anchors[0].oldT) return anchors[0].newT;
    const last = anchors[anchors.length - 1];
    if (oldT >= last.oldT) return round1(last.newT + (oldT - last.oldT));
    for (let i = 0; i < anchors.length - 1; i++) {
      const a0 = anchors[i];
      const a1 = anchors[i + 1];
      if (oldT >= a0.oldT && oldT <= a1.oldT) {
        const span = a1.oldT - a0.oldT;
        const frac = span > 1e-4 ? (oldT - a0.oldT) / span : 0;
        return round1(a0.newT + (a1.newT - a0.newT) * frac);
      }
    }
    return oldT;
  };

  // Compute individual adapted throw times & record linked/nearby throw waypoint indices
  const individualT = new Map<string, number>();
  const throwWpIdxByUtil = new Map<string, number>();

  for (const u of strat.utilities) {
    const actor = nextActors.find((a) => a.id === u.actorId);
    if (!actor) {
      individualT.set(u.id, u.tThrow);
      continue;
    }
    const oldKfs = oldKfsByActor.get(actor.id)!;
    const newKfs = newKfsByActor.get(actor.id)!;

    const linkedIdx = newKfs.findIndex((k) => k.linkedUtilityId === u.id);
    if (linkedIdx >= 0) {
      const kf = newKfs[linkedIdx];
      throwWpIdxByUtil.set(u.id, linkedIdx);
      individualT.set(u.id, round1(kf.t + Math.min(0.6, (kf.holdSec || 1.0) * 0.5)));
      continue;
    }

    // Check closest waypoint near u.from (within 180 world units)
    let bestIdx = -1;
    let bestScore = Infinity;
    for (let k = 0; k < newKfs.length; k++) {
      const dist = Math.hypot(newKfs[k].x - u.from[0], newKfs[k].y - u.from[1]);
      if (dist <= 180) {
        const timeDelta = Math.abs(oldKfs[k].t - u.tThrow);
        const score = dist + timeDelta * 18;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = k;
        }
      }
    }
    if (bestIdx >= 0) {
      throwWpIdxByUtil.set(u.id, bestIdx);
      const offsetAfterArrival = Math.max(0, round1(u.tThrow - oldKfs[bestIdx].t));
      individualT.set(u.id, round1(newKfs[bestIdx].t + Math.min(offsetAfterArrival, 2.0)));
    } else {
      individualT.set(u.id, remapActorTime(u.actorId, u.tThrow));
    }
  }

  // Salvo sync grouping: bound utilities on same team originally within <= 0.15s stay synchronized
  const finalT = new Map<string, number>(individualT);
  const boundUtils = strat.utilities
    .filter((u) => nextActors.some((a) => a.id === u.actorId))
    .map((u) => ({
      u,
      side: nextActors.find((a) => a.id === u.actorId)!.side,
    }))
    .sort((a, b) => a.u.tThrow - b.u.tThrow);

  const visited = new Set<string>();
  for (let i = 0; i < boundUtils.length; i++) {
    const seed = boundUtils[i];
    if (visited.has(seed.u.id)) continue;
    const group = [seed];
    visited.add(seed.u.id);
    for (let j = i + 1; j < boundUtils.length; j++) {
      const cand = boundUtils[j];
      if (visited.has(cand.u.id) || cand.side !== seed.side) continue;
      if (Math.abs(cand.u.tThrow - group[group.length - 1].u.tThrow) <= 0.15) {
        group.push(cand);
        visited.add(cand.u.id);
      }
    }
    if (group.length >= 2) {
      const salvoT = Math.max(...group.map((g) => individualT.get(g.u.id) ?? g.u.tThrow));
      for (const g of group) {
        finalT.set(g.u.id, salvoT);
        // Extend early thrower's hold so they genuinely wait at the lineup until salvoT
        const wpIdx = throwWpIdxByUtil.get(g.u.id);
        const actor = nextActors.find((a) => a.id === g.u.actorId);
        if (actor && wpIdx !== undefined) {
          const kf = actor.keyframes[wpIdx];
          const neededHold = round1(salvoT + 0.4 - kf.t);
          if (neededHold > (kf.holdSec || 0)) {
            const added = round1(neededHold - (kf.holdSec || 0));
            kf.holdSec = neededHold;
            if (!kf.action) kf.action = 'throw';
            for (let m = wpIdx + 1; m < actor.keyframes.length; m++) {
              actor.keyframes[m] = {
                ...actor.keyframes[m],
                t: round1(actor.keyframes[m].t + added),
              };
            }
            for (const later of boundUtils) {
              if (later.u.actorId === g.u.actorId && later.u.id !== g.u.id && later.u.tThrow > g.u.tThrow + 0.15) {
                finalT.set(later.u.id, round1((finalT.get(later.u.id) ?? later.u.tThrow) + added));
              }
            }
          }
        }
      }
    }
  }

  const nextUtils = strat.utilities.map((u) => {
    const nt = round1(finalT.get(u.id) ?? u.tThrow);
    return {
      ...u,
      tThrow: nt,
      label: updateTimeInLabel(u.label, nt),
    };
  });

  let maxEnd = 0;
  for (const a of nextActors) {
    const last = a.keyframes[a.keyframes.length - 1];
    if (last) maxEnd = Math.max(maxEnd, last.t + (last.holdSec || 0) + 1.5);
  }
  for (const u of nextUtils) {
    maxEnd = Math.max(maxEnd, u.tThrow + u.flightSec + 1.0);
  }

  const { duration, phases } = extendDurationAndLastPhase(strat, maxEnd);
  return {
    ...strat,
    duration,
    phases,
    actors: nextActors,
    utilities: nextUtils,
  };
}

export function computeSegmentSpeedUnitsPerSec(
  a: StratKeyframe,
  b: StratKeyframe,
  opts: { map?: CsMapMeta; autoNav?: boolean; smoothPaths?: boolean }
): { dist: number; moveSec: number; unitsPerSec: number; overspeed: boolean } {
  const from: [number, number, number] = [a.x, a.y, a.z];
  const to: [number, number, number] = [b.x, b.y, b.z];
  const straight = Math.hypot(b.x - a.x, b.y - a.y);
  let dist = straight;
  if (straight >= 12 && opts.autoNav !== false && opts.map) {
    const poly = findCorridorPathWorld(opts.map, from, to, {
      smoothCorners: opts.smoothPaths !== false,
    });
    dist = computePolylineMetrics(poly).totalLen;
  }
  const depart = a.t + Math.max(0, a.holdSec || 0);
  const moveSec = Math.max(0.05, b.t - depart);
  const unitsPerSec = dist / moveSec;
  return {
    dist,
    moveSec,
    unitsPerSec,
    overspeed: dist > 24 && unitsPerSec > 265,
  };
}
