import type { MapId } from './map';
import type { GrenadeType, TeamSide } from './replay';

export type WaypointAction = 'hold' | 'throw' | 'plant' | 'peek';

export interface StratKeyframe {
  t: number; // arrival time in seconds from 0
  x: number; // world X
  y: number; // world Y
  z: number; // world Z
  /** Optional manual look angle in degrees; if omitted, auto-aligns along movement tangent */
  yaw?: number;
  /** Stationary pause / angle-hold duration (seconds) at this waypoint before departing to next waypoint */
  holdSec?: number;
  /** Silent Shift-walk (~130 u/s) on the segment arriving at this waypoint */
  walk?: boolean;
  /** Optional tactical stance label shown during holdSec */
  action?: WaypointAction;
  /** Optional ID of StratUtility thrown from this waypoint */
  linkedUtilityId?: string;
}

export interface StratLoadout {
  primary?: string;
  secondary?: string;
  armor?: 'none' | 'kevlar' | 'helmet';
  hasC4?: boolean;
  hasKit?: boolean;
  /** Carried grenades (max 4, max 2 flash, max 1 smoke/molotov/incendiary/he/decoy) */
  utilities?: GrenadeType[];
}

export interface StratActor {
  id: string;
  side: TeamSide;
  slot: number; // 1..5
  label: string;
  keyframes: StratKeyframe[];
  /** Optional weapon & utility loadout displayed on roster, timeline and canvas */
  loadout?: StratLoadout;
  /** Only measured tracks use a bounded lifetime. Ordinary routes hold the final position. */
  recording?: {
    from: number;
    until?: number;
    reason?: 'kill' | 'hp' | 'track-end';
    gaps?: [number, number][];
  };
}

export interface StratUtility {
  id: string;
  type: GrenadeType;
  actorId: string;
  tThrow: number;
  flightSec: number;
  durationSec: number;
  from: [number, number, number];
  to: [number, number, number];
  label: string;
  /** Optional aim-point metadata so animated utilities can carry lineup instructions directly */
  throwType?: ThrowTechnique;
  note?: string;
  imageUrl?: string;
  /** Sampled flight in round-relative seconds. Missing paths are only a projection. */
  samples?: [number, number, number, number][];
  evidence?: 'sampled' | 'endpoints' | 'possible-drop';
}

export type ReviewSide = TeamSide | 'both';
export interface ReviewMoment {
  id: string;
  at: number;
  kind: 'opening' | 'contact' | 'kill' | 'utility' | 'plant' | 'defuse' | 'explosion' | 'end' | 'legacy';
  title: string;
  fact: string;
  opponent: string;
  context?: string;
  hypothesis?: string;
  prompt: string;
  /** Author's interpretation and call. Never presented as recorded team comms. */
  reading?: string;
  call?: string;
  victim?: string;
  killer?: string;
  support?: { actor: string; distance: number };
  trade?: { actor: string; delay: number };
  position?: [number, number, number];
}

export interface RoundReview {
  version: 1;
  source: 'replay' | 'legacy-pair';
  round: number;
  tickRate?: number;
  freezeTick?: number;
  sourceDigest?: string;
  sourceName: string;
  simulation?: boolean;
  sourceUrl?: string;
  pairIds?: [string, string];
  score?: [number, number];
  economy?: { ctEquip: number; tEquip: number };
  winner?: TeamSide;
  opponents: StratActor[];
  opposingUtilities: StratUtility[];
  moments: ReviewMoment[];
  caveats: string[];
  roles?: Record<string, string>;
}

export type ThrowTechnique = 'stand' | 'jumpthrow' | 'run_jumpthrow' | 'w_jumpthrow' | 'right_click' | 'both_click';

export interface StratLineup {
  id: string;
  type: GrenadeType;
  title: string;
  throwType: ThrowTechnique;
  from: [number, number, number];
  to: [number, number, number];
  note: string;
  /** Optional aiming reference image URL or compressed data URL */
  imageUrl?: string;
}

export interface StratPhase {
  id: string;
  title: string;
  start: number;
  end: number;
  note: string;
}

export type StratDrawing =
  | {
      id: string;
      kind: 'pen' | 'arrow' | 'dashed';
      color: string;
      width: number;
      points: [number, number][]; // world coordinates [x, y]
      floor?: 'upper' | 'lower';
    }
  | {
      id: string;
      kind: 'zone';
      color: string;
      points: [number, number][]; // polygon world [x, y]
      label?: string;
      floor?: 'upper' | 'lower';
    }
  | {
      id: string;
      kind: 'text';
      color: string;
      x: number;
      y: number;
      text: string;
      floor?: 'upper' | 'lower';
    };

export interface StratDocument {
  version: 1;
  id: string;
  title: string;
  map: MapId;
  side: TeamSide;
  duration: number;
  description?: string;
  phases: StratPhase[];
  actors: StratActor[];
  utilities: StratUtility[];
  lineups: StratLineup[];
  drawings: StratDrawing[];
  review?: RoundReview;
  /** Independent practice copy. No historical deaths or future outcomes apply. */
  practice?: { sourceId: string; at: number; round: number; prompt?: string };
}

export type StratTool =
  | 'select'
  | 'waypoint'
  | 'pen'
  | 'arrow'
  | 'dashed'
  | 'zone'
  | 'text'
  | 'utility'
  | 'lineup'
  | 'eraser';
