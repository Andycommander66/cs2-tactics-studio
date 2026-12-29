import type { StratActor, StratDocument, StratKeyframe } from '../types/strat';
import type { TeamSide } from '../types/replay';
import { CS_MAPS } from '../data/maps';
import { getEntityFloor, worldToRadar } from './CoordMapper';

export function isLegacyRound(doc: StratDocument) {
  return !doc.review && /^v3-round-[a-z0-9]+-(ct|t)-[pehr]-\d+$/.test(doc.id) &&
    / R\d+ · /.test(doc.description ?? '') && doc.actors.length === 5;
}

export function legacyActor(actor: StratActor, end: number): StratActor {
  const last = actor.keyframes.at(-1);
  const until = last && last.t + 0.3 < end ? last.t + 1 / 16 : undefined;
  return { ...actor, recording: {
    from: actor.keyframes[0]?.t ?? 0, until, reason: until !== undefined ? 'track-end' : undefined,
  } };
}

const legacyCache = new WeakMap<StratDocument, StratActor[]>();
export function boardActors(doc: StratDocument) {
  if (doc.review) return [...doc.actors, ...doc.review.opponents];
  if (!isLegacyRound(doc)) return doc.actors;
  let tracks = legacyCache.get(doc);
  if (!tracks) {
    tracks = doc.actors.map(a => legacyActor(a, doc.duration));
    legacyCache.set(doc, tracks);
  }
  return tracks;
}

export function visibleAt(actor: StratActor, t: number): boolean {
  const rec = actor.recording;
  if (!rec) return true;
  return t >= rec.from && (rec.until === undefined || t < rec.until) &&
    !rec.gaps?.some(([a, b]) => t > a && t < b);
}

export function segmentAt(keys: StratKeyframe[], t: number) {
  let lo = 0, hi = keys.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (keys[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function interpolateKey(a: StratKeyframe, b: StratKeyframe, t: number) {
  const k = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
  const yaw = a.yaw ?? b.yaw ?? 0;
  return {
    x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k,
    yaw: yaw + (((b.yaw ?? yaw) - yaw + 540) % 360 - 180) * k,
  };
}

// Recorded tracks must never be reconstructed with the manual route planner.
export function measuredPosition(actor: StratActor, t: number) {
  const keys = actor.keyframes;
  if (!keys.length || !visibleAt(actor, t)) return null;
  const i = segmentAt(keys, t);
  return interpolateKey(keys[i], keys[i + 1] ?? keys[i], t);
}

export function trainingActors(doc: StratDocument, t: number, side: TeamSide | 'both') {
  return boardActors(doc).flatMap(actor => {
    const pos = measuredPosition(actor, t);
    if (!pos || (side !== 'both' && actor.side !== side)) return [];
    const { id, label, slot } = actor;
    return [{ id, label, slot, side: actor.side, keyframes: [{ ...pos, t: 0 }] }];
  });
}

export function zoneAt(map: StratDocument['map'], position: Pick<StratKeyframe, 'x' | 'y' | 'z'>, en = false) {
  const meta = CS_MAPS[map];
  const [x, y] = worldToRadar(position.x, position.y, meta);
  const floor = getEntityFloor(position.z, meta);
  let best = 102;
  let label = en ? 'between callouts' : '报点边界';
  for (const spot of meta.callouts) {
    if (spot.floor && spot.floor !== floor) continue;
    const distance = Math.hypot(spot.rx - x, spot.ry - y);
    if (distance < best) {
      label = (en ? spot.en : spot.zh) + (distance > 54 ? (en ? ' area' : '附近') : '');
      best = distance;
    }
  }
  return label;
}

export function distribution(map: StratDocument['map'], actors: StratActor[], time: number, en: boolean) {
  const areas = new Map<string, number>();
  for (const actor of actors) {
    const pos = measuredPosition(actor, time);
    if (!pos) continue;
    const area = zoneAt(map, pos, en);
    areas.set(area, (areas.get(area) || 0) + 1);
  }
  return [...areas].map(([name, n]) => en ? n + ' ' + name : n + ' 人在' + name).join(en ? ', ' : '，') ||
    (en ? 'No live tracks at this time' : '此刻没有可用的存活轨迹');
}
