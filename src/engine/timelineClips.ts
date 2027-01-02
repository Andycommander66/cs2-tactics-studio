import type { CsMapMeta } from '../types/map';
import type { TeamSide } from '../types/replay';
import type {
  StratActor,
  StratDocument,
  StratKeyframe,
  StratUtility,
  WaypointAction,
} from '../types/strat';
import {
  computePolylineMetrics,
  estimateRealisticMoveSec,
  findCorridorPathWorld,
} from './mapPathfinder';
import { evaluateActorAtTime } from './StratAnimator';
import {
  LOADOUT_PRESETS,
  assignAndRouteThrower,
  ensureUtilityInLoadout,
  retimeWaypoint,
  setActorLoadoutInStrat,
  setWaypointHold,
} from './stratChoreography';

export type TimelineSelKey = string; // `kf:${actorId}:${kIdx}` | `u:${utilId}` | `seg:${actorId}:${sIdx}`

export interface CopiedWaypointItem {
  sourceActorId: string;
  relTime: number;
  keyframe: StratKeyframe;
}

export interface CopiedUtilityItem {
  sourceActorId: string;
  relTime: number;
  utility: StratUtility;
}

export interface TimelineClipboard {
  kind: 'mixed' | 'utility' | 'waypoint' | 'route';
  sourceActorIds: string[];
  anchorTime: number;
  waypoints: CopiedWaypointItem[];
  utilities: CopiedUtilityItem[];
}

export interface MoveOpts {
  map: CsMapMeta;
  autoNav: boolean;
  smoothPaths: boolean;
}

