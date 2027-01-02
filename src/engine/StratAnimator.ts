import type { CsMapMeta, NukeFloorMode } from '../types/map';
import { boardActors, measuredPosition, segmentAt } from './reviewTracks';
import type {
  ReviewSide,
  StratActor,
  StratDocument,
  StratKeyframe,
  StratUtility,
  WaypointAction,
} from '../types/strat';
import { evaluateActorLoadoutAtTime } from './stratChoreography';
import { worldToStage, yawToCanvasRad } from './CoordMapper';
import {
  drawMapBase,
  drawPlayerToken,
  drawStratDrawings,
  drawStratLineupPin,
  drawUtilityEffect,
  type ActiveUtilityState,
  type RenderOptions,
} from './ReplayRenderer';
import {
  computePolylineMetrics,
  estimateRealisticMoveSec,
  findCorridorPathWorld,
} from './mapPathfinder';
import {
  computeFireExtinguishBySmoke,
  computeSmokeBreakState,
  type GrenadeEventLike,
} from './utilityPhysics';

export interface EvaluatedActor {
  id: string;
  slot: number;
  side: StratActor['side'];
  label: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  holding?: boolean;
  holdRemainingSec?: number;
  holdAction?: WaypointAction;
  walking?: boolean;
  activeKeyframeIdx?: number;
}

export interface StratEvalOptions {
  map?: CsMapMeta;
  autoNav?: boolean;
  smoothPaths?: boolean;
}

export interface StratRenderExtras {
  reviewSide?: ReviewSide;
  stratViewMode?: 'edit' | 'present';
  selectedIds?: string[];
  selectedWaypointIdx?: number | null;
  selectedUtilityId?: string | null;
  hoveredUtilityId?: string | null;
  hoveredLineupId?: string | null;
  marqueeRect?: { x1: number; y1: number; x2: number; y2: number } | null;
  smoothPaths?: boolean;
  autoNav?: boolean;
  waypointPreview?: {
    from: [number, number, number];
    to: [number, number, number];
    color?: string;
  } | null;
}

export function getSegmentMidpointStagePos(
  pts: { sx: number; sy: number; floor: 'upper' | 'lower' }[]
): { sx: number; sy: number } | null {
  if (pts.length < 2) return null;
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    if (pts[i].floor !== pts[i + 1].floor) continue;
    total += Math.hypot(pts[i + 1].sx - pts[i].sx, pts[i + 1].sy - pts[i].sy);
  }
  if (total < 48) return null;
  const target = total * 0.5;
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    if (pts[i].floor !== pts[i + 1].floor) continue;
    const segLen = Math.hypot(pts[i + 1].sx - pts[i].sx, pts[i + 1].sy - pts[i].sy);
    if (acc + segLen >= target) {
      const f = segLen > 0 ? (target - acc) / segLen : 0;
      return {
        sx: pts[i].sx + (pts[i + 1].sx - pts[i].sx) * f,
        sy: pts[i].sy + (pts[i + 1].sy - pts[i].sy) * f,
      };
    }
    acc += segLen;
  }
  return null;
}

export function getActorSegmentMidpoints(
  actor: StratActor,
  map: CsMapMeta,
  floorMode: NukeFloorMode,
  opts: StratEvalOptions
): { segIdx: number; sx: number; sy: number }[] {
  const kfs = actor.keyframes;
  if (kfs.length < 2) return [];
  const floorOfZ = (wz: number): 'upper' | 'lower' =>
    map.hasLower && map.lowerMaxZ !== undefined && wz < map.lowerMaxZ ? 'lower' : 'upper';
  const result: { segIdx: number; sx: number; sy: number }[] = [];
  for (let i = 0; i < kfs.length - 1; i++) {
    const worldPts = buildActorSegmentPath(kfs[i], kfs[i + 1], opts);
    const stPts = worldPts.map(([wx, wy, wz]) => ({
      ...worldToStage(wx, wy, wz, map, floorMode),
      floor: floorOfZ(wz),
    }));
    const mid = getSegmentMidpointStagePos(stPts);
    if (mid) result.push({ segIdx: i, sx: mid.sx, sy: mid.sy });
  }
  return result;
}

export const AIM_HANDLE_DIST_STAGE = 28;

export function getActorAimHandleStagePos(
  evaled: EvaluatedActor,
  map: CsMapMeta,
  floorMode: NukeFloorMode
): { ax: number; ay: number; hx: number; hy: number } {
  const st = worldToStage(evaled.x, evaled.y, evaled.z, map, floorMode);
  const rad = yawToCanvasRad(evaled.yaw);
  return {
    ax: st.sx,
    ay: st.sy,
    hx: st.sx + Math.cos(rad) * AIM_HANDLE_DIST_STAGE,
    hy: st.sy + Math.sin(rad) * AIM_HANDLE_DIST_STAGE,
  };
}

function resolveEvalOpts(optsOrSmooth: boolean | StratEvalOptions): StratEvalOptions {
  if (typeof optsOrSmooth === 'boolean') {
    return { smoothPaths: optsOrSmooth, autoNav: false };
  }
  return {
    map: optsOrSmooth.map,
    autoNav: optsOrSmooth.autoNav !== false,
    smoothPaths: optsOrSmooth.smoothPaths !== false,
  };
}

export function buildActorSegmentPath(
  a: StratKeyframe,
  b: StratKeyframe,
  opts: StratEvalOptions
): [number, number, number][] {
  const from: [number, number, number] = [a.x, a.y, a.z];
  const to: [number, number, number] = [b.x, b.y, b.z];
  if (opts.autoNav !== false && opts.map) {
    return findCorridorPathWorld(opts.map, from, to, {
      smoothCorners: opts.smoothPaths !== false,
    });
  }
  return [from, to];
}

function drawDirectionalArrowhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  size = 5
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.75, -size * 0.62);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.75, size * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function evaluateActorAtTime(
  actor: StratActor,
  t: number,
  optsOrSmooth: boolean | StratEvalOptions = true
): EvaluatedActor | null {
  const kfs = actor.keyframes;
  if (!kfs.length) return null;
  if (actor.recording) {
    const pos = measuredPosition(actor, t);
    if (!pos) return null;
    const { id, slot, label, side } = actor;
    return { id, slot, label, side, ...pos };
  }
  const opts = resolveEvalOpts(optsOrSmooth);

  if (t <= kfs[0].t) {
    const k0 = kfs[0];
    const k1 = kfs[1];
    let autoYaw = 0;
    if (k0.yaw !== undefined) {
      autoYaw = k0.yaw;
    } else if (k1) {
      const seg = buildActorSegmentPath(k0, k1, opts);
      const metrics = computePolylineMetrics(seg);
      autoYaw = metrics.sampleAtDist(Math.min(40, metrics.totalLen * 0.5), 0).tangentYaw;
    }
    return {
      id: actor.id,
      slot: actor.slot,
      side: actor.side,
      label: actor.label,
      x: k0.x,
      y: k0.y,
      z: k0.z,
      yaw: autoYaw,
      holding: (k0.holdSec || 0) > 0,
      holdRemainingSec: k0.holdSec || undefined,
      holdAction: (k0.holdSec || 0) > 0 ? k0.action || 'hold' : undefined,
      activeKeyframeIdx: 0,
    };
  }

  if (t >= kfs[kfs.length - 1].t) {
    const last = kfs[kfs.length - 1];
    const prev = kfs[kfs.length - 2];
    let autoYaw = 0;
    if (last.yaw !== undefined) {
      autoYaw = last.yaw;
    } else if (prev) {
      const seg = buildActorSegmentPath(prev, last, opts);
      const metrics = computePolylineMetrics(seg);
      autoYaw = metrics.sampleAtDist(metrics.totalLen, 0).tangentYaw;
    }
    const endHold = Math.max(0, last.holdSec || 0);
    const stillHolding = endHold > 0 && t < last.t + endHold;
    return {
      id: actor.id,
      slot: actor.slot,
      side: actor.side,
      label: actor.label,
      x: last.x,
      y: last.y,
      z: last.z,
      yaw: autoYaw,
      holding: stillHolding,
      holdRemainingSec: stillHolding ? last.t + endHold - t : undefined,
      holdAction: stillHolding ? last.action || 'hold' : undefined,
      activeKeyframeIdx: kfs.length - 1,
    };
  }

  // First segment ending at or after t, including exact keyframe boundaries.
  let lo = 1;
  let hi = kfs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (kfs[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  const i = lo - 1;
  const a = kfs[i];
  const b = kfs[i + 1];
  if (!(t >= a.t && t <= b.t)) return null;

  // Stationary pause / angle-hold at waypoint a before departing to waypoint b
  const rawHold = Math.max(0, a.holdSec || 0);
  const holdDur = Math.min(Math.max(0, b.t - a.t), rawHold);
  const departT = a.t + holdDur;
  if (holdDur > 0.04 && t < departT) {
    let holdYaw = a.yaw;
    if (holdYaw === undefined) {
      const seg = buildActorSegmentPath(a, b, opts);
      const metrics = computePolylineMetrics(seg);
      holdYaw = metrics.sampleAtDist(Math.min(40, metrics.totalLen * 0.5), 0).tangentYaw;
    }
    return {
      id: actor.id,
      slot: actor.slot,
      side: actor.side,
      label: actor.label,
      x: a.x,
      y: a.y,
      z: a.z,
      yaw: holdYaw,
      holding: true,
      holdRemainingSec: departT - t,
      holdAction: a.action || 'hold',
      activeKeyframeIdx: i,
    };
  }

  const span = Math.max(0.001, b.t - departT);
  const raw = Math.max(0, Math.min(1, (t - departT) / span));
  const isHoldSegment = Math.hypot(b.x - a.x, b.y - a.y) < 12;

  if (isHoldSegment) {
    const y0 = a.yaw ?? 0;
    const y1 = b.yaw ?? y0;
    const diff = ((y1 - y0 + 540) % 360) - 180;
    return {
      id: actor.id,
      slot: actor.slot,
      side: actor.side,
      label: actor.label,
      x: a.x,
      y: a.y,
      z: a.z + (b.z - a.z) * raw,
      yaw: y0 + diff * (raw * raw * (3 - 2 * raw)),
      holding: true,
      holdRemainingSec: Math.max(0, b.t - t),
      holdAction: a.action || 'hold',
      activeKeyframeIdx: i,
    };
  }

  const prevIsStill =
    i === 0 ||
    holdDur > 0.15 ||
    Math.hypot(a.x - kfs[i - 1].x, a.y - kfs[i - 1].y) < 12;
  const nextIsStill =
    i === kfs.length - 2 ||
    (b.holdSec || 0) > 0.15 ||
    Math.hypot(kfs[i + 2].x - b.x, kfs[i + 2].y - b.y) < 12;

  // Uniform arc-length speed through waypoints (soft accel/decel only at starts/stops)
  let u = raw;
  if (prevIsStill && nextIsStill) {
    u = raw < 0.14 ? (raw * raw) / (2 * 0.14 * 0.86) : raw > 0.86 ? 1 - ((1 - raw) * (1 - raw)) / (2 * 0.14 * 0.86) : (raw - 0.07) / 0.86;
  } else if (prevIsStill) {
    u = raw < 0.16 ? (raw * raw) / (2 * 0.16 * 0.92) : (raw - 0.08) / 0.92;
  } else if (nextIsStill) {
    u = raw > 0.84 ? 1 - ((1 - raw) * (1 - raw)) / (2 * 0.16 * 0.92) : raw / 0.92;
  }
  u = Math.max(0, Math.min(1, u));

  const poly = buildActorSegmentPath(a, b, opts);
  const metrics = computePolylineMetrics(poly);
  const sampled = metrics.sampleAtDist(u * metrics.totalLen, a.yaw ?? 0);

  let yaw = sampled.tangentYaw;
  if (a.yaw !== undefined && b.yaw !== undefined) {
    const diff = ((b.yaw - a.yaw + 540) % 360) - 180;
    yaw = a.yaw + diff * raw;
  } else if (b.yaw !== undefined && raw > 0.72) {
    const diff = ((b.yaw - sampled.tangentYaw + 540) % 360) - 180;
    yaw = sampled.tangentYaw + diff * ((raw - 0.72) / 0.28);
  }

  return {
    id: actor.id,
    slot: actor.slot,
    side: actor.side,
    label: actor.label,
    x: sampled.x,
    y: sampled.y,
    z: sampled.z,
    yaw,
    walking: Boolean(b.walk),
    activeKeyframeIdx: i,
  };
}

type StageSegment = {
  pts: { sx: number; sy: number; floor: 'upper' | 'lower' }[];
  aT: number;
  bT: number;
  walk?: boolean;
};

// Store updates replace keyframe arrays. Undo history can release this geometry with them.
const routeCache = new WeakMap<StratKeyframe[], { key: string; segments: StageSegment[] }>();

export function flightPosition(u: StratUtility, time: number, progress: number): [number, number, number] {
  const samples = u.samples;
  if (samples?.length) {
    const i = samples.findIndex(p => p[0] >= time);
    const a = i > 0 ? samples[i - 1] : i < 0 ? samples[samples.length - 1] : [u.tThrow, ...u.from];
    const b = i < 0 ? [u.tThrow + u.flightSec, ...u.to] : samples[i];
    const k = b[0] > a[0] ? Math.max(0, Math.min(1, (time - a[0]) / (b[0] - a[0]))) : 1;
    return [a[1] + (b[1]-a[1])*k, a[2] + (b[2]-a[2])*k, a[3] + (b[3]-a[3])*k];
  }
  return [0,1,2].map(i => u.from[i] + (u.to[i] - u.from[i]) * progress) as [number, number, number];
}

function drawMeasuredTrail(ctx: CanvasRenderingContext2D, actor: StratActor, t: number, opts: RenderOptions) {
  const { map, floorMode } = opts;
  const pos = measuredPosition(actor, t);
  const end = actor.recording?.until;
  const color = actor.side === 'CT' ? '#5cb6ff' : '#ffc052';
  if (!pos) {
    if (end === undefined || t < end || t - end > 2.5) return;
    const last = actor.keyframes.at(-1);
    if (!last || end - last.t > 0.75) return;
    const { sx, sy } = worldToStage(last.x, last.y, last.z, map, floorMode);
    ctx.save();
    ctx.globalAlpha = 1 - (t - end) / 2.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (actor.recording?.reason === 'track-end') ctx.arc(sx, sy, 7, 0, 2 * Math.PI);
    else {
      ctx.moveTo(sx - 7, sy - 7); ctx.lineTo(sx + 7, sy + 7);
      ctx.moveTo(sx + 7, sy - 7); ctx.lineTo(sx - 7, sy + 7);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Short past-only trails avoid revealing future moves and drawing a whole round each frame.
  const start = Math.max(actor.recording?.from ?? 0, t - 2.5,
    ...(actor.recording?.gaps ?? []).filter(g => g[1] <= t).map(g => g[1]));
  const keys = actor.keyframes;
  const first = measuredPosition(actor, start);
  if (!first) return;
  ctx.save();
  ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.globalAlpha = 0.78;
  ctx.beginPath();
  let last = first;
  const pt = worldToStage(first.x, first.y, first.z, map, floorMode);
  ctx.moveTo(pt.sx, pt.sy);
  const draw = (next: { x: number; y: number; z: number; yaw?: number }) => {
    const stage = worldToStage(next.x, next.y, next.z, map, floorMode);
    if (floorMode === 'split' && map.lowerMaxZ !== undefined && (last.z < map.lowerMaxZ) !== (next.z < map.lowerMaxZ))
      ctx.moveTo(stage.sx, stage.sy);
    else ctx.lineTo(stage.sx, stage.sy);
    last = { ...next, yaw: next.yaw ?? 0 };
  };
  for (let i = segmentAt(keys, start) + 1; i < keys.length && keys[i].t < t; i++) draw(keys[i]);
  draw(pos);
  ctx.stroke(); ctx.restore();
}

export function renderStratFrame(
  ctx: CanvasRenderingContext2D,
  strat: StratDocument,
  t: number,
  opts: RenderOptions,
  selectedActorId: string | null,
  selectedLineupId: string | null,
  previewDrawing: {
    kind: string;
    points: [number, number][];
    color: string;
    utilRadiusStage?: number;
  } | null,
  extras: StratRenderExtras = {}
): void {
  const { map, floorMode, showUtilities } = opts;
  const viewMode = extras.stratViewMode || 'edit';
  const isEdit = viewMode === 'edit' && !strat.review;
  const side = strat.review ? extras.reviewSide ?? 'both' : 'both';
  const actors = !isEdit ? boardActors(strat) : strat.actors;
  const visible = side === 'both' ? actors : actors.filter(a => a.side === side);
  const utilities = strat.review ? [...strat.utilities, ...strat.review.opposingUtilities] : strat.utilities;
  const selSet = new Set(extras.selectedIds || []);
  if (selectedActorId) selSet.add(selectedActorId);
  if (selectedLineupId) selSet.add(selectedLineupId);

  const evalOpts: StratEvalOptions = {
    map,
    autoNav: extras.autoNav !== false,
    smoothPaths: extras.smoothPaths !== false,
  };

  // 1. Base map & callouts
  drawMapBase(ctx, opts);

  // 2. Static tactical drawings
  drawStratDrawings(ctx, strat, map, floorMode);

  // Highlight selected drawings in edit mode
  if (isEdit) {
    ctx.save();
    for (const d of strat.drawings) {
      if (!selSet.has(d.id)) continue;
      const zRef = d.floor === 'lower' && map.lowerMaxZ !== undefined ? map.lowerMaxZ - 140 : 0;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      if (d.kind === 'text') {
        const pt = worldToStage(d.x, d.y, zRef, map, floorMode);
        ctx.strokeRect(pt.sx - 28, pt.sy - 13, 56, 26);
      } else if (d.points.length >= 2) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const [px, py] of d.points) {
          const st = worldToStage(px, py, zRef, map, floorMode);
          minX = Math.min(minX, st.sx);
          minY = Math.min(minY, st.sy);
          maxX = Math.max(maxX, st.sx);
          maxY = Math.max(maxY, st.sy);
        }
        ctx.strokeRect(minX - 6, minY - 6, maxX - minX + 12, maxY - minY + 12);
      }
    }
    ctx.restore();
  }

  // Live drawing / 1-drag utility preview
  if (previewDrawing && previewDrawing.points.length >= 2) {
    ctx.save();
    ctx.strokeStyle = previewDrawing.color;
    ctx.lineWidth = 2.4;
    ctx.setLineDash(
      previewDrawing.kind === 'dashed' || previewDrawing.kind === 'zone' || previewDrawing.utilRadiusStage
        ? [6, 4]
        : []
    );
    ctx.beginPath();
    const p0 = worldToStage(previewDrawing.points[0][0], previewDrawing.points[0][1], 0, map, floorMode);
    ctx.moveTo(p0.sx, p0.sy);
    for (let i = 1; i < previewDrawing.points.length; i++) {
      const pi = worldToStage(previewDrawing.points[i][0], previewDrawing.points[i][1], 0, map, floorMode);
      ctx.lineTo(pi.sx, pi.sy);
    }
    if (previewDrawing.kind === 'zone') ctx.closePath();
    ctx.stroke();

    if (previewDrawing.utilRadiusStage && previewDrawing.points.length >= 2) {
      const endPt = previewDrawing.points[previewDrawing.points.length - 1];
      const land = worldToStage(endPt[0], endPt[1], 0, map, floorMode);
      ctx.setLineDash([]);
      ctx.fillStyle = previewDrawing.color + '24';
      ctx.beginPath();
      ctx.arc(land.sx, land.sy, previewDrawing.utilRadiusStage, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0B0E13';
      ctx.beginPath();
      ctx.arc(p0.sx, p0.sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Actor corridor-aware path previews (split into walked glow + upcoming dashed + directional arrowheads)
  ctx.save();
  for (const actor of visible) {
    if (actor.recording) {
      drawMeasuredTrail(ctx, actor, t, opts);
      continue;
    }
    const kfs = actor.keyframes;
    if (kfs.length < 2) continue;
    const isSel = isEdit && selSet.has(actor.id);
    const isPrimary = isEdit && actor.id === selectedActorId;
    const baseColor = actor.side === 'CT' ? '#4DA6FF' : '#F0B232';

    const isSplit = Boolean(map.hasLower && map.lowerMaxZ !== undefined && floorMode === 'split');
    const floorOfZ = (wz: number): 'upper' | 'lower' =>
      map.hasLower && map.lowerMaxZ !== undefined && wz < map.lowerMaxZ ? 'lower' : 'upper';

    const key = [
      map.id,
      floorMode,
      evalOpts.autoNav,
      evalOpts.smoothPaths,
      kfs.map((k) => `${k.holdSec || 0}:${k.walk ? 1 : 0}`).join(','),
    ].join('/');
    const cached = routeCache.get(kfs);
    const stageSegments: StageSegment[] = cached?.key === key ? cached.segments : [];
    if (cached?.key !== key) {
      for (let idx = 0; idx < kfs.length - 1; idx++) {
        const a = kfs[idx];
        const b = kfs[idx + 1];
        const worldPts = buildActorSegmentPath(a, b, evalOpts);
        const stPts = worldPts.map(([wx, wy, wz]) => ({
          ...worldToStage(wx, wy, wz, map, floorMode),
          floor: floorOfZ(wz),
        }));
        stageSegments.push({ pts: stPts, aT: a.t, bT: b.t, walk: Boolean(b.walk) });
      }
      routeCache.set(kfs, { key, segments: stageSegments });
    }

    // Draw planned corridor dashes without crossing Split-mode dual-panel gap (fine dots for walk segments)
    ctx.strokeStyle = baseColor;
    ctx.fillStyle = baseColor;
    ctx.globalAlpha = isSel ? 0.88 : isEdit ? 0.34 : 0.25;
    ctx.lineWidth = isSel ? 2.2 : 1.5;
    const portals: { sx: number; sy: number; dir: 'up' | 'down' }[] = [];
    for (const seg of stageSegments) {
      if (seg.pts.length < 2) continue;
      ctx.setLineDash(seg.walk ? [2, 3.5] : [5, 4]);
      ctx.beginPath();
      ctx.moveTo(seg.pts[0].sx, seg.pts[0].sy);
      for (let i = 1; i < seg.pts.length; i++) {
        const prevPt = seg.pts[i - 1];
        const pt = seg.pts[i];
        if (isSplit && prevPt.floor !== pt.floor) {
          portals.push({
            sx: prevPt.sx,
            sy: prevPt.sy,
            dir: pt.floor === 'upper' ? 'up' : 'down',
          });
          portals.push({
            sx: pt.sx,
            sy: pt.sy,
            dir: pt.floor === 'upper' ? 'up' : 'down',
          });
          ctx.moveTo(pt.sx, pt.sy);
        } else {
          ctx.lineTo(pt.sx, pt.sy);
        }
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw compact floor-transition stair portal markers in Split view
    if (isSplit && portals.length > 0) {
      ctx.save();
      ctx.globalAlpha = isSel ? 0.92 : 0.55;
      for (const p of portals) {
        ctx.fillStyle = '#0B0E13';
        ctx.strokeStyle = p.dir === 'up' ? '#38BDF8' : '#F59E0B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.dir === 'up' ? '#38BDF8' : '#F59E0B';
        ctx.beginPath();
        if (p.dir === 'up') {
          ctx.moveTo(p.sx, p.sy - 3.2);
          ctx.lineTo(p.sx + 2.8, p.sy + 2.2);
          ctx.lineTo(p.sx - 2.8, p.sy + 2.2);
        } else {
          ctx.moveTo(p.sx, p.sy + 3.2);
          ctx.lineTo(p.sx + 2.8, p.sy - 2.2);
          ctx.lineTo(p.sx - 2.8, p.sy - 2.2);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw walked segment highlight (solid translucent trail up to current segment)
    const evaledCur = evaluateActorAtTime(actor, t, evalOpts);
    if (evaledCur) {
      ctx.save();
      ctx.strokeStyle = baseColor;
      ctx.globalAlpha = isSel ? 0.72 : 0.48;
      ctx.lineWidth = isSel ? 2.8 : 2.1;
      ctx.beginPath();
      let started = false;
      let prevDrawnFloor: 'upper' | 'lower' | null = null;
      const moveOrLine = (sx: number, sy: number, fl: 'upper' | 'lower') => {
        if (!started || (isSplit && prevDrawnFloor !== null && prevDrawnFloor !== fl)) {
          ctx.moveTo(sx, sy);
          started = true;
        } else {
          ctx.lineTo(sx, sy);
        }
        prevDrawnFloor = fl;
      };
      for (const seg of stageSegments) {
        if (t <= seg.aT) break;
        if (t >= seg.bT) {
          for (const pt of seg.pts) {
            moveOrLine(pt.sx, pt.sy, pt.floor);
          }
        } else {
          const curSt = worldToStage(evaledCur.x, evaledCur.y, evaledCur.z, map, floorMode);
          const curFloor = floorOfZ(evaledCur.z);
          // Find which routed sub-segment [pA, pB] curSt lies on so the walked trail bends cleanly through every corner
          let bestIdx = 0;
          let bestErr = Infinity;
          for (let i = 0; i < seg.pts.length - 1; i++) {
            const pA = seg.pts[i];
            const pB = seg.pts[i + 1];
            if (isSplit && (pA.floor !== curFloor || pB.floor !== curFloor)) continue;
            const vx = pB.sx - pA.sx;
            const vy = pB.sy - pA.sy;
            const len2 = vx * vx + vy * vy;
            const proj = len2 > 1e-4 ? Math.max(0, Math.min(1, ((curSt.sx - pA.sx) * vx + (curSt.sy - pA.sy) * vy) / len2)) : 0;
            const px = pA.sx + vx * proj;
            const py = pA.sy + vy * proj;
            const err = Math.hypot(curSt.sx - px, curSt.sy - py);
            if (err < bestErr) {
              bestErr = err;
              bestIdx = i;
            }
          }
          for (let i = 0; i <= bestIdx; i++) {
            const pt = seg.pts[i];
            moveOrLine(pt.sx, pt.sy, pt.floor);
          }
          moveOrLine(curSt.sx, curSt.sy, curFloor);
          break;
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // Directional arrowheads along corridor paths
    if (isSel || viewMode === 'present') {
      ctx.globalAlpha = isSel ? 0.9 : 0.45;
      let accDist = 0;
      const stepDist = 72;
      for (const seg of stageSegments) {
        for (let i = 0; i < seg.pts.length - 1; i++) {
          const pA = seg.pts[i];
          const pB = seg.pts[i + 1];
          if (isSplit && pA.floor !== pB.floor) continue;
          const segLen = Math.hypot(pB.sx - pA.sx, pB.sy - pA.sy);
          if (segLen < 10) continue;
          const ang = Math.atan2(pB.sy - pA.sy, pB.sx - pA.sx);
          let cursor = stepDist - (accDist % stepDist);
          while (cursor < segLen - 8) {
            const frac = cursor / segLen;
            drawDirectionalArrowhead(
              ctx,
              pA.sx + (pB.sx - pA.sx) * frac,
              pA.sy + (pB.sy - pA.sy) * frac,
              ang,
              4.4
            );
            cursor += stepDist;
          }
          accDist += segLen;
        }
      }
    }

    if (isPrimary) {
      // Midpoint '+' handles for inserting a waypoint directly along a route segment
      for (const seg of stageSegments) {
        const mid = getSegmentMidpointStagePos(seg.pts);
        if (!mid) continue;
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#0B0E13';
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(mid.sx, mid.sy, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(mid.sx - 2.8, mid.sy);
        ctx.lineTo(mid.sx + 2.8, mid.sy);
        ctx.moveTo(mid.sx, mid.sy - 2.8);
        ctx.lineTo(mid.sx, mid.sy + 2.8);
        ctx.stroke();
        ctx.restore();
      }

      actor.keyframes.forEach((kf, kIdx) => {
        const st = worldToStage(kf.x, kf.y, kf.z, map, floorMode);
        const isWpSelected = extras.selectedWaypointIdx === kIdx;
        const holdDur = Math.max(0, kf.holdSec || 0);
        const holdColor =
          kf.action === 'throw' ? '#F0B232' : kf.action === 'plant' ? '#EF4444' : '#38BDF8';
        ctx.save();
        ctx.globalAlpha = 1;

        // Subtle aim tick when waypoint specifies manual facing yaw
        if (kf.yaw !== undefined) {
          const rad = yawToCanvasRad(kf.yaw);
          ctx.strokeStyle = holdDur > 0 ? holdColor : baseColor;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(st.sx + Math.cos(rad) * 7, st.sy + Math.sin(rad) * 7);
          ctx.lineTo(st.sx + Math.cos(rad) * 15, st.sy + Math.sin(rad) * 15);
          ctx.stroke();
        }

        // Hold / angle-hold outer ring
        if (holdDur > 0) {
          ctx.strokeStyle = holdColor;
          ctx.lineWidth = 1.9;
          ctx.setLineDash([3, 2]);
          ctx.beginPath();
          ctx.arc(st.sx, st.sy, isWpSelected ? 14 : 11, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (isWpSelected) {
          ctx.strokeStyle = '#F0B232';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(st.sx, st.sy, 11.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = isWpSelected ? '#F0B232' : kIdx === 0 ? baseColor : '#0B0E13';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = isWpSelected ? 2 : 1.5;
        ctx.beginPath();
        ctx.arc(st.sx, st.sy, isWpSelected ? 8.2 : 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isWpSelected || kIdx === 0 ? '#0B0E13' : '#FFFFFF';
        ctx.font = '700 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(kIdx + 1), st.sx, st.sy + 0.5);

        if (holdDur > 0) {
          const actionShort =
            kf.action === 'throw' ? '投' : kf.action === 'plant' ? '包' : kf.action === 'peek' ? '拉' : '架';
          const hPill = `${actionShort} ${holdDur.toFixed(1)}s`;
          ctx.font = '700 8.5px "JetBrains Mono", "PingFang SC", sans-serif';
          const hw = ctx.measureText(hPill).width + 7;
          const hy = isWpSelected ? st.sy + 18 : st.sy + 15;
          ctx.fillStyle = 'rgba(11, 14, 19, 0.92)';
          ctx.strokeStyle = holdColor;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.roundRect(st.sx - hw / 2, hy - 6, hw, 12, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = holdColor;
          ctx.fillText(hPill, st.sx, hy + 0.4);
        }

        if (isWpSelected) {
          const pill = `${kf.t.toFixed(1)}s${kf.walk ? ' · 静' : ''}`;
          ctx.font = '700 9.5px "JetBrains Mono", "PingFang SC", sans-serif';
          const pw = ctx.measureText(pill).width + 8;
          ctx.fillStyle = 'rgba(11, 14, 19, 0.92)';
          ctx.strokeStyle = '#F0B232';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(st.sx - pw / 2, st.sy - 26, pw, 14, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FCD34D';
          ctx.fillText(pill, st.sx, st.sy - 18.5);
        }
        ctx.restore();
      });
    }
  }
  ctx.restore();

  // Live Waypoint Corridor Preview (W tool hover)
  if (isEdit && extras.waypointPreview) {
    const wp = extras.waypointPreview;
    const routed =
      evalOpts.autoNav !== false
        ? findCorridorPathWorld(map, wp.from, wp.to, { smoothCorners: evalOpts.smoothPaths !== false })
        : [wp.from, wp.to];
    const metrics = computePolylineMetrics(routed);
    if (routed.length >= 2 && metrics.totalLen > 12) {
      ctx.save();
      ctx.strokeStyle = wp.color || '#38BDF8';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      const isSplit = Boolean(map.hasLower && map.lowerMaxZ !== undefined && floorMode === 'split');
      const floorOfZ = (wz: number): 'upper' | 'lower' =>
        map.hasLower && map.lowerMaxZ !== undefined && wz < map.lowerMaxZ ? 'lower' : 'upper';
      ctx.beginPath();
      const s0 = worldToStage(routed[0][0], routed[0][1], routed[0][2], map, floorMode);
      let prevFl = floorOfZ(routed[0][2]);
      ctx.moveTo(s0.sx, s0.sy);
      for (let i = 1; i < routed.length; i++) {
        const si = worldToStage(routed[i][0], routed[i][1], routed[i][2], map, floorMode);
        const curFl = floorOfZ(routed[i][2]);
        if (isSplit && curFl !== prevFl) {
          ctx.moveTo(si.sx, si.sy);
        } else {
          ctx.lineTo(si.sx, si.sy);
        }
        prevFl = curFl;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      const endS = worldToStage(
        routed[routed.length - 1][0],
        routed[routed.length - 1][1],
        routed[routed.length - 1][2],
        map,
        floorMode
      );
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(endS.sx, endS.sy, 5, 0, Math.PI * 2);
      ctx.fill();

      const estSec = estimateRealisticMoveSec(metrics.totalLen, 235);
      const label = `${Math.round(metrics.totalLen)}u · ~${estSec.toFixed(1)}s`;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      const tw = ctx.measureText(label).width + 14;
      const bx = endS.sx + 10;
      const by = endS.sy - 18;
      ctx.fillStyle = 'rgba(11, 14, 19, 0.92)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 20, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E0F2FE';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 7, by + 10.5);
      ctx.restore();
    }
  }

  // 4. Persistent Lineup Pins + Edit Handles
  for (const lineup of side !== 'both' && side !== strat.side ? [] : strat.lineups) {
    const isActivePin =
      lineup.id === selectedLineupId ||
      lineup.id === extras.hoveredLineupId ||
      selSet.has(lineup.id);
    drawStratLineupPin(ctx, lineup, map, floorMode, isActivePin);
    if (isEdit && (lineup.id === selectedLineupId || selSet.has(lineup.id))) {
      const fromS = worldToStage(lineup.from[0], lineup.from[1], lineup.from[2], map, floorMode);
      const toS = worldToStage(lineup.to[0], lineup.to[1], lineup.to[2], map, floorMode);
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(fromS.sx, fromS.sy, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(toS.sx, toS.sy, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Animated Utilities + Edit Handles (supporting CS2 HE smoke-break & fire spread)
  if (showUtilities) {
    const stratGrenades: GrenadeEventLike[] = utilities.map((su) => ({
      id: su.id,
      grenadeType: su.type,
      throwTick: Math.round(su.tThrow * 64),
      detonateTick: Math.round((su.tThrow + su.flightSec) * 64),
      expireTick: Math.round((su.tThrow + su.flightSec + su.durationSec) * 64),
      from: su.from,
      to: su.to,
    }));
    const heEvents = stratGrenades.filter((g) => g.grenadeType === 'he');
    const smokeEvents = stratGrenades.filter((g) => g.grenadeType === 'smoke');
    const tickNow = Math.round(t * 64);

    for (const u of utilities) {
      const team = actors.find(a => a.id === u.actorId)?.side ?? strat.side;
      if (side !== 'both' && team !== side) continue;
      const detTime = u.tThrow + u.flightSec;
      const expTime = detTime + u.durationSec;
      const isUtilVisibleAtT = t >= u.tThrow && t <= expTime;
      if (isUtilVisibleAtT) {
        if (t < detTime) {
          const prog = (t - u.tThrow) / Math.max(0.05, u.flightSec);
          const state: ActiveUtilityState = {
            id: u.id,
            type: u.type,
            side: team,
            from: u.from,
            to: u.to,
            currentPos: flightPosition(u, t, prog),
            phase: 'flight',
            progress: prog,
            ageSec: t - u.tThrow,
            remainingSec: 0,
            totalSec: u.flightSec,
            label: u.label,
          };
          drawUtilityEffect(ctx, state, map, floorMode);
        } else {
          const rem = Math.max(0, expTime - t);
          const gLike: GrenadeEventLike = {
            id: u.id,
            grenadeType: u.type,
            throwTick: Math.round(u.tThrow * 64),
            detonateTick: Math.round(detTime * 64),
            expireTick: Math.round(expTime * 64),
            from: u.from,
            to: u.to,
          };
          const smokeBreaks =
            u.type === 'smoke'
              ? computeSmokeBreakState(u.to, gLike.detonateTick, gLike.expireTick, heEvents, tickNow, 64, map)
              : undefined;
          let extinguishedSteam = 0;
          if (u.type === 'molotov' || u.type === 'incendiary') {
            const ext = computeFireExtinguishBySmoke(gLike, smokeEvents, tickNow, 64, map);
            if (ext.extinguished) {
              if (ext.steamProgress >= 1) continue;
              extinguishedSteam = ext.steamProgress;
            }
          }
          const state: ActiveUtilityState = {
            id: u.id,
            type: u.type,
            side: team,
            from: u.from,
            to: u.to,
            currentPos: u.to,
            phase: 'active',
            progress: rem / Math.max(0.1, u.durationSec),
            ageSec: t - detTime,
            remainingSec: rem,
            totalSec: u.durationSec,
            label: u.label,
            smokeBreaks: smokeBreaks?.length ? smokeBreaks : undefined,
            extinguishedSteam,
          };
          drawUtilityEffect(ctx, state, map, floorMode);
        }
      }

      // In Edit mode, ALWAYS keep utilities visible and clickable even outside [tThrow, expTime]
      const isUtilSelected = u.id === extras.selectedUtilityId || selSet.has(u.id);
      const isUtilHovered = u.id === extras.hoveredUtilityId;
      const showHandles = isEdit;
      if (showHandles) {
        const fromS = worldToStage(u.from[0], u.from[1], u.from[2], map, floorMode);
        const toS = worldToStage(u.to[0], u.to[1], u.to[2], map, floorMode);
        const utilColor =
          u.type === 'smoke'
            ? '#CBD5E1'
            : u.type === 'flash'
              ? '#FACC15'
              : u.type === 'he'
                ? '#F87171'
                : '#FB923C';
        const utilCode =
          u.type === 'smoke' ? 'S' : u.type === 'flash' ? 'F' : u.type === 'he' ? 'H' : 'M';
        const emphasized = isUtilSelected || isUtilHovered || isUtilVisibleAtT || selSet.has(u.actorId);
        ctx.save();
        ctx.globalAlpha = isUtilSelected ? 1 : emphasized ? 0.85 : 0.48;
        ctx.strokeStyle = isUtilSelected ? '#FFFFFF' : utilColor;
        ctx.lineWidth = isUtilSelected ? 2.4 : isUtilHovered ? 2 : 1.35;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(fromS.sx, fromS.sy);
        ctx.lineTo(toS.sx, toS.sy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Origin stand-point dot with bound thrower slot badge (#1..#5)
        const thrower = actors.find((a) => a.id === u.actorId);
        if (thrower) {
          const tColor = thrower.side === 'CT' ? '#4DA6FF' : '#F0B232';
          ctx.fillStyle = tColor;
          ctx.strokeStyle = isUtilSelected ? '#FFFFFF' : '#0B0E13';
          ctx.lineWidth = isUtilSelected ? 2 : 1.4;
          ctx.beginPath();
          ctx.arc(fromS.sx, fromS.sy, isUtilSelected ? 8.2 : 6.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0B0E13';
          ctx.font = '800 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(thrower.slot), fromS.sx, fromS.sy + 0.5);
        } else {
          ctx.fillStyle = '#0B0E13';
          ctx.strokeStyle = isUtilSelected ? '#F0B232' : utilColor;
          ctx.lineWidth = isUtilSelected ? 2.2 : 1.6;
          ctx.beginPath();
          ctx.arc(fromS.sx, fromS.sy, isUtilSelected ? 6.5 : 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Landing badge (always selectable!)
        if (isUtilSelected) {
          ctx.strokeStyle = '#F0B232';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(toS.sx, toS.sy, 12.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = isUtilSelected ? '#F0B232' : '#0B0E13';
        ctx.strokeStyle = isUtilSelected ? '#FFFFFF' : utilColor;
        ctx.lineWidth = isUtilSelected ? 2 : 1.8;
        ctx.beginPath();
        ctx.arc(toS.sx, toS.sy, isUtilSelected ? 9 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isUtilSelected ? '#0B0E13' : utilColor;
        ctx.font = '800 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(utilCode, toS.sx, toS.sy + 0.5);

        // Aim-point attachment dot indicator when note or screenshot is present
        if (u.note || u.imageUrl) {
          ctx.fillStyle = '#F0B232';
          ctx.strokeStyle = '#0B0E13';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(toS.sx + 7, toS.sy - 7, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else if (u.note || u.imageUrl || u.throwType) {
        // In Present mode show subtle pin badge so readers can hover/click utility aim-points
        const toS = worldToStage(u.to[0], u.to[1], u.to[2], map, floorMode);
        if (!isUtilVisibleAtT || u.id === extras.hoveredUtilityId || u.id === extras.selectedUtilityId) {
          ctx.save();
          ctx.globalAlpha = u.id === extras.hoveredUtilityId || u.id === extras.selectedUtilityId ? 1 : 0.72;
          ctx.fillStyle = '#0B0E13';
          ctx.strokeStyle = '#F0B232';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(toS.sx, toS.sy, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#F0B232';
          ctx.beginPath();
          ctx.arc(toS.sx, toS.sy, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  // 6. Animated Actors + Dynamic Loadouts + Hold Stance + Edit Aim Handle
  for (const actor of visible) {
    const evaled = evaluateActorAtTime(actor, t, evalOpts);
    if (!evaled) continue;
    const isSel = isEdit && selSet.has(actor.id);
    const loadoutState = actor.recording
      ? null
      : evaluateActorLoadoutAtTime(actor, utilities, t);
    drawPlayerToken(
      ctx,
      {
        id: actor.slot + (actor.side === 'T' ? 5 : 0),
        name: actor.label,
        slot: actor.slot,
        side: actor.side,
        x: evaled.x,
        y: evaled.y,
        z: evaled.z,
        yaw: evaled.yaw,
        hp: 100,
        armor: loadoutState?.armor,
        hasKit: loadoutState?.hasKit,
        hasC4: loadoutState?.hasC4,
        weapon: loadoutState?.activeWeapon,
        primaryWeapon: loadoutState?.primaryWeapon,
        walking: evaled.walking,
        carriedUtilities: loadoutState?.remainingUtilities,
        holdingState:
          evaled.holding && (evaled.holdRemainingSec || 0) > 0.05
            ? { remainingSec: evaled.holdRemainingSec || 0, action: evaled.holdAction }
            : undefined,
        alive: true,
      },
      opts,
      isSel
    );

    if (isEdit && actor.id === selectedActorId) {
      const { ax, ay, hx, hy } = getActorAimHandleStagePos(evaled, map, floorMode);
      const color = actor.side === 'CT' ? '#60A5FA' : '#FCD34D';
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = color;
      ctx.strokeStyle = '#0B0E13';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 7. Marquee Box Selection overlay (in stage coords)
  if (isEdit && extras.marqueeRect) {
    const { x1, y1, x2, y2 } = extras.marqueeRect;
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);
    ctx.save();
    ctx.fillStyle = 'rgba(77, 166, 255, 0.16)';
    ctx.strokeStyle = '#4DA6FF';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  }
}
