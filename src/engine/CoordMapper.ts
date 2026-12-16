import type { CsMapMeta, NukeFloorMode } from '../types/map';

export interface PanelTransform {
  floor: 'upper' | 'lower';
  offsetX: number;
  offsetY: number;
  size: number; // radar size in stage-world space (typically 1024)
}

/**
 * Converts Source 2 world coordinates <-> 1024x1024 radar image pixel coordinates.
 */
export function worldToRadar(x: number, y: number, map: CsMapMeta): [number, number] {
  const rx = (x - map.pos_x) / map.scale;
  const ry = (map.pos_y - y) / map.scale;
  return [rx, ry];
}

export function radarToWorld(rx: number, ry: number, map: CsMapMeta): [number, number] {
  const x = rx * map.scale + map.pos_x;
  const y = map.pos_y - ry * map.scale;
  return [x, y];
}

/**
 * Determines whether a Z coordinate belongs to upper or lower level on multi-level maps.
 */
export function getEntityFloor(z: number, map: CsMapMeta): 'upper' | 'lower' {
  if (!map.hasLower || map.lowerMaxZ === undefined) return 'upper';
  return z < map.lowerMaxZ ? 'lower' : 'upper';
}

/**
 * Converts Source 2 eye yaw (degrees, CCW from +X) into Canvas 2D angle (radians, CW from +X).
 */
export function yawToCanvasRad(yawDeg: number): number {
  return (-yawDeg * Math.PI) / 180;
}

/**
 * Computes stage-space bounds and floor panel layout for single or split multi-level views.
 */
export function getStageLayout(
  map: CsMapMeta,
  floorMode: NukeFloorMode
): { stageWidth: number; stageHeight: number; panels: PanelTransform[] } {
  const S = map.size;
  if (map.hasLower && floorMode === 'split') {
    const gap = 36;
    return {
      stageWidth: S * 2 + gap,
      stageHeight: S,
      panels: [
        { floor: 'upper', offsetX: 0, offsetY: 0, size: S },
        { floor: 'lower', offsetX: S + gap, offsetY: 0, size: S },
      ],
    };
  }
  const singleFloor: 'upper' | 'lower' =
    map.hasLower && floorMode === 'lower' ? 'lower' : 'upper';
  return {
    stageWidth: S,
    stageHeight: S,
    panels: [{ floor: singleFloor, offsetX: 0, offsetY: 0, size: S }],
  };
}

/**
 * Converts world coordinates into stage-space coordinates for rendering & hit-testing.
 */
export function worldToStage(
  x: number,
  y: number,
  z: number,
  map: CsMapMeta,
  floorMode: NukeFloorMode
): { sx: number; sy: number; floor: 'upper' | 'lower'; visible: boolean; dimmed: boolean } {
  const [rx, ry] = worldToRadar(x, y, map);
  const floor = getEntityFloor(z, map);

  if (!map.hasLower) {
    return { sx: rx, sy: ry, floor: 'upper', visible: true, dimmed: false };
  }

  if (floorMode === 'split') {
    const offsetX = floor === 'lower' ? map.size + 36 : 0;
    return { sx: rx + offsetX, sy: ry, floor, visible: true, dimmed: false };
  }

  if (floorMode === 'overlay') {
    return { sx: rx, sy: ry, floor, visible: true, dimmed: floor === 'lower' };
  }

  if (floorMode === 'upper') {
    return { sx: rx, sy: ry, floor, visible: true, dimmed: floor === 'lower' };
  }

  return { sx: rx, sy: ry, floor, visible: true, dimmed: floor === 'upper' };
}

/**
 * Inverse transform: stage-space (sx, sy) -> world (x, y, z) on the clicked panel.
 */
export function stageToWorld(
  sx: number,
  sy: number,
  map: CsMapMeta,
  floorMode: NukeFloorMode
): { x: number; y: number; z: number; floor: 'upper' | 'lower' } {
  let floor: 'upper' | 'lower' = 'upper';
  let rx = sx;
  const ry = sy;

  if (map.hasLower) {
    if (floorMode === 'split') {
      if (sx > map.size + 18) {
        floor = 'lower';
        rx = sx - (map.size + 36);
      }
    } else if (floorMode === 'lower') {
      floor = 'lower';
    }
  }

  const [x, y] = radarToWorld(rx, ry, map);
  const z =
    floor === 'lower' && map.lowerMaxZ !== undefined
      ? map.lowerMaxZ - 140
      : 0;
  return { x, y, z, floor };
}
