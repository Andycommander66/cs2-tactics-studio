import type { MapId } from './map';
import type { GrenadeType, TeamSide } from './replay';

export interface StratKeyframe {
  t: number; // seconds from 0
  x: number; // world X
  y: number; // world Y
  z: number; // world Z
  /** Optional manual look angle in degrees; if omitted, auto-aligns along movement tangent */
  yaw?: number;
}

export interface StratActor {
  id: string;
  side: TeamSide;
  slot: number; // 1..5
  label: string;
  keyframes: StratKeyframe[];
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