export type TeamBuyPresetKind =
  | 'standard_1awp4rifle'
  | 'five_rifles_exec'
  | 'smg_force'
  | 'deagle_eco'
  | 'pistol_round';

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function updateTimeInLabel(label: string, tThrow: number): string {
  return /@\s*\d+(\.\d+)?s$/.test(label)
    ? label.replace(/@\s*\d+(\.\d+)?s$/, `@ ${tThrow.toFixed(1)}s`)
    : label;
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function extendDurationAndLastPhase(
  strat: StratDocument,
  minEnd: number
): Pick<StratDocument, 'duration' | 'phases'> {
  const nextDur = Math.max(strat.duration, Math.ceil(minEnd));
  if (nextDur <= strat.duration) return { duration: strat.duration, phases: strat.phases };
  const phases = strat.phases.map((ph, idx) =>
    idx === strat.phases.length - 1 && ph.end >= strat.duration - 0.5
      ? { ...ph, end: nextDur }
      : ph
  );
  return { duration: nextDur, phases };
}

function enforceMonotonic(kfs: StratKeyframe[]): StratKeyframe[] {
  const out = [...kfs].sort((a, b) => a.t - b.t);
  for (let i = 1; i < out.length; i++) {
    const prevDepart = out[i - 1].t + Math.max(0, out[i - 1].holdSec || 0);
    if (out[i].t < prevDepart + 0.2) {
      out[i] = { ...out[i], t: round1(prevDepart + 0.2) };
    }
  }
  return out;
}

export function parseTimelineSelKey(
  key: TimelineSelKey
):
  | { kind: 'kf'; actorId: string; kIdx: number }
  | { kind: 'u'; utilId: string }
  | { kind: 'seg'; actorId: string; sIdx: number }
  | null {
  if (key.startsWith('u:')) {
    return { kind: 'u', utilId: key.slice(2) };
  }
  if (key.startsWith('kf:')) {
    const parts = key.split(':');
    if (parts.length < 3) return null;
    const kIdx = Number(parts[parts.length - 1]);
    const actorId = parts.slice(1, -1).join(':');
    if (!Number.isInteger(kIdx) || kIdx < 0 || !actorId) return null;
    return { kind: 'kf', actorId, kIdx };
  }
  if (key.startsWith('seg:')) {
    const parts = key.split(':');
    if (parts.length < 3) return null;
    const sIdx = Number(parts[parts.length - 1]);
    const actorId = parts.slice(1, -1).join(':');
    if (!Number.isInteger(sIdx) || sIdx < 0 || !actorId) return null;
    return { kind: 'seg', actorId, sIdx };
  }
  return null;
}

export function buildTimelineClipboard(
  strat: StratDocument,
  selKeys: TimelineSelKey[]
): TimelineClipboard | null {
  const kfSet = new Set<string>();
  const utilSet = new Set<string>();

  for (const raw of selKeys) {
    const p = parseTimelineSelKey(raw);
    if (!p) continue;
    if (p.kind === 'u') {
      utilSet.add(p.utilId);
    } else if (p.kind === 'kf') {
      kfSet.add(`${p.actorId}::${p.kIdx}`);
    } else if (p.kind === 'seg') {
      const actor = strat.actors.find((a) => a.id === p.actorId);
      if (actor && p.sIdx + 1 < actor.keyframes.length) {
        kfSet.add(`${p.actorId}::${p.sIdx}`);
        kfSet.add(`${p.actorId}::${p.sIdx + 1}`);
      }
    }
  }

  const rawWps: { sourceActorId: string; t: number; keyframe: StratKeyframe }[] = [];
  const sourceActorSet = new Set<string>();

  for (const token of kfSet) {
    const [actorId, idxStr] = token.split('::');
    const actor = strat.actors.find((a) => a.id === actorId);
    const kf = actor?.keyframes[Number(idxStr)];
    if (!actor || !kf) continue;
    sourceActorSet.add(actorId);
    rawWps.push({
      sourceActorId: actorId,
      t: kf.t,
      keyframe: { ...kf, linkedUtilityId: undefined },
    });
  }

  const rawUtils: { sourceActorId: string; t: number; utility: StratUtility }[] = [];
  for (const uId of utilSet) {
    const u = strat.utilities.find((x) => x.id === uId);
    if (!u) continue;
    if (u.actorId) sourceActorSet.add(u.actorId);
    rawUtils.push({
      sourceActorId: u.actorId,
      t: u.tThrow,
      utility: {
        ...u,
        from: [...u.from] as [number, number, number],
        to: [...u.to] as [number, number, number],
      },
    });
  }

  if (!rawWps.length && !rawUtils.length) return null;

  const times = [...rawWps.map((w) => w.t), ...rawUtils.map((u) => u.t)];
  const anchorTime = round1(Math.min(...times));

  const waypoints: CopiedWaypointItem[] = rawWps
    .map((w) => ({
      sourceActorId: w.sourceActorId,
      relTime: round1(w.t - anchorTime),
      keyframe: w.keyframe,
    }))
    .sort((a, b) => a.relTime - b.relTime);

  const utilities: CopiedUtilityItem[] = rawUtils
    .map((u) => ({
      sourceActorId: u.sourceActorId,
      relTime: round1(u.t - anchorTime),
      utility: u.utility,
    }))
    .sort((a, b) => a.relTime - b.relTime);

  const kind: TimelineClipboard['kind'] =
    utilities.length && waypoints.length
      ? 'mixed'
      : utilities.length
        ? 'utility'
        : waypoints.length > 1
          ? 'route'
          : 'waypoint';

  return {
    kind,
    sourceActorIds: Array.from(sourceActorSet),
    anchorTime,
    waypoints,
    utilities,
  };
}

export function splitActorMovementAtTime(
  strat: StratDocument,
  actorId: string,
  splitTime: number,
  opts: MoveOpts & {
    insertHoldSec?: number;
    action?: WaypointAction;
    ripple?: boolean;
  }
): { strat: StratDocument; kIdx: number } {
  const actor = strat.actors.find((a) => a.id === actorId);
  if (!actor || !actor.keyframes.length) return { strat, kIdx: -1 };

  const t = round1(Math.max(0, splitTime));
  const nearIdx = actor.keyframes.findIndex((k) => Math.abs(k.t - t) <= 0.15);
  if (nearIdx >= 0) {
    if (opts.insertHoldSec && opts.insertHoldSec > 0) {
      const nextHold = round1((actor.keyframes[nearIdx].holdSec || 0) + opts.insertHoldSec);
      const updated = setWaypointHold(strat, actorId, nearIdx, nextHold, {
        ripple: opts.ripple !== false,
        action: opts.action ?? actor.keyframes[nearIdx].action ?? 'hold',
      });
      return { strat: updated, kIdx: nearIdx };
    }
    return { strat, kIdx: nearIdx };
  }

  const ev = evaluateActorAtTime(actor, t, opts);
  if (!ev) return { strat, kIdx: -1 };

  // Inherit silent walk flag if splitting inside a walk segment
  const nextKf = actor.keyframes.find((k) => k.t > t);
  const newKf: StratKeyframe = {
    t,
    x: Math.round(ev.x),
    y: Math.round(ev.y),
    z: Math.round(ev.z),
    yaw: Math.round(ev.yaw),
    ...(nextKf?.walk ? { walk: true } : {}),
  };

  // If splitting inside an existing hold block, truncate earlier hold cleanly
  const nextKfs = actor.keyframes.map((k) => {
    const hold = Math.max(0, k.holdSec || 0);
    if (hold > 0 && t > k.t && t < k.t + hold) {
      const trimmed = round1(t - k.t);
      return { ...k, holdSec: trimmed >= 0.2 ? trimmed : undefined };
    }
    return { ...k };
  });

  nextKfs.push(newKf);
  nextKfs.sort((a, b) => a.t - b.t);
  const insertedIdx = nextKfs.findIndex((k) => k === newKf);

  let updated: StratDocument = {
    ...strat,
    actors: strat.actors.map((a) => (a.id === actorId ? { ...a, keyframes: nextKfs } : a)),
  };

  if (opts.insertHoldSec && opts.insertHoldSec > 0) {
    updated = setWaypointHold(updated, actorId, insertedIdx, opts.insertHoldSec, {
      ripple: opts.ripple !== false,
      action: opts.action ?? 'hold',
    });
  } else {
    const maxEnd = Math.max(
      ...updated.actors.map((a) => {
        const last = a.keyframes[a.keyframes.length - 1];
        return last ? last.t + (last.holdSec || 0) : 0;
      })
    );
    updated = { ...updated, ...extendDurationAndLastPhase(updated, maxEnd) };
  }

  return { strat: updated, kIdx: insertedIdx };
}

function removeSelectedClipsInternal(
  strat: StratDocument,
  selKeys: TimelineSelKey[],
  ripple: boolean
): StratDocument {
  const removeUtils = new Set<string>();
  const removeKfsByActor = new Map<string, Set<number>>();

  for (const raw of selKeys) {
    const p = parseTimelineSelKey(raw);
    if (!p) continue;
    if (p.kind === 'u') {
      removeUtils.add(p.utilId);
    } else if (p.kind === 'kf') {
      const s = removeKfsByActor.get(p.actorId) || new Set<number>();
      s.add(p.kIdx);
      removeKfsByActor.set(p.actorId, s);
    }
  }

  let nextActors = strat.actors.map((actor) => {
    const toRemove = removeKfsByActor.get(actor.id);
    if (!toRemove || !toRemove.size) return actor;

    // Never leave an actor with 0 keyframes
    if (toRemove.size >= actor.keyframes.length) {
      return {
        ...actor,
        keyframes: [{ ...actor.keyframes[0], holdSec: undefined, action: undefined }],
      };
    }

    if (!ripple) {
      return {
        ...actor,
        keyframes: actor.keyframes.filter((_, idx) => !toRemove.has(idx)),
      };
    }

    // Ripple gap-close: compute time saved per deleted keyframe span
    const kept: StratKeyframe[] = [];
    let cumulativeShift = 0;
    const oldKfs = actor.keyframes;
    for (let i = 0; i < oldKfs.length; i++) {
      const cur = oldKfs[i];
      if (toRemove.has(i)) {
        const next = oldKfs[i + 1];
        const gap = next
          ? Math.max(cur.holdSec || 0, next.t - cur.t)
          : Math.max(0, cur.holdSec || 0);
        cumulativeShift = round1(cumulativeShift + gap);
        continue;
      }
      kept.push({
        ...cur,
        t: round1(Math.max(0, cur.t - cumulativeShift)),
      });
    }
    return {
      ...actor,
      keyframes: enforceMonotonic(kept),
    };
  });

  // Shift downstream bound utilities if ripple deleting actor keyframes
  let nextUtilities = strat.utilities.filter((u) => !removeUtils.has(u.id));
  if (ripple && removeKfsByActor.size) {
    nextUtilities = nextUtilities.map((u) => {
      const toRemove = removeKfsByActor.get(u.actorId);
      if (!toRemove || !toRemove.size) return u;
      const oldActor = strat.actors.find((a) => a.id === u.actorId);
      if (!oldActor) return u;
      let shift = 0;
      for (const rIdx of toRemove) {
        const rk = oldActor.keyframes[rIdx];
        if (!rk || rk.t > u.tThrow + 0.05) continue;
        const next = oldActor.keyframes[rIdx + 1];
        shift += next ? Math.max(rk.holdSec || 0, next.t - rk.t) : Math.max(0, rk.holdSec || 0);
      }
      if (shift <= 0) return u;
      const nt = round1(Math.max(0, u.tThrow - shift));
      return { ...u, tThrow: nt, label: updateTimeInLabel(u.label, nt) };
    });
  }

  // Clear stale linkedUtilityId references
  const remainingUtilIds = new Set(nextUtilities.map((u) => u.id));
  nextActors = nextActors.map((a) => {
    if (!a.keyframes.some((k) => k.linkedUtilityId && !remainingUtilIds.has(k.linkedUtilityId))) {
      return a;
    }
    return {
      ...a,
      keyframes: a.keyframes.map((k) =>
        k.linkedUtilityId && !remainingUtilIds.has(k.linkedUtilityId)
          ? { ...k, linkedUtilityId: undefined }
          : k
      ),
    };
  });

  return {
    ...strat,
    actors: nextActors,
    utilities: nextUtilities,
  };
}

export function cutTimelineClips(
  strat: StratDocument,
  selKeys: TimelineSelKey[],
  opts: { ripple?: boolean } = {}
): { strat: StratDocument; clipboard: TimelineClipboard | null } {
  const clipboard = buildTimelineClipboard(strat, selKeys);
  if (!clipboard) return { strat, clipboard: null };
  return {
    strat: removeSelectedClipsInternal(strat, selKeys, opts.ripple !== false),
    clipboard,
  };
}

export function rippleDeleteTimelineClips(
  strat: StratDocument,
  selKeys: TimelineSelKey[]
): StratDocument {
  return removeSelectedClipsInternal(strat, selKeys, true);
}

export function pasteTimelineClips(
  strat: StratDocument,
  clipboard: TimelineClipboard | null,
  pasteTime: number,
  targetActorId: string | null,
  opts: MoveOpts & {
    pasteMode?: 'auto' | 'stance' | 'route';
    autoRouteUtilities?: boolean;
  }
): { strat: StratDocument; newSelKeys: TimelineSelKey[] } {
  if (!clipboard) return { strat, newSelKeys: [] };

  let cur = strat;
  const newSelKeys: TimelineSelKey[] = [];
  const baseT = round1(Math.max(0, pasteTime));
  const singleSource = clipboard.sourceActorIds.length <= 1;
  const effectiveTargetActor =
    targetActorId && targetActorId !== '__unbound__' ? targetActorId : null;

  // 1. Paste waypoints / stances / routes
  const pasteAsStance =
    opts.pasteMode === 'stance' ||
    (opts.pasteMode !== 'route' &&
      clipboard.waypoints.length === 1 &&
      Boolean(clipboard.waypoints[0].keyframe.holdSec) &&
      singleSource &&
      Boolean(effectiveTargetActor) &&
      effectiveTargetActor !== clipboard.sourceActorIds[0]);

  if (clipboard.waypoints.length > 0) {
    if (pasteAsStance && effectiveTargetActor) {
      const item = clipboard.waypoints[0];
      const nt = round1(baseT + item.relTime);
      const res = splitActorMovementAtTime(cur, effectiveTargetActor, nt, {
        ...opts,
        insertHoldSec: item.keyframe.holdSec || 2.0,
        action: item.keyframe.action || 'hold',
        ripple: true,
      });
      cur = res.strat;
      if (item.keyframe.walk && res.kIdx >= 0) {
        cur = {
          ...cur,
          actors: cur.actors.map((a) =>
            a.id === effectiveTargetActor
              ? {
                  ...a,
                  keyframes: a.keyframes.map((k, idx) =>
                    idx === res.kIdx ? { ...k, walk: true } : k
                  ),
                }
              : a
          ),
        };
      }
      if (res.kIdx >= 0) newSelKeys.push(`kf:${effectiveTargetActor}:${res.kIdx}`);
    } else {
      // Group waypoints by destination actor
      const byDest = new Map<string, { item: CopiedWaypointItem; crossActor: boolean }[]>();
      for (const item of clipboard.waypoints) {
        const destId =
          singleSource && effectiveTargetActor ? effectiveTargetActor : item.sourceActorId;
        if (!cur.actors.some((a) => a.id === destId)) continue;
        const arr = byDest.get(destId) || [];
        arr.push({ item, crossActor: destId !== item.sourceActorId });
        byDest.set(destId, arr);
      }

      for (const [destId, list] of byDest.entries()) {
        const actor = cur.actors.find((a) => a.id === destId)!;
        const added: StratKeyframe[] = list.map(({ item, crossActor }) => ({
          ...item.keyframe,
          t: round1(baseT + item.relTime),
          x: Math.round(item.keyframe.x + (crossActor ? 28 : 0)),
          y: Math.round(item.keyframe.y - (crossActor ? 28 : 0)),
          linkedUtilityId: undefined,
        }));
        const merged = enforceMonotonic([...actor.keyframes, ...added]);
        cur = {
          ...cur,
          actors: cur.actors.map((a) => (a.id === destId ? { ...a, keyframes: merged } : a)),
        };
        for (const aKf of added) {
          const idx = merged.findIndex(
            (k) => Math.abs(k.t - aKf.t) <= 0.25 && k.x === aKf.x && k.y === aKf.y
          );
          if (idx >= 0) newSelKeys.push(`kf:${destId}:${idx}`);
        }
      }
    }
  }

  // 2. Paste utilities (with cross-actor transfer & optional auto-route)
  for (const item of clipboard.utilities) {
    const newId = makeUid('u');
    const newT = round1(baseT + item.relTime);
    const destActorId =
      targetActorId === '__unbound__'
        ? ''
        : singleSource && effectiveTargetActor && cur.actors.some((a) => a.id === effectiveTargetActor)
          ? effectiveTargetActor
          : cur.actors.some((a) => a.id === item.sourceActorId)
            ? item.sourceActorId
            : effectiveTargetActor || '';

    const clonedUtil: StratUtility = {
      ...item.utility,
      id: newId,
      actorId: destActorId,
      tThrow: newT,
      label: updateTimeInLabel(item.utility.label, newT),
      from: [...item.utility.from] as [number, number, number],
      to: [...item.utility.to] as [number, number, number],
    };

    cur = {
      ...cur,
      utilities: [...cur.utilities, clonedUtil],
      actors: destActorId
        ? cur.actors.map((a) =>
            a.id === destActorId
              ? { ...a, loadout: ensureUtilityInLoadout(a.loadout, clonedUtil.type, a.side) }
              : a
          )
        : cur.actors,
    };

    if (destActorId && opts.autoRouteUtilities) {
      cur = assignAndRouteThrower(cur, newId, destActorId, {
        ...opts,
        autoRoute: true,
      });
    }
    newSelKeys.push(`u:${newId}`);
  }

  let maxEnd = cur.duration;
  for (const a of cur.actors) {
    const last = a.keyframes[a.keyframes.length - 1];
    if (last) maxEnd = Math.max(maxEnd, last.t + (last.holdSec || 0) + 1.0);
  }
  for (const u of cur.utilities) {
    maxEnd = Math.max(maxEnd, u.tThrow + u.flightSec + 0.8);
  }
  cur = { ...cur, ...extendDurationAndLastPhase(cur, maxEnd) };

  return { strat: cur, newSelKeys };
}

export function pasteBuddyTradeRoute(
  strat: StratDocument,
  leaderActorId: string,
  followerActorId: string,
  delaySec = 0.8,
  opts: MoveOpts & { lateralOffset?: number }
): StratDocument {
  if (leaderActorId === followerActorId) return strat;
  const leader = strat.actors.find((a) => a.id === leaderActorId);
  const follower = strat.actors.find((a) => a.id === followerActorId);
  if (!leader || !follower || leader.keyframes.length < 2) return strat;

  const lat = opts.lateralOffset ?? 36;
  const delay = round1(Math.max(0.2, delaySec));
  const leaderKfs = leader.keyframes;
  const startOffset =
    follower.keyframes[0]
      ? [{ ...follower.keyframes[0], t: 0, linkedUtilityId: undefined }]
      : [];

  const trailKfs: StratKeyframe[] = leaderKfs.map((kf, idx) => {
    const prev = idx > 0 ? leaderKfs[idx - 1] : kf;
    const next = idx < leaderKfs.length - 1 ? leaderKfs[idx + 1] : kf;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    // Slight trailing + lateral separation so trade-fragger runs behind & beside leader
    const nx = (-dy / len) * lat - (dx / len) * 18;
    const ny = (dx / len) * lat - (dy / len) * 18;
    return {
      ...kf,
      t: round1(kf.t + delay),
      x: Math.round(kf.x + nx),
      y: Math.round(kf.y + ny),
      linkedUtilityId: undefined,
    };
  });

  const combined =
    startOffset.length && leaderKfs[0].t === 0
      ? enforceMonotonic([...startOffset, ...trailKfs.slice(1)])
      : enforceMonotonic([...startOffset, ...trailKfs]);

  // If leader has a realistic distance from follower spawn, preserve minimum travel check
  if (combined.length >= 2) {
    const firstLeg = opts.autoNav
      ? findCorridorPathWorld(
          opts.map,
          [combined[0].x, combined[0].y, combined[0].z],
          [combined[1].x, combined[1].y, combined[1].z],
          { smoothCorners: opts.smoothPaths }
        )
      : ([[combined[0].x, combined[0].y, combined[0].z], [combined[1].x, combined[1].y, combined[1].z]] as [number, number, number][]);
    const minSec = estimateRealisticMoveSec(
      computePolylineMetrics(firstLeg).totalLen,
      follower.loadout?.primary === 'awp' ? 220 : 235
    );
    const minArrival = round1(combined[0].t + (combined[0].holdSec || 0) + minSec);
    if (combined[1].t < Math.min(minArrival, combined[1].t + 1.5)) {
      combined[1] = { ...combined[1], t: round1(Math.max(combined[1].t, minArrival)) };
    }
  }

  const finalKfs = enforceMonotonic(combined);
  const lastEnd = finalKfs[finalKfs.length - 1].t + (finalKfs[finalKfs.length - 1].holdSec || 0) + 1;
  return {
    ...strat,
    ...extendDurationAndLastPhase(strat, lastEnd),
    actors: strat.actors.map((a) => (a.id === followerActorId ? { ...a, keyframes: finalKfs } : a)),
  };
}

export function moveOrDuplicateUtilityToTrack(
  strat: StratDocument,
  utilId: string,
  newTime: number,
  targetActorId: string,
  opts: MoveOpts & { duplicate?: boolean; autoRoute?: boolean }
): { strat: StratDocument; utilId: string } {
  const src = strat.utilities.find((u) => u.id === utilId);
  if (!src) return { strat, utilId };

  const clampedT = round1(Math.max(0, newTime));
  const cleanTarget = targetActorId === '__unbound__' ? '' : targetActorId;
  const targetExists = !cleanTarget || strat.actors.some((a) => a.id === cleanTarget);
  const finalActorId = targetExists ? cleanTarget : src.actorId;
  const activeId = opts.duplicate ? makeUid('u') : utilId;

  let nextActors = strat.actors;
  if (!opts.duplicate && finalActorId !== src.actorId) {
    // Clear old linkedUtilityId when moving across tracks
    nextActors = nextActors.map((a) =>
      a.id === src.actorId && a.keyframes.some((k) => k.linkedUtilityId === utilId)
        ? {
            ...a,
            keyframes: a.keyframes.map((k) =>
              k.linkedUtilityId === utilId ? { ...k, linkedUtilityId: undefined } : k
            ),
          }
        : a
    );
  }

  if (finalActorId) {
    nextActors = nextActors.map((a) =>
      a.id === finalActorId
        ? { ...a, loadout: ensureUtilityInLoadout(a.loadout, src.type, a.side) }
        : a
    );
  }

  const nextUtil: StratUtility = {
    ...src,
    id: activeId,
    actorId: finalActorId,
    tThrow: clampedT,
    label: updateTimeInLabel(src.label, clampedT),
    from: [...src.from] as [number, number, number],
    to: [...src.to] as [number, number, number],
  };

  let nextStrat: StratDocument = {
    ...strat,
    actors: nextActors,
    utilities: opts.duplicate
      ? [...strat.utilities, nextUtil]
      : strat.utilities.map((u) => (u.id === utilId ? nextUtil : u)),
  };

  if (opts.autoRoute && finalActorId && finalActorId !== src.actorId) {
    nextStrat = assignAndRouteThrower(nextStrat, activeId, finalActorId, {
      ...opts,
      autoRoute: true,
    });
  } else {
    const end = nextUtil.tThrow + nextUtil.flightSec + 0.8;
    nextStrat = { ...nextStrat, ...extendDurationAndLastPhase(nextStrat, end) };
  }

  return { strat: nextStrat, utilId: activeId };
}

export function moveOrDuplicateHoldToTrack(
  strat: StratDocument,
  sourceActorId: string,
  kIdx: number,
  newTime: number,
  targetActorId: string,
  opts: MoveOpts & { duplicate?: boolean; ripple?: boolean }
): { strat: StratDocument; actorId: string; kIdx: number } {
  const srcActor = strat.actors.find((a) => a.id === sourceActorId);
  const srcKf = srcActor?.keyframes[kIdx];
  if (!srcActor || !srcKf || !srcKf.holdSec) {
    return { strat, actorId: sourceActorId, kIdx };
  }

  if (targetActorId === sourceActorId && !opts.duplicate) {
    return {
      strat: retimeWaypoint(strat, sourceActorId, kIdx, newTime, { ripple: opts.ripple !== false }),
      actorId: sourceActorId,
      kIdx,
    };
  }

  const dest = strat.actors.find((a) => a.id === targetActorId);
  if (!dest) return { strat, actorId: sourceActorId, kIdx };

  const holdSec = srcKf.holdSec;
  const action = srcKf.action || 'hold';
  let cur = strat;

  if (!opts.duplicate && targetActorId !== sourceActorId) {
    cur = setWaypointHold(cur, sourceActorId, kIdx, 0, { ripple: false });
  }

  const splitRes = splitActorMovementAtTime(cur, targetActorId, newTime, {
    ...opts,
    insertHoldSec: holdSec,
    action,
    ripple: opts.ripple !== false,
  });

  return { strat: splitRes.strat, actorId: targetActorId, kIdx: splitRes.kIdx };
}

export function applyTeamLoadoutPreset(
  strat: StratDocument,
  side: TeamSide | 'active',
  presetKind: TeamBuyPresetKind
): StratDocument {
  const targetSide: TeamSide = side === 'active' ? strat.side : side;
  const rifleBuild = LOADOUT_PRESETS.find((p) => p.id === 'full_rifle')!.build;
  const awpBuild = LOADOUT_PRESETS.find((p) => p.id === 'awp')!.build;
  const smgBuild = LOADOUT_PRESETS.find((p) => p.id === 'smg_force')!.build;
  const deagleBuild = LOADOUT_PRESETS.find((p) => p.id === 'deagle_eco')!.build;
  const pistolBuild = LOADOUT_PRESETS.find((p) => p.id === 'pistol_util')!.build;

  let cur = strat;
  const teamActors: StratActor[] = cur.actors
    .filter((a) => a.side === targetSide)
    .sort((a, b) => a.slot - b.slot);

  teamActors.forEach((actor, idx) => {
    const isLast = idx === teamActors.length - 1;
    let loadout;
    if (presetKind === 'standard_1awp4rifle') {
      loadout = isLast || actor.slot === 5 ? awpBuild(targetSide) : rifleBuild(targetSide);
    } else if (presetKind === 'five_rifles_exec') {
      loadout = rifleBuild(targetSide);
    } else if (presetKind === 'smg_force') {
      loadout = smgBuild(targetSide);
    } else if (presetKind === 'deagle_eco') {
      loadout = deagleBuild(targetSide);
    } else {
      loadout = pistolBuild(targetSide);
    }
    const hasC4 = targetSide === 'T' && (actor.slot === 3 || (idx === 2 && !teamActors.some((x) => x.slot === 3)));
    cur = setActorLoadoutInStrat(cur, actor.id, {
      ...loadout,
      hasC4,
      hasKit: targetSide === 'CT' ? actor.slot <= 3 || presetKind !== 'deagle_eco' : false,
    });
  });

  return cur;
}

export function recordDirectorActorMove(
  strat: StratDocument,
  actorId: string,
  currentTime: number,
  targetWorld: [number, number, number],
  opts: MoveOpts & { walk?: boolean }
): { strat: StratDocument; arrivalT: number; kIdx: number } {
  const actor = strat.actors.find((a) => a.id === actorId);
  if (!actor || !actor.keyframes.length) {
    return { strat, arrivalT: currentTime, kIdx: -1 };
  }

  const tNow = round1(Math.max(0, currentTime));
  const ev = evaluateActorAtTime(actor, tNow, opts);
  const startPos: [number, number, number] = ev
    ? [Math.round(ev.x), Math.round(ev.y), Math.round(ev.z)]
    : [actor.keyframes[0].x, actor.keyframes[0].y, actor.keyframes[0].z];

  const dist = Math.hypot(targetWorld[0] - startPos[0], targetWorld[1] - startPos[1]);
  if (dist < 18) return { strat, arrivalT: tNow, kIdx: actor.keyframes.length - 1 };

  const kfs = actor.keyframes.map((k) => ({ ...k }));
  let anchorIdx = kfs.findIndex((k) => Math.abs(k.t - tNow) <= 0.25);

  // If tNow == 0 and actor has only 1 spawn point, keep 0.0s spawn intact and record arrival!
  if (anchorIdx < 0) {
    // Check if tNow is after the last keyframe — append arrival directly from last keyframe
    const last = kfs[kfs.length - 1];
    if (tNow >= last.t + (last.holdSec || 0) - 0.15) {
      anchorIdx = kfs.length - 1;
    } else {
      // Mid-timeline: insert anchor at tNow so earlier movement stays untouched
      const anchorKf: StratKeyframe = {
        t: tNow,
        x: startPos[0],
        y: startPos[1],
        z: startPos[2],
        yaw: ev ? Math.round(ev.yaw) : undefined,
      };
      kfs.push(anchorKf);
      kfs.sort((a, b) => a.t - b.t);
      anchorIdx = kfs.findIndex((k) => k === anchorKf);
    }
  }

  const anchor = kfs[anchorIdx];
  const departT = round1(Math.max(tNow, anchor.t + Math.max(0, anchor.holdSec || 0)));
  const path = opts.autoNav
    ? findCorridorPathWorld(opts.map, [anchor.x, anchor.y, anchor.z], targetWorld, {
        smoothCorners: opts.smoothPaths,
      })
    : ([[anchor.x, anchor.y, anchor.z], targetWorld] as [number, number, number][]);
  const speed = opts.walk ? 130 : actor.loadout?.primary === 'awp' ? 220 : 235;
  const dt = Math.max(0.4, estimateRealisticMoveSec(computePolylineMetrics(path).totalLen, speed));
  const arrivalT = round1(departT + dt);

  const newKf: StratKeyframe = {
    t: arrivalT,
    x: Math.round(targetWorld[0]),
    y: Math.round(targetWorld[1]),
    z: Math.round(targetWorld[2]),
    ...(opts.walk ? { walk: true } : {}),
  };

  // Shift later keyframes downstream if inserting before an existing future keyframe
  const nextKfs: StratKeyframe[] = [];
  for (let i = 0; i <= anchorIdx; i++) nextKfs.push(kfs[i]);
  nextKfs.push(newKf);
  let shift = 0;
  for (let i = anchorIdx + 1; i < kfs.length; i++) {
    if (i === anchorIdx + 1 && kfs[i].t < arrivalT + 0.3) {
      shift = round1(arrivalT + 0.5 - kfs[i].t);
    }
    nextKfs.push({ ...kfs[i], t: round1(kfs[i].t + shift) });
  }

  const finalKfs = enforceMonotonic(nextKfs);
  const insertedIdx = finalKfs.findIndex((k) => k.t === arrivalT && k.x === newKf.x && k.y === newKf.y);

  const lastEnd = Math.max(
    arrivalT + 1.0,
    finalKfs[finalKfs.length - 1].t + (finalKfs[finalKfs.length - 1].holdSec || 0) + 0.5
  );

  return {
    strat: {
      ...strat,
      ...extendDurationAndLastPhase(strat, lastEnd),
      actors: strat.actors.map((a) => (a.id === actorId ? { ...a, keyframes: finalKfs } : a)),
    },
    arrivalT,
    kIdx: insertedIdx >= 0 ? insertedIdx : anchorIdx + 1,
  };
}
