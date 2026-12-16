export type MapId =
  | 'de_mirage'
  | 'de_inferno'
  | 'de_dust2'
  | 'de_ancient'
  | 'de_nuke'
  | 'de_anubis'
  | 'de_train'
  | 'de_overpass'
  | 'de_vertigo';

export type HeatmapMode = 'off' | 'kills' | 'positions' | 'utility';

export type MapRenderStyle = 'official' | 'vector';
export type NukeFloorMode = 'split' | 'overlay' | 'upper' | 'lower';
export type CalloutLang = 'bilingual' | 'en' | 'zh' | 'off';

export interface MapCallout {
  id: string;
  en: string;
  zh: string;
  /** Normalized radar pixel X in 0..1024 space */
  rx: number;
  /** Normalized radar pixel Y in 0..1024 space */
  ry: number;
  floor?: 'upper' | 'lower';
  kind?: 'site' | 'spawn' | 'major' | 'minor';
}

export interface MapSiteMarker {
  label: 'A' | 'B';
  rx: number;
  ry: number;
  floor?: 'upper' | 'lower';
  radius?: number;
  /** Exact calibrated Valve bombsite bounds [minX, minY, maxX, maxY] in 1024px radar space */
  box?: [number, number, number, number];
}

export interface CsMapMeta {
  id: MapId;
  name: string;
  zhName: string;
  pos_x: number;
  pos_y: number;
  scale: number;
  /** Official radar image width/height (typically 1024) */
  size: number;
  icon?: string;
  officialRadar: string;
  vectorRadar: string;
  hasLower?: boolean;
  officialLowerRadar?: string;
  vectorLowerRadar?: string;
  /** Z threshold below which a player/entity is on the lower level (e.g., Nuke: -495) */
  lowerMaxZ?: number;
  sites: MapSiteMarker[];
  callouts: MapCallout[];
}
