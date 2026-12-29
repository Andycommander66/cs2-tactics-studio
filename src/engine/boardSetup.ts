import type { MapId } from '../types/map';
import type { TeamSide } from '../types/replay';
import type { StratActor, StratDocument } from '../types/strat';
import { CS_MAPS } from '../data/maps';
import { SPAWN_POINTS } from '../data/spawnPoints';
import { MAP_FORMATIONS } from '../data/formations';

export type Deployment = 'spawn' | 'both' | 'empty' | 'formation';

export interface BoardSetup {
  side?: TeamSide;
  deployment?: Deployment;
  title?: string;
  actors?: StratActor[];
  practice?: StratDocument['practice'];
}

export function spawnActor(map: MapId, side: TeamSide, slot: number): StratActor {
  const [x, y, z, yaw] = SPAWN_POINTS[map][side][slot - 1];
  return { id: side.toLowerCase() + slot, side, slot, label: side + ' ' + slot, keyframes: [{ t: 0, x, y, z, yaw }] };
}

export function deploymentActors(map: MapId, side: TeamSide, deployment: Deployment): StratActor[] {
  if (deployment === 'empty') return [];
  if (deployment === 'formation') {
    const preset = MAP_FORMATIONS[map].find(p => p.side === side);
    if (preset) return structuredClone(preset.actors);
  }
  const five = (team: TeamSide) => [1, 2, 3, 4, 5].map(slot => spawnActor(map, team, slot));
  return deployment === 'both' ? [...five(side), ...five(side === 'CT' ? 'T' : 'CT')] : five(side);
}

export function boardId(prefix: string) {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

export function newBoard(map: MapId, setup: BoardSetup = {}): StratDocument {
  const side = setup.side ?? 'T';
  return {
    version: 1, id: boardId('custom-' + map), map, side, duration: 24,
    title: setup.title?.trim() || CS_MAPS[map].name + ' · ' + side + ' 新战术',
    actors: setup.actors ?? deploymentActors(map, side, setup.deployment ?? 'spawn'),
    phases: [], utilities: [], drawings: [], lineups: [],
    ...(setup.practice ? { practice: setup.practice } : {}),
  };
}
