import type { CsMapMeta } from '../../types/map';
import type {
  CompactFrame,
  CompactPlayerFrame,
  ReplayEvent,
  ReplayRound,
  TeamSide,
} from '../../types/replay';

export interface SimWaypoint {
  t: number; // seconds from round freeze_end
  rx: number;
  ry: number;
  z?: number;
  yaw?: number;
  weapon?: string;
  scoped?: boolean;
  hasC4?: boolean;
  planting?: boolean;
  defusing?: boolean;
}

export interface SimActorSpec {
  id: number;
  side: TeamSide;
  weapon?: string;
  waypoints: SimWaypoint[];
  initialHp?: number;
  armor?: number;
  helmet?: 0 | 1;
  kit?: 0 | 1;
  money?: number;
  utilMask?: number;
  deathTime?: number;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type SimEventInput = DistributiveOmit<
  ReplayEvent,
  'tick' | 'throwTick' | 'detonateTick' | 'expireTick'
> & {
  sec: number;
  endSec?: number;
  detSec?: number;
  pathSec?: [number, number, number, number][];
};

export function buildSimulatedRound(
  map: CsMapMeta,
  cfg: {
    number: number;
    score: [number, number];
    winner: TeamSide;
    reason: ReplayRound['reason'];
    durationSec: number;
    ctEquip: number;
    tEquip: number;
    actors: SimActorSpec[];
    events: SimEventInput[];
  }
): ReplayRound {
  const tickRate = 64;
  const stepTicks = 4;
  const startTick = (cfg.number - 1) * 5000 + 100;
  const freezeEndTick = startTick + 192; // 3s freeze preview
  const endTick = freezeEndTick + Math.round(cfg.durationSec * tickRate);

  const toWorld = (rx: number, ry: number): [number, number] => [
    Math.round((rx * map.scale + map.pos_x) * 10) / 10,
    Math.round((map.pos_y - ry * map.scale) * 10) / 10,
  ];

  // Track HP reductions from kill/hurt events
  const deathByPlayer = new Map<number, number>();
  for (const ev of cfg.events) {
    if (ev.type === 'kill') {
      deathByPlayer.set(ev.victimId, ev.sec);
    }
  }
  for (const a of cfg.actors) {
    if (a.deathTime !== undefined && !deathByPlayer.has(a.id)) {
      deathByPlayer.set(a.id, a.deathTime);
    }
  }

  const frames: CompactFrame[] = [];
  for (let tick = startTick; tick <= endTick; tick += stepTicks) {
    const sec = Math.max(0, (tick - freezeEndTick) / tickRate);
    const pfList: CompactPlayerFrame[] = [];

    for (const actor of cfg.actors) {
      const wps = actor.waypoints;
      let wp0 = wps[0];
      let wp1 = wps[0];
      let alpha = 0;

      for (let i = 0; i < wps.length - 1; i++) {
        if (sec >= wps[i].t && sec <= wps[i + 1].t) {
          wp0 = wps[i];
          wp1 = wps[i + 1];
          alpha = (sec - wp0.t) / Math.max(0.01, wp1.t - wp0.t);
          break;
        }
        if (sec > wps[i + 1].t) {
          wp0 = wps[i + 1];
          wp1 = wps[i + 1];
          alpha = 0;
        }
      }

      const deadAt = deathByPlayer.get(actor.id);
      const alive = deadAt === undefined ? true : sec < deadAt;
      const t = alive ? alpha : 0;

      const rx = wp0.rx + (wp1.rx - wp0.rx) * t;
      const ry = wp0.ry + (wp1.ry - wp0.ry) * t;
      const [wx, wy] = toWorld(rx, ry);
      const wz = (wp0.z ?? 0) + ((wp1.z ?? 0) - (wp0.z ?? 0)) * t;

      let yaw = wp0.yaw ?? 0;
      if (wp0.yaw === undefined && Math.hypot(wp1.rx - wp0.rx, wp1.ry - wp0.ry) > 2) {
        const [wx1, wy1] = toWorld(wp1.rx, wp1.ry);
        const [wx0, wy0] = toWorld(wp0.rx, wp0.ry);
        yaw = (Math.atan2(wy1 - wy0, wx1 - wx0) * 180) / Math.PI;
      } else if (wp0.yaw !== undefined && wp1.yaw !== undefined) {
        const diff = ((wp1.yaw - wp0.yaw + 540) % 360) - 180;
        yaw = wp0.yaw + diff * t;
      }

      // Compute blind alpha from nearby blind events
      let flashAlpha = 0;
      for (const ev of cfg.events) {
        if (ev.type === 'blind' && ev.victimId === actor.id && sec >= ev.sec) {
          const dt = sec - ev.sec;
          if (dt < ev.duration) {
            flashAlpha = Math.max(flashAlpha, 1 - dt / ev.duration);
          }
        }
      }

      const hp = alive ? (actor.initialHp ?? 100) : 0;
      let flags = 0;
      if (alive) flags |= 1;
      if (wp0.scoped) flags |= 2;
      if (wp0.hasC4) flags |= 8;
      if (wp0.planting) flags |= 16;
      if (wp0.defusing) flags |= 32;

      const wep = wp0.weapon || actor.weapon || (actor.side === 'CT' ? 'm4a1_silencer' : 'ak47');
      const primaryWep = actor.weapon || wep;
      pfList.push([
        actor.id,
        wx,
        wy,
        Math.round(wz),
        Math.round(yaw * 10) / 10,
        hp,
        actor.armor ?? 100,
        actor.helmet ?? 1,
        actor.kit ?? (actor.side === 'CT' ? 1 : 0),
        wep,
        Math.round(flashAlpha * 100) / 100,
        flags,
        actor.money ?? 4200,
        actor.utilMask ?? 15,
        primaryWep,
        actor.side === 'CT' ? 4650 : 4900,
      ]);
    }
    frames.push([tick, pfList]);
  }

  const events: ReplayEvent[] = cfg.events.map((ev: any) => {
    const tick = freezeEndTick + Math.round(ev.sec * tickRate);
    if (ev.type === 'grenade') {
      const resolvedPath = Array.isArray(ev.pathSec)
        ? ev.pathSec.map((pt: [number, number, number, number]) => [
            freezeEndTick + Math.round(pt[0] * tickRate),
            pt[1],
            pt[2],
            pt[3],
          ])
        : ev.path;
      return {
        ...ev,
        path: resolvedPath,
        throwTick: tick,
        detonateTick: freezeEndTick + Math.round((ev.detSec ?? ev.sec + 1.8) * tickRate),
        expireTick: freezeEndTick + Math.round((ev.endSec ?? ev.sec + 19.8) * tickRate),
      } as ReplayEvent;
    }
    return { ...ev, tick } as ReplayEvent;
  });

  // Ensure every event has world coords if specified via helper
  return {
    number: cfg.number,
    score: cfg.score,
    winner: cfg.winner,
    reason: cfg.reason,
    startTick,
    freezeEndTick,
    endTick,
    economy: { ctEquip: cfg.ctEquip, tEquip: cfg.tEquip },
    frames,
    events,
  };
}

export function rxToWorld(map: CsMapMeta, rx: number, ry: number, z = 0): [number, number, number] {
  return [
    Math.round((rx * map.scale + map.pos_x) * 10) / 10,
    Math.round((map.pos_y - ry * map.scale) * 10) / 10,
    z,
  ];
}
