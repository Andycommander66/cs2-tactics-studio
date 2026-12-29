import type { MapId } from './map';

export type TeamSide = 'CT' | 'T';

export type GrenadeType = 'smoke' | 'flash' | 'molotov' | 'incendiary' | 'he' | 'decoy';

export interface ReplayPlayerMeta {
  id: number; // slot 0..9 or entity/steam index
  name: string;
  steamId?: string;
  slot: number; // 1..5 within team
  initialSide: TeamSide;
}

/**
 * Compact per-player state inside a sampled frame.
 * Ordered tuple for minimal JSON size:
 * [playerId, x, y, z, yaw, hp, armor, hasHelmet, hasKit, weaponId, flashAlpha, flags, money, utilMask, primaryWeapon?, equipValue?]
 * flags bitmask: 1=alive, 2=scoped, 4=ducking, 8=hasC4, 16=planting, 32=defusing, 64=reloading, 128=isCT, 256=hasExplicitTeam, 512=walking
 * utilMask bitmask: 1=smoke, 2=flash1, 4=flash2, 8=molotov/inc, 16=he, 32=decoy
 */
export type CompactPlayerFrame = [
  playerId: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  hp: number,
  armor: number,
  hasHelmet: 0 | 1,
  hasKit: 0 | 1,
  weaponId: string,
  flashAlpha: number, // 0..1
  flags: number,
  money: number,
  utilMask: number,
  primaryWeapon?: string,
  equipValue?: number,
];

export type CompactFrame = [tick: number, players: CompactPlayerFrame[]];

export type ReplayEvent =
  | {
      type: 'kill';
      tick: number;
      attackerId: number;
      victimId: number;
      assisterId?: number;
      attackerSide?: TeamSide;
      victimSide?: TeamSide;
      weapon: string;
      headshot?: boolean;
      wallbang?: boolean;
      throughSmoke?: boolean;
      noScope?: boolean;
      blindKill?: boolean;
      flashAssist?: boolean;
      ax?: number;
      ay?: number;
      az?: number;
      vx: number;
      vy: number;
      vz: number;
    }
  | {
      type: 'shot';
      tick: number;
      playerId: number;
      weapon: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
    }
  | {
      type: 'hurt';
      tick: number;
      attackerId?: number;
      victimId: number;
      damage: number;
      vx: number;
      vy: number;
      vz: number;
    }
  | {
      type:
        | 'bomb_plant_start'
        | 'bomb_plant_abort'
        | 'bomb_planted'
        | 'bomb_defuse_start'
        | 'bomb_defuse_abort'
        | 'bomb_defused'
        | 'bomb_exploded'
        | 'bomb_dropped'
        | 'bomb_pickup';
      tick: number;
      playerId?: number;
      site?: 'A' | 'B';
      hasKit?: boolean;
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'grenade';
      id: string;
      grenadeType: GrenadeType;
      throwerId: number;
      throwerSide: TeamSide;
      throwTick: number;
      detonateTick: number;
      expireTick: number;
      from: [number, number, number];
      to: [number, number, number];
      /** Optional sampled trajectory points: [tick, x, y, z] */
      path?: [number, number, number, number][];
      /** Optional wall-bounce world positions along trajectory */
      bounces?: [number, number, number][];
      /** Tick when inferno was extinguished early (e.g., smoke-extinguish) */
      extinguishedTick?: number;
    }
  | {
      type: 'blind';
      tick: number;
      attackerId: number;
      victimId: number;
      duration: number; // seconds
    };

export interface ReplayRound {
  number: number;
  score: [ct: number, t: number];
  winner: TeamSide;
  reason: 'elimination' | 'bomb_exploded' | 'bomb_defused' | 'time';
  startTick: number;
  freezeEndTick: number;
  /** End event before the optional replay post-roll. */
  roundEndTick?: number;
  endTick: number;
  economy: {
    ctEquip: number;
    tEquip: number;
  };
  frames: CompactFrame[];
  events: ReplayEvent[];
}

export interface ReplayDemo {
  version: 1;
  id: string;
  title: string;
  source?: string;
  meta: {
    map: MapId;
    tickRate: number;
    sampleRate: number;
    teams: {
      ct: string;
      t: string;
    };
    players: ReplayPlayerMeta[];
  };
  rounds: ReplayRound[];
}
