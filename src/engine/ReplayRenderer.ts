import { CS2_ICON_RATIOS } from '../data/cs2IconMeta';
import { CS_MAPS } from '../data/maps';
import type {
  CalloutLang,
  CsMapMeta,
  HeatmapMode,
  MapCallout,
  MapRenderStyle,
  NukeFloorMode,
} from '../types/map';
import type {
  CompactPlayerFrame,
  GrenadeType,
  ReplayDemo,
  ReplayRound,
  TeamSide,
} from '../types/replay';
import type { StratDocument, StratLineup } from '../types/strat';
import {
  resolveCs2WeaponIconKey,
  resolveGrenadeIconKey,
} from '../components/icons/CsIcons';
import {
  getEntityFloor,
  getStageLayout,
  worldToRadar,
  worldToStage,
  yawToCanvasRad,
} from './CoordMapper';
import { getCachedCs2Icon, getCachedRadarImage, getRadarUrl } from './MapAssetCache';
import {
  computeActiveUtilitiesAtTick,
  computeC4StateAtTick,
  computePlayerFlashAlpha,
  resolvePlayerSide,
} from './replayState';
import { computeTacticalMeasurement } from './tacticalMath';
import {
  computePlayerEnvStates,
  getFireSpreadLobes,
  getVolumetricSmokeLobes,
  type SmokeBreakHole,
} from './utilityPhysics';

export interface RenderOptions {
  map: CsMapMeta;
  mapStyle: MapRenderStyle;
  floorMode: NukeFloorMode;
  calloutLang: CalloutLang;
  showFov: boolean;
  showTrails: boolean;
  showHeatmap: boolean;
  heatmapMode?: HeatmapMode;
  showUtilities: boolean;
  showNames: boolean;
  followPlayerId: number | null;
  cameraZoom?: number;
  screenScale?: number;
  hoverStagePos?: [number, number] | null;
}

export interface PlacedCalloutLabel {
  callout: MapCallout;
  text: string;
  x: number;
  y: number;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  fontSize: number;
  alpha: number;
  u: number;
  nudged: boolean;
  isSite: boolean;
  isTSpawn: boolean;
  isCTSpawn: boolean;
  isMinor: boolean;
  isHovered: boolean;
}

export function formatCalloutText(c: MapCallout, lang: CalloutLang): string {
  if (lang === 'off') return '';
  if (lang === 'zh') return c.zh;
  if (lang === 'en') return c.en;

  if (c.id === 't_spawn') return 'T Spawn · 匪家';
  if (c.id === 'ct_spawn') return 'CT Spawn · 警家';
  if (c.zh.trim().toLowerCase() === c.en.trim().toLowerCase()) return c.zh;

  if (c.zh.includes('/')) {
    const parts = c.zh.split('/').map((s) => s.trim()).filter(Boolean);
    const hasEnMatch = parts.some((p) => p.toLowerCase() === c.en.trim().toLowerCase());
    if (hasEnMatch) {
      return parts.join(' · ');
    }
  }

  return c.kind === 'minor' ? `${c.zh} · ${c.en}` : `${c.en} · ${c.zh}`;
}

function estimateLabelWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) {
    width += ch.charCodeAt(0) > 127 ? fontSize * 1.02 : fontSize * 0.62;
  }
  return width;
}

export function layoutCalloutLabels(
  callouts: MapCallout[],
  opts: {
    hasLower?: boolean;
    floorMode: NukeFloorMode;
    panelFloor: 'upper' | 'lower';
    calloutLang: CalloutLang;
    zoom?: number;
    screenScale?: number;
    hoverLocalPos?: [number, number] | null;
    measureWidth?: (text: string, fontSize: number, bold: boolean) => number;
  }
): PlacedCalloutLabel[] {
  const { hasLower, floorMode, panelFloor, calloutLang, hoverLocalPos, measureWidth } = opts;
  if (calloutLang === 'off') return [];

  const effectiveScale = Math.max(0.12, opts.screenScale ?? 0.68 * Math.max(0.65, opts.zoom ?? 1));
  const hideMajors = effectiveScale < 0.28;
  const minorAlpha = effectiveScale >= 0.78 ? Math.min(1, (effectiveScale - 0.76) / 0.22) : 0;
  const zoomBoost = Math.max(0.9, Math.min(1.18, Math.pow(effectiveScale / 0.68, 0.15)));
  const uLayout = Math.max(0.16, Math.min(2.2, (11.2 * zoomBoost) / (effectiveScale * 10.6)));

  const eligible: MapCallout[] = [];
  for (const c of callouts) {
    if (hasLower && floorMode !== 'overlay' && c.floor && c.floor !== panelFloor) continue;
    if (hasLower && floorMode === 'overlay' && c.floor === 'lower' && c.kind !== 'site') continue;
    eligible.push(c);
  }

  let hoveredMinorId: string | null = null;
  if (hoverLocalPos) {
    let bestDist = 38;
    for (const c of eligible) {
      if (c.kind !== 'minor') continue;
      const d = Math.hypot(c.rx - hoverLocalPos[0], c.ry - hoverLocalPos[1]);
      if (d <= bestDist) {
        bestDist = d;
        hoveredMinorId = c.id;
      }
    }
  }

  const ordered = [...eligible].sort((a, b) => {
    const prio = (c: MapCallout): number => {
      if (c.kind === 'site' || c.kind === 'spawn') return 0;
      if (c.id === hoveredMinorId) return 1;
      if (c.kind === 'major' || !c.kind) return 2;
      return 3;
    };
    return prio(a) - prio(b);
  });

  const placed: PlacedCalloutLabel[] = [];
  const placedBoxes: [number, number, number, number][] = [];
  const pad = 2.5 * uLayout;
  const offsets: [number, number][] = [
    [0, 0],
    [0, -11 * uLayout],
    [0, 11 * uLayout],
    [12 * uLayout, 0],
    [-12 * uLayout, 0],
  ];
  const siteOffsets: [number, number][] = [
    [0, 0],
    [0, -14 * uLayout],
    [0, 14 * uLayout],
    [0, -24 * uLayout],
    [0, 24 * uLayout],
  ];

  const overlaps = (bx: number, by: number, bw: number, bh: number): boolean => {
    for (const [x1, y1, x2, y2] of placedBoxes) {
      if (bx - pad < x2 && bx + bw + pad > x1 && by - pad < y2 && by + bh + pad > y1) {
        return true;
      }
    }
    return false;
  };

  for (const c of ordered) {
    const isSite = c.kind === 'site';
    const isSpawn = c.kind === 'spawn';
    const isMinor = c.kind === 'minor';
    const isHovered = c.id === hoveredMinorId;
    const isTSpawn = isSpawn && (c.id === 't_spawn' || c.en.toLowerCase().startsWith('t '));
    const isCTSpawn = isSpawn && !isTSpawn;

    if (isMinor && !isHovered && minorAlpha <= 0) continue;
    if (hideMajors && !isSite && !isSpawn && !isHovered) continue;

    const text = formatCalloutText(c, calloutLang);
    if (!text) continue;

    const baseFont = isSite ? 12.2 : isSpawn ? 11.2 : isMinor ? 9.6 : 10.6;
    const baseScreenPx = isSite ? 12.6 : isSpawn ? 11.6 : isMinor ? 10.2 : 11.0;
    const targetScreenPx = baseScreenPx * zoomBoost;
    const u = Math.max(0.16, Math.min(2.2, (targetScreenPx / effectiveScale) / baseFont));
    const fontSize = baseFont * u;
    const textW = measureWidth
      ? measureWidth(text, fontSize, isSite || isSpawn)
      : estimateLabelWidth(text, fontSize);
    const padX = (isMinor ? 4.5 : 5.5) * u;
    const boxW = textW + padX * 2;
    const boxH = (isSite ? 17.5 : isMinor ? 14 : 16) * u;

    const candidateOffsets = isSite || isSpawn ? siteOffsets : offsets;
    let chosen: [number, number] | null = null;
    for (const [ox, oy] of candidateOffsets) {
      const bx = c.rx + ox - boxW / 2;
      const by = c.ry + oy - boxH / 2;
      if (!overlaps(bx, by, boxW, boxH)) {
        chosen = [ox, oy];
        break;
      }
    }

    if (!chosen) {
      if (isSite || isSpawn) chosen = [0, 0];
      else continue;
    }

    const x = c.rx + chosen[0];
    const y = c.ry + chosen[1];
    const boxX = x - boxW / 2;
    const boxY = y - boxH / 2;
    placedBoxes.push([boxX, boxY, boxX + boxW, boxY + boxH]);

    placed.push({
      callout: c,
      text,
      x,
      y,
      boxX,
      boxY,
      boxW,
      boxH,
      fontSize,
      alpha: isMinor && !isHovered ? minorAlpha : 1,
      u,
      nudged: Math.hypot(chosen[0], chosen[1]) > 3 * u,
      isSite,
      isTSpawn,
      isCTSpawn,
      isMinor,
      isHovered,
    });
  }

  return placed;
}

export interface InterpolatedPlayer {
  id: number;
  name: string;
  slot: number;
  side: TeamSide;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasKit: boolean;
  weapon: string;
  primaryWeapon?: string;
  equipValue?: number;
  flashAlpha: number;
  flags: number;
  money: number;
  utilMask: number;
  alive: boolean;
  scoped: boolean;
  ducking?: boolean;
  walking?: boolean;
  hasC4: boolean;
  planting: boolean;
  defusing: boolean;
  inSmoke?: boolean;
  inFire?: boolean;
  recentlyHurt?: number;
  isFiring?: boolean;
}

export interface ActiveUtilityState {
  id: string;
  type: GrenadeType;
  side: TeamSide;
  from: [number, number, number];
  to: [number, number, number];
  path?: [number, number, number, number][];
  bounces?: [number, number, number][];
  currentPos: [number, number, number];
  phase: 'flight' | 'active';
  progress: number; // 0..1 within flight or remaining fraction 1..0 when active
  ageSec?: number;
  remainingSec: number;
  totalSec: number;
  label?: string;
  smokeBreaks?: SmokeBreakHole[];
  extinguishedSteam?: number;
}

const iconTintCache = new Map<string, HTMLCanvasElement>();
let smokeScratch: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;

function getSmokeScratchCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  if (!smokeScratch) {
    const canvas = document.createElement('canvas');
    canvas.width = 280;
    canvas.height = 280;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    smokeScratch = { canvas, ctx };
  }
  return smokeScratch;
}

function getTintedCs2Icon(iconKey: string, color: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const img = getCachedCs2Icon(iconKey);
  if (!img) return null;
  const cacheKey = `${iconKey}:${color}`;
  const cached = iconTintCache.get(cacheKey);
  if (cached) return cached;

  const h = 32;
  const ratio = CS2_ICON_RATIOS[iconKey] || img.naturalWidth / Math.max(1, img.naturalHeight) || 1.6;
  const w = Math.max(8, Math.round(h * ratio));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cctx = c.getContext('2d');
  if (!cctx) return null;
  cctx.drawImage(img, 0, 0, w, h);
  cctx.globalCompositeOperation = 'source-in';
  cctx.fillStyle = color;
  cctx.fillRect(0, 0, w, h);

  if (iconTintCache.size > 180) iconTintCache.clear();
  iconTintCache.set(cacheKey, c);
  return c;
}

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function lerpAngleDeg(a: number, b: number, t: number): number {
  const diff = ((b - a + 540) % 360) - 180;
  return a + diff * t;
}

function weaponLabel(raw: string): string {
  const s = raw.replace(/^weapon_/, '').toLowerCase();
  const map: Record<string, string> = {
    ak47: 'AK47',
    m4a1: 'M4A4',
    m4a1_silencer: 'M4A1-S',
    m4a1_silencer_off: 'M4A1-S',
    awp: 'AWP',
    ssg08: 'SCOUT',
    deagle: 'DEAGLE',
    usp_silencer: 'USP',
    glock: 'GLOCK',
    p250: 'P250',
    fiveseven: '5-7',
    tec9: 'TEC9',
    cz75a: 'CZ75',
    galilar: 'GALIL',
    famas: 'FAMAS',
    mp9: 'MP9',
    mac10: 'MAC10',
    ump45: 'UMP',
    mp7: 'MP7',
    p90: 'P90',
    aug: 'AUG',
    sg556: 'SG553',
    xm1014: 'XM',
    mag7: 'MAG7',
    nova: 'NOVA',
    knife: 'KNIFE',
    knife_t: 'KNIFE',
    c4: 'C4',
    smokegrenade: 'SMOKE',
    flashbang: 'FLASH',
    molotov: 'MOLO',
    incgrenade: 'INC',
    hegrenade: 'HE',
    decoy: 'DECOY',
  };
  return map[s] || s.slice(0, 6).toUpperCase();
}

export function interpolateRoundPlayers(
  demo: ReplayDemo,
  round: ReplayRound,
  tick: number
): InterpolatedPlayer[] {
  const frames = round.frames;
  if (!frames.length) return [];

  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid][0] <= tick) lo = mid;
    else hi = mid - 1;
  }

  const f0 = frames[lo];
  const f1 = frames[Math.min(lo + 1, frames.length - 1)];
  const span = Math.max(1, f1[0] - f0[0]);
  const alpha = f1 === f0 ? 0 : Math.min(1, Math.max(0, (tick - f0[0]) / span));

  const f1ById = new Map<number, CompactPlayerFrame>();
  for (const p of f1[1]) f1ById.set(p[0], p);

  const metaById = new Map(demo.meta.players.map((p) => [p.id, p]));

  const result: InterpolatedPlayer[] = [];
  for (const p0 of f0[1]) {
    const p1 = f1ById.get(p0[0]) || p0;
    const meta = metaById.get(p0[0]);
    const side: TeamSide = resolvePlayerSide(p0, meta, round);

    const alive0 = (p0[11] & 1) !== 0;
    const alive1 = (p1[11] & 1) !== 0;
    const alive = alive0 && alive1;
    const t = alive ? alpha : 0;

    const flags = p0[11];
    const baseFlash = p0[10] + (p1[10] - p0[10]) * t;
    const flashAlpha = computePlayerFlashAlpha(
      p0[0],
      baseFlash,
      round.events,
      tick,
      demo.meta.tickRate
    );
    result.push({
      id: p0[0],
      name: meta?.name || `P${p0[0]}`,
      slot: meta?.slot || ((p0[0] - 1) % 5) + 1,
      side,
      x: p0[1] + (p1[1] - p0[1]) * t,
      y: p0[2] + (p1[2] - p0[2]) * t,
      z: p0[3] + (p1[3] - p0[3]) * t,
      yaw: lerpAngleDeg(p0[4], p1[4], t),
      hp: p0[5],
      armor: p0[6],
      hasHelmet: p0[7] === 1,
      hasKit: p0[8] === 1,
      weapon: p0[9],
      primaryWeapon: p0[14] || undefined,
      equipValue: typeof p0[15] === 'number' && p0[15] > 0 ? p0[15] : undefined,
      flashAlpha,
      flags,
      money: p0[12],
      utilMask: p0[13],
      alive,
      scoped: (flags & 2) !== 0,
      ducking: (flags & 4) !== 0,
      walking: (flags & 512) !== 0,
      hasC4: (flags & 8) !== 0,
      planting: (flags & 16) !== 0,
      defusing: (flags & 32) !== 0,
    });
  }

  const map = CS_MAPS[demo.meta.map];
  if (map) {
    const activeUtils = computeActiveUtilitiesAtTick(round, tick, demo.meta.tickRate, map);
    const envStates = computePlayerEnvStates(
      result,
      activeUtils,
      round.events,
      tick,
      demo.meta.tickRate,
      map
    );
    for (const p of result) {
      const env = envStates.get(p.id);
      if (env) {
        p.inSmoke = env.inSmoke;
        p.inFire = env.inFire;
        p.recentlyHurt = env.recentlyHurt;
        p.isFiring = env.isFiring;
      }
    }
  }
  return result;
}

export function drawMapBase(
  ctx: CanvasRenderingContext2D,
  opts: RenderOptions
): void {
  const { map, mapStyle, floorMode, calloutLang } = opts;
  const layout = getStageLayout(map, floorMode);

  for (const panel of layout.panels) {
    ctx.save();
    ctx.translate(panel.offsetX, panel.offsetY);

    // Subtle recessed tactical board backdrop
    const bgGrad = ctx.createRadialGradient(
      panel.size * 0.5,
      panel.size * 0.5,
      panel.size * 0.15,
      panel.size * 0.5,
      panel.size * 0.5,
      panel.size * 0.72
    );
    bgGrad.addColorStop(0, '#0F151E');
    bgGrad.addColorStop(1, '#080B10');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, panel.size, panel.size);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (map.hasLower && floorMode === 'overlay') {
      const lowerImg = getCachedRadarImage(getRadarUrl(map, mapStyle, 'lower'));
      if (lowerImg) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.drawImage(lowerImg, 0, 0, panel.size, panel.size);
        ctx.restore();
      }
      const upperImg = getCachedRadarImage(getRadarUrl(map, mapStyle, 'upper'));
      if (upperImg) {
        ctx.save();
        ctx.globalAlpha = 0.94;
        ctx.drawImage(upperImg, 0, 0, panel.size, panel.size);
        ctx.restore();
      }
    } else {
      const img = getCachedRadarImage(getRadarUrl(map, mapStyle, panel.floor));
      if (img) {
        ctx.drawImage(img, 0, 0, panel.size, panel.size);
      } else {
        ctx.strokeStyle = '#1C2636';
        ctx.lineWidth = 1;
        for (let g = 0; g <= panel.size; g += 64) {
          ctx.beginPath();
          ctx.moveTo(g, 0);
          ctx.lineTo(g, panel.size);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, g);
          ctx.lineTo(panel.size, g);
          ctx.stroke();
        }
      }
    }

    // Tactile bombsite zones & stenciled emblems in Vector mode (matching exact site bounds)
    if (mapStyle === 'vector') {
      for (const site of map.sites) {
        if (map.hasLower && floorMode !== 'overlay' && site.floor && site.floor !== panel.floor) {
          continue;
        }
        ctx.save();
        if (site.box) {
          const [minX, minY, maxX, maxY] = site.box;
          const bw = maxX - minX;
          const bh = maxY - minY;
          const cx = (minX + maxX) / 2;
          const cy = (minY + maxY) / 2;

          ctx.fillStyle = 'rgba(239, 92, 64, 0.09)';
          ctx.fillRect(minX, minY, bw, bh);

          ctx.strokeStyle = 'rgba(249, 115, 22, 0.50)';
          ctx.lineWidth = 1.25;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(minX, minY, bw, bh);
          ctx.setLineDash([]);

          // Precision L-shaped corner brackets
          const cLen = Math.min(12, bw * 0.25, bh * 0.25);
          ctx.strokeStyle = 'rgba(251, 113, 72, 0.94)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(minX, minY + cLen); ctx.lineTo(minX, minY); ctx.lineTo(minX + cLen, minY);
          ctx.moveTo(maxX - cLen, minY); ctx.lineTo(maxX, minY); ctx.lineTo(maxX, minY + cLen);
          ctx.moveTo(maxX, maxY - cLen); ctx.lineTo(maxX, maxY); ctx.lineTo(maxX - cLen, maxY);
          ctx.moveTo(minX + cLen, maxY); ctx.lineTo(minX, maxY); ctx.lineTo(minX, maxY - cLen);
          ctx.stroke();

          ctx.font = '800 22px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(251, 146, 60, 0.52)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(site.label, cx, cy);
        } else {
          const r = site.radius || 54;
          ctx.beginPath();
          ctx.arc(site.rx, site.ry, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 92, 64, 0.09)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.62)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = '800 22px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(251, 146, 60, 0.52)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(site.label, site.rx, site.ry);
        }
        ctx.restore();
      }
    }

    // Zoom-aware, counter-scaled, collision-culled callout labels
    if (calloutLang !== 'off') {
      const hoverLocalPos: [number, number] | null = opts.hoverStagePos
        ? [opts.hoverStagePos[0] - panel.offsetX, opts.hoverStagePos[1] - panel.offsetY]
        : null;
      const inPanel =
        hoverLocalPos &&
        hoverLocalPos[0] >= 0 &&
        hoverLocalPos[0] <= panel.size &&
        hoverLocalPos[1] >= 0 &&
        hoverLocalPos[1] <= panel.size
          ? hoverLocalPos
          : null;

      ctx.save();
      const labels = layoutCalloutLabels(map.callouts, {
        hasLower: map.hasLower,
        floorMode,
        panelFloor: panel.floor,
        calloutLang,
        zoom: opts.cameraZoom ?? 1,
        screenScale: opts.screenScale,
        hoverLocalPos: inPanel,
        measureWidth: (text, fontSize, bold) => {
          ctx.font = `${bold ? 700 : 600} ${fontSize.toFixed(2)}px "Inter", "PingFang SC", "Microsoft YaHei", sans-serif`;
          return ctx.measureText(text).width;
        },
      });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const lbl of labels) {
        const { callout: c, u } = lbl;
        ctx.save();
        ctx.globalAlpha = lbl.alpha;

        // Subtle anchor dot + leader line for micro-callouts or nudged labels
        if (lbl.isMinor || lbl.nudged) {
          if (lbl.nudged) {
            ctx.strokeStyle = lbl.isHovered
              ? 'rgba(251, 191, 36, 0.72)'
              : 'rgba(148, 163, 184, 0.45)';
            ctx.lineWidth = Math.max(0.6, 0.9 * u);
            ctx.beginPath();
            ctx.moveTo(c.rx, c.ry);
            ctx.lineTo(lbl.x, lbl.y);
            ctx.stroke();
          }
          ctx.fillStyle = lbl.isHovered
            ? '#FBBF24'
            : lbl.isSite
              ? '#FB923C'
              : 'rgba(203, 213, 225, 0.85)';
          ctx.beginPath();
          ctx.arc(c.rx, c.ry, 1.8 * u, 0, Math.PI * 2);
          ctx.fill();
        }

        const r = 3 * u;
        // Drop shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.beginPath();
        ctx.roundRect(lbl.boxX + 0.9 * u, lbl.boxY + 1.3 * u, lbl.boxW, lbl.boxH, r);
        ctx.fill();

        ctx.fillStyle = lbl.isSite
          ? 'rgba(56, 18, 14, 0.92)'
          : lbl.isTSpawn
            ? 'rgba(48, 32, 6, 0.92)'
            : lbl.isCTSpawn
              ? 'rgba(12, 30, 56, 0.92)'
              : lbl.isHovered
                ? 'rgba(30, 41, 59, 0.95)'
                : lbl.isMinor
                  ? 'rgba(11, 16, 23, 0.80)'
                  : 'rgba(13, 18, 26, 0.86)';
        ctx.strokeStyle = lbl.isSite
          ? 'rgba(249, 115, 22, 0.80)'
          : lbl.isTSpawn
            ? 'rgba(240, 178, 50, 0.80)'
            : lbl.isCTSpawn
              ? 'rgba(77, 166, 255, 0.72)'
              : lbl.isHovered
                ? 'rgba(251, 191, 36, 0.85)'
                : lbl.isMinor
                  ? 'rgba(71, 90, 118, 0.46)'
                  : 'rgba(65, 84, 112, 0.58)';
        ctx.lineWidth = Math.max(0.55, 0.95 * u);
        ctx.beginPath();
        ctx.roundRect(lbl.boxX, lbl.boxY, lbl.boxW, lbl.boxH, r);
        ctx.fill();
        ctx.stroke();

        ctx.font = `${lbl.isSite || lbl.isTSpawn || lbl.isCTSpawn ? 700 : 600} ${lbl.fontSize.toFixed(2)}px "Inter", "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = lbl.isSite
          ? '#FDBA74'
          : lbl.isTSpawn
            ? '#FCD34D'
            : lbl.isCTSpawn
              ? '#93C5FD'
              : lbl.isHovered
                ? '#FEF08A'
                : lbl.isMinor
                  ? '#CBD5E1'
                  : '#DCE6F4';
        ctx.fillText(lbl.text, lbl.x, lbl.y + 0.4 * u);
        ctx.restore();
      }
      ctx.restore();
    }

    // Subtle inset metallic panel frame
    ctx.strokeStyle = '#2A374C';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, panel.size, panel.size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    ctx.strokeRect(2, 2, panel.size - 4, panel.size - 4);

    if (map.hasLower) {
      const label =
        floorMode === 'overlay'
          ? 'UPPER + LOWER 叠层透视'
          : panel.floor === 'upper'
            ? 'UPPER · 上层'
            : 'LOWER · 下层';
      ctx.fillStyle = 'rgba(11, 14, 19, 0.9)';
      ctx.strokeStyle = '#36465E';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(14, 14, 158, 26, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = panel.floor === 'upper' ? '#93C5FD' : '#FCD34D';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 24, 27);
    }

    ctx.restore();
  }
}

function getUtilColor(type: GrenadeType): string {
  switch (type) {
    case 'smoke':
      return '#CBD5E1';
    case 'flash':
      return '#FACC15';
    case 'he':
      return '#F87171';
    case 'incendiary':
      return '#38BDF8';
    case 'molotov':
      return '#FB923C';
    case 'decoy':
      return '#94A3B8';
  }
}

export function drawUtilityEffect(
  ctx: CanvasRenderingContext2D,
  util: ActiveUtilityState,
  map: CsMapMeta,
  floorMode: NukeFloorMode
): void {
  const fromS = worldToStage(util.from[0], util.from[1], util.from[2], map, floorMode);
  const toS = worldToStage(util.to[0], util.to[1], util.to[2], map, floorMode);
  const curS = worldToStage(
    util.currentPos[0],
    util.currentPos[1],
    util.currentPos[2],
    map,
    floorMode
  );
  const now = performance.now();
  const seed = hashId(util.id);
  const utilColor = getUtilColor(util.type);
  const ageSec = util.ageSec ?? Math.max(0, util.totalSec - util.remainingSec);

  // Build polyline stage points from real path when available
  const stagePath: { sx: number; sy: number; tick?: number }[] = [];
  if (util.path && util.path.length >= 2) {
    for (const pt of util.path) {
      const st = worldToStage(pt[1], pt[2], pt[3], map, floorMode);
      stagePath.push({ sx: st.sx, sy: st.sy, tick: pt[0] });
    }
    const lastSp = stagePath[stagePath.length - 1];
    if (Math.hypot(lastSp.sx - toS.sx, lastSp.sy - toS.sy) > 3) {
      stagePath.push({ sx: toS.sx, sy: toS.sy });
    }
  } else {
    stagePath.push({ sx: fromS.sx, sy: fromS.sy });
    stagePath.push({ sx: toS.sx, sy: toS.sy });
  }

  // Render real trajectory & wall-bounce diamonds during flight and briefly after detonation
  const drawBounceDiamonds = (alpha: number) => {
    if (!util.bounces?.length) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (const b of util.bounces) {
      const bs = worldToStage(b[0], b[1], b[2], map, floorMode);
      if (bs.dimmed) continue;
      ctx.fillStyle = '#0B0E13';
      ctx.strokeStyle = utilColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bs.sx, bs.sy - 3.8);
      ctx.lineTo(bs.sx + 3.8, bs.sy);
      ctx.lineTo(bs.sx, bs.sy + 3.8);
      ctx.lineTo(bs.sx - 3.8, bs.sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  if (util.phase === 'flight') {
    ctx.save();
    if (curS.dimmed) ctx.globalAlpha = 0.35;

    // Preview remaining dashed trajectory from current pos to landing spot
    ctx.strokeStyle = utilColor;
    ctx.globalAlpha *= 0.38;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(curS.sx, curS.sy);
    if (stagePath.length > 2) {
      const curIdx = Math.min(
        stagePath.length - 1,
        Math.max(1, Math.floor(util.progress * (stagePath.length - 1)))
      );
      for (let i = curIdx; i < stagePath.length; i++) {
        ctx.lineTo(stagePath[i].sx, stagePath[i].sy);
      }
    } else {
      ctx.lineTo(toS.sx, toS.sy);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing traversed trajectory up to curS
    const traversedCount = Math.max(
      1,
      Math.floor(util.progress * (stagePath.length - 1))
    );
    ctx.globalAlpha = curS.dimmed ? 0.3 : 0.88;
    ctx.strokeStyle = utilColor;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(stagePath[0].sx, stagePath[0].sy);
    for (let i = 1; i <= traversedCount && i < stagePath.length; i++) {
      ctx.lineTo(stagePath[i].sx, stagePath[i].sy);
    }
    ctx.lineTo(curS.sx, curS.sy);
    ctx.stroke();

    drawBounceDiamonds(curS.dimmed ? 0.3 : 0.9);

    // Landing target cross
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, 5.5, 0, Math.PI * 2);
    ctx.stroke();

    const arcLift = Math.sin(util.progress * Math.PI) * 16;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(curS.sx + 2, curS.sy + 4, 4.8, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rotating official CS2 SVG projectile icon (with procedural canister fallback)
    ctx.save();
    ctx.translate(curS.sx, curS.sy - arcLift);
    ctx.rotate(util.progress * Math.PI * 3.5 + seed * 6);
    const tintedProj = getTintedCs2Icon(resolveGrenadeIconKey(util.type), utilColor);
    if (tintedProj) {
      const hPx = 13;
      const wPx = (tintedProj.width / Math.max(1, tintedProj.height)) * hPx;
      ctx.fillStyle = 'rgba(11, 14, 19, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(wPx, hPx) * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(tintedProj, -wPx / 2, -hPx / 2, wPx, hPx);
    } else {
      ctx.fillStyle = utilColor;
      ctx.strokeStyle = '#0B0E13';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  const alphaScale = curS.dimmed ? 0.35 : 1;
  ctx.save();
  ctx.globalAlpha = alphaScale;

  // Fading trajectory history ribbon after detonation
  const traceKeepSec = util.type === 'he' || util.type === 'flash' ? 2.4 : 3.6;
  if (ageSec < traceKeepSec && Math.hypot(toS.sx - fromS.sx, toS.sy - fromS.sy) > 10) {
    const tFade = (1 - ageSec / traceKeepSec) * 0.38;
    ctx.save();
    ctx.globalAlpha *= tFade;
    ctx.strokeStyle = utilColor;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(stagePath[0].sx, stagePath[0].sy);
    for (let i = 1; i < stagePath.length; i++) {
      ctx.lineTo(stagePath[i].sx, stagePath[i].sy);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    drawBounceDiamonds(tFade * 1.6);
    ctx.restore();
  }

  if (util.type === 'smoke') {
    const worldRadius = 144;
    const baseR = worldRadius / map.scale;
    const bloom = Math.min(1, ageSec / 0.65);
    const fadeOut = util.remainingSec < 1.3 ? Math.max(0.12, util.remainingSec / 1.3) : 1;
    const curR = baseR * (0.42 + 0.58 * bloom);
    const lobes = getVolumetricSmokeLobes(map, util.to, seed);

    // Subtle ground ambient shadow under cloud
    ctx.fillStyle = `rgba(4, 7, 12, ${0.4 * fadeOut})`;
    ctx.beginPath();
    ctx.arc(toS.sx + 2, toS.sy + 3, curR * 1.03, 0, Math.PI * 2);
    ctx.fill();

    // Composite wall-conforming volumetric smoke & carve out HE Smoke-Break ("炸烟") holes
    const scratch = getSmokeScratchCanvas();
    if (scratch) {
      const { canvas: sc, ctx: sctx } = scratch;
      const center = sc.width / 2;
      sctx.clearRect(0, 0, sc.width, sc.height);
      sctx.globalCompositeOperation = 'source-over';

      for (const l of lobes) {
        const driftX = Math.sin(now * 0.0011 + l.phase + seed * 10) * 1.5;
        const driftY = Math.cos(now * 0.0009 + l.phase + seed * 10) * 1.3;
        const px = center + l.dxRadar * (curR / baseR) + driftX;
        const py = center + l.dyRadar * (curR / baseR) + driftY;
        const pr = Math.max(4, l.radiusRadar * (curR / baseR));
        const g = sctx.createRadialGradient(px - pr * 0.25, py - pr * 0.25, pr * 0.08, px, py, pr);
        g.addColorStop(0, `rgba(226, 234, 244, ${0.46 * fadeOut})`);
        g.addColorStop(0.55, `rgba(148, 163, 184, ${0.34 * fadeOut})`);
        g.addColorStop(1, `rgba(51, 65, 85, ${0.06 * fadeOut})`);
        sctx.fillStyle = g;
        sctx.beginPath();
        sctx.arc(px, py, pr, 0, Math.PI * 2);
        sctx.fill();
      }

      if (util.smokeBreaks?.length) {
        sctx.globalCompositeOperation = 'destination-out';
        for (const hole of util.smokeBreaks) {
          const hs = worldToStage(hole.x, hole.y, hole.z, map, floorMode);
          const hx = center + (hs.sx - toS.sx);
          const hy = center + (hs.sy - toS.sy);
          const hr = Math.max(6, hole.radiusWorld / map.scale);
          const cg = sctx.createRadialGradient(hx, hy, hr * 0.15, hx, hy, hr);
          cg.addColorStop(0, `rgba(0, 0, 0, ${0.98 * hole.strength})`);
          cg.addColorStop(0.65, `rgba(0, 0, 0, ${0.86 * hole.strength})`);
          cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          sctx.fillStyle = cg;
          sctx.beginPath();
          sctx.arc(hx, hy, hr, 0, Math.PI * 2);
          sctx.fill();
        }
        sctx.globalCompositeOperation = 'source-over';
      }

      ctx.drawImage(sc, toS.sx - center, toS.sy - center);
    }

    // HE Break shockwave ring & dispersed edge wisps
    if (util.smokeBreaks?.length) {
      for (const hole of util.smokeBreaks) {
        const hs = worldToStage(hole.x, hole.y, hole.z, map, floorMode);
        const hr = hole.radiusWorld / map.scale;
        ctx.save();
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.72 * hole.strength})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(hs.sx, hs.sy, hr * 0.92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (hole.shockProgress < 0.95) {
          ctx.strokeStyle = `rgba(248, 250, 252, ${(1 - hole.shockProgress) * 0.78})`;
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.arc(hs.sx, hs.sy, hr * (0.45 + hole.shockProgress * 0.75), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Team-tinted tactical perimeter ring
    ctx.strokeStyle =
      util.side === 'CT'
        ? `rgba(77, 166, 255, ${0.76 * fadeOut})`
        : `rgba(240, 178, 50, ${0.76 * fadeOut})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, curR, 0, Math.PI * 2);
    ctx.stroke();

    // Brushed metallic countdown gauge at center (fades softly when HE blows a hole through center)
    const maxBreak = util.smokeBreaks?.reduce((m, h) => Math.max(m, h.strength), 0) || 0;
    const frac = Math.max(0, Math.min(1, util.remainingSec / util.totalSec));
    ctx.save();
    if (maxBreak > 0.2) ctx.globalAlpha *= Math.max(0.28, 1 - maxBreak * 0.72);
    ctx.fillStyle = 'rgba(11, 14, 19, 0.92)';
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, 11.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, 9.8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, 9.8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(util.remainingSec.toFixed(0), toS.sx, toS.sy + 0.5);
    ctx.restore();
  } else if (util.type === 'molotov' || util.type === 'incendiary') {
    const isInc = util.type === 'incendiary';
    const baseR = (isInc ? 118 : 138) / map.scale;
    const steam = util.extinguishedSteam ?? 0;

    if (steam > 0) {
      // CS2 Smoke-extinguishes-fire steam dissipation ("烟灭火")
      const coolAlpha = Math.max(0, 1 - steam);
      ctx.fillStyle = `rgba(24, 14, 10, ${0.52 * coolAlpha})`;
      ctx.beginPath();
      ctx.arc(toS.sx, toS.sy, baseR * 0.92, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4 + seed * 5;
        const spreadD = baseR * 0.45 * (0.4 + steam * 0.7);
        const sx = toS.sx + Math.cos(ang) * spreadD;
        const sy = toS.sy + Math.sin(ang) * spreadD - steam * 12;
        const sr = baseR * (0.28 + steam * 0.22);
        const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
        sg.addColorStop(0, `rgba(241, 245, 249, ${0.58 * coolAlpha})`);
        sg.addColorStop(1, 'rgba(203, 213, 225, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const fadeOut = util.remainingSec < 0.9 ? Math.max(0.15, util.remainingSec / 0.9) : 1;
    const fireLobes = getFireSpreadLobes(map, util.to, isInc ? 'incendiary' : 'molotov', seed);
    const spreadSpan = Math.min(1, 0.32 + ageSec / 1.25);

    // Charred scorch floor contour
    const scorch = ctx.createRadialGradient(toS.sx, toS.sy, baseR * 0.15, toS.sx, toS.sy, baseR * spreadSpan * 1.05);
    scorch.addColorStop(0, `rgba(18, 8, 4, ${0.68 * fadeOut})`);
    scorch.addColorStop(0.78, `rgba(45, 16, 6, ${0.42 * fadeOut})`);
    scorch.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = scorch;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, baseR * spreadSpan * 1.05, 0, Math.PI * 2);
    ctx.fill();

    // Progressive NavGrid corridor fire lobes
    for (const l of fireLobes) {
      if (ageSec < l.ignitionDelaySec) continue;
      const localGrow = Math.min(1, (ageSec - l.ignitionDelaySec) / 0.28);
      const flicker = 0.86 + 0.14 * Math.sin(now * 0.019 + l.phase);
      const px = toS.sx + l.dxRadar;
      const py = toS.sy + l.dyRadar;
      const pr = Math.max(3, l.radiusRadar * localGrow * flicker);

      const fg = ctx.createRadialGradient(px, py, pr * 0.08, px, py, pr);
      if (isInc && ageSec < 0.75) {
        fg.addColorStop(0, `rgba(224, 242, 254, ${0.9 * fadeOut})`);
        fg.addColorStop(0.38, `rgba(253, 186, 116, ${0.76 * fadeOut})`);
      } else {
        fg.addColorStop(0, `rgba(254, 240, 138, ${0.86 * fadeOut})`);
        fg.addColorStop(0.38, `rgba(251, 146, 60, ${0.72 * fadeOut})`);
      }
      fg.addColorStop(0.76, `rgba(220, 38, 38, ${0.46 * fadeOut})`);
      fg.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing ember sparks
    for (let s = 0; s < 6; s++) {
      const tPhase = (now * 0.0022 + s * 0.19 + seed) % 1;
      const ang = seed * 12 + s * 1.1;
      const ex = toS.sx + Math.cos(ang) * (baseR * spreadSpan * 0.68 * tPhase);
      const ey = toS.sy + Math.sin(ang) * (baseR * spreadSpan * 0.68 * tPhase) - tPhase * 8;
      ctx.fillStyle = `rgba(254, 240, 138, ${(1 - tPhase) * 0.9 * fadeOut})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Perimeter dashed danger contour
    ctx.strokeStyle = isInc
      ? `rgba(251, 191, 36, ${0.85 * fadeOut})`
      : `rgba(249, 115, 22, ${0.85 * fadeOut})`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, baseR * Math.min(1, spreadSpan + 0.08), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const frac = Math.max(0, Math.min(1, util.remainingSec / util.totalSec));
    ctx.fillStyle = 'rgba(11, 14, 19, 0.85)';
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FED7AA';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, 7.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
  } else if (util.type === 'flash') {
    const age = util.totalSec - util.remainingSec;
    const expand = Math.min(1, age / 0.45);
    const fade = 1 - expand;
    const r = 10 + expand * 32;

    const fg = ctx.createRadialGradient(toS.sx, toS.sy, 1, toS.sx, toS.sy, r);
    fg.addColorStop(0, `rgba(255, 255, 255, ${fade * 0.95})`);
    fg.addColorStop(0.45, `rgba(254, 240, 138, ${fade * 0.55})`);
    fg.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, r, 0, Math.PI * 2);
    ctx.fill();

    // 8-ray anamorphic lens flare
    ctx.strokeStyle = `rgba(255, 255, 255, ${fade * 0.92})`;
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      const rayLen = k % 2 === 0 ? r + 9 : r * 0.72;
      ctx.lineWidth = k % 2 === 0 ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(toS.sx + Math.cos(ang) * 3, toS.sy + Math.sin(ang) * 3);
      ctx.lineTo(toS.sx + Math.cos(ang) * rayLen, toS.sy + Math.sin(ang) * rayLen);
      ctx.stroke();
    }
  } else if (util.type === 'he') {
    const age = util.totalSec - util.remainingSec;
    const expand = Math.min(1, age / 0.65);
    const fade = 1 - expand;
    const r = 8 + expand * (225 / map.scale);

    // Scorched crater core
    const cg = ctx.createRadialGradient(toS.sx, toS.sy, 1, toS.sx, toS.sy, r * 0.55);
    cg.addColorStop(0, `rgba(254, 215, 170, ${fade * 0.75})`);
    cg.addColorStop(0.4, `rgba(239, 68, 68, ${fade * 0.48})`);
    cg.addColorStop(1, 'rgba(15, 15, 15, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, r * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Outer concussive shockwave
    ctx.strokeStyle = `rgba(248, 113, 113, ${fade * 0.95})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(toS.sx, toS.sy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Radial shrapnel sparks
    ctx.strokeStyle = `rgba(253, 224, 71, ${fade * 0.85})`;
    ctx.lineWidth = 1.3;
    for (let k = 0; k < 10; k++) {
      const ang = (k * Math.PI * 2) / 10 + seed * 3;
      ctx.beginPath();
      ctx.moveTo(toS.sx + Math.cos(ang) * (r * 0.55), toS.sy + Math.sin(ang) * (r * 0.55));
      ctx.lineTo(toS.sx + Math.cos(ang) * (r * 0.92), toS.sy + Math.sin(ang) * (r * 0.92));
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawPlayerToken(
  ctx: CanvasRenderingContext2D,
  p: {
    id: number;
    name: string;
    slot: number;
    side: TeamSide;
    x: number;
    y: number;
    z: number;
    yaw: number;
    hp: number;
    armor?: number;
    hasKit?: boolean;
    weapon?: string;
    primaryWeapon?: string;
    flashAlpha?: number;
    alive: boolean;
    scoped?: boolean;
    ducking?: boolean;
    walking?: boolean;
    hasC4?: boolean;
    planting?: boolean;
    defusing?: boolean;
    inSmoke?: boolean;
    inFire?: boolean;
    recentlyHurt?: number;
    carriedUtilities?: GrenadeType[];
    holdingState?: { remainingSec: number; action?: string };
  },
  opts: RenderOptions,
  isSelected = false
): void {
  const { map, floorMode, showFov, showNames, followPlayerId } = opts;
  const st = worldToStage(p.x, p.y, p.z, map, floorMode);
  const r = 10.5;

  ctx.save();
  if (st.dimmed) ctx.globalAlpha = 0.36;

  if (!p.alive) {
    // Tactile recessed death cross
    ctx.fillStyle = 'rgba(11, 14, 19, 0.7)';
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.side === 'CT' ? 'rgba(77, 166, 255, 0.58)' : 'rgba(240, 178, 50, 0.58)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(st.sx - 4.5, st.sy - 4.5);
    ctx.lineTo(st.sx + 4.5, st.sy + 4.5);
    ctx.moveTo(st.sx + 4.5, st.sy - 4.5);
    ctx.lineTo(st.sx - 4.5, st.sy + 4.5);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const rad = yawToCanvasRad(p.yaw);
  const teamColor = p.side === 'CT' ? '#4DA6FF' : '#F0B232';
  const teamBright = p.side === 'CT' ? '#93C5FD' : '#FDE047';
  const teamDeep = p.side === 'CT' ? '#102A49' : '#452D06';

  // Dual-layer volumetric FOV vision cone (obstructed/muted when inside smoke "混烟")
  if (showFov) {
    const halfFov = ((p.scoped ? 16 : 38) * Math.PI) / 180;
    const coneLen = p.inSmoke ? 42 : p.scoped ? 140 : 78;
    const grad = ctx.createRadialGradient(st.sx, st.sy, r, st.sx, st.sy, coneLen);
    grad.addColorStop(
      0,
      p.inSmoke
        ? 'rgba(203, 213, 225, 0.24)'
        : p.side === 'CT'
          ? 'rgba(77, 166, 255, 0.30)'
          : 'rgba(240, 178, 50, 0.30)'
    );
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(st.sx, st.sy);
    ctx.arc(st.sx, st.sy, coneLen, rad - halfFov, rad + halfFov);
    ctx.closePath();
    ctx.fill();

    if (p.scoped && !p.inSmoke) {
      // Crisp sniper scope sightline
      ctx.strokeStyle = p.side === 'CT' ? 'rgba(147, 197, 253, 0.55)' : 'rgba(252, 211, 77, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(st.sx + Math.cos(rad) * (r + 5), st.sy + Math.sin(rad) * (r + 5));
      ctx.lineTo(st.sx + Math.cos(rad) * coneLen, st.sy + Math.sin(rad) * coneLen);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // In-Smoke ("混烟") frosted mist aura around player
  if (p.inSmoke) {
    const mg = ctx.createRadialGradient(st.sx, st.sy, r * 0.6, st.sx, st.sy, r + 9.5);
    mg.addColorStop(0, 'rgba(226, 232, 240, 0.35)');
    mg.addColorStop(0.65, 'rgba(148, 163, 184, 0.22)');
    mg.addColorStop(1, 'rgba(148, 163, 184, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 9.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 2.5]);
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 4.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // In-Fire burning hazard ring
  if (p.inFire) {
    const flick = 0.7 + 0.3 * Math.sin(performance.now() * 0.02 + p.id);
    ctx.strokeStyle = `rgba(251, 146, 60, ${0.9 * flick})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 5.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Recent damage crimson ring
  if ((p.recentlyHurt || 0) > 0.05) {
    const hAlpha = Math.min(1, p.recentlyHurt || 0);
    ctx.strokeStyle = `rgba(239, 68, 68, ${hAlpha})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 3.5 + (1 - hAlpha) * 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.arc(st.sx + 1.5, st.sy + 2.2, r + 1.2, 0, Math.PI * 2);
  ctx.fill();

  // Beveled aiming beak
  const beakGrad = ctx.createLinearGradient(
    st.sx + Math.cos(rad) * r,
    st.sy + Math.sin(rad) * r,
    st.sx + Math.cos(rad) * (r + 7.5),
    st.sy + Math.sin(rad) * (r + 7.5)
  );
  beakGrad.addColorStop(0, teamColor);
  beakGrad.addColorStop(1, teamBright);
  ctx.fillStyle = beakGrad;
  ctx.beginPath();
  ctx.moveTo(st.sx + Math.cos(rad) * (r + 7.2), st.sy + Math.sin(rad) * (r + 7.2));
  ctx.lineTo(st.sx + Math.cos(rad - 0.5) * (r - 0.5), st.sy + Math.sin(rad - 0.5) * (r - 0.5));
  ctx.lineTo(st.sx + Math.cos(rad + 0.5) * (r - 0.5), st.sy + Math.sin(rad + 0.5) * (r - 0.5));
  ctx.closePath();
  ctx.fill();

  // Follow / Selection Halo
  if (followPlayerId === p.id || isSelected) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 5.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Skeuomorphic spherical core body with top-left specular sheen
  const bodyGrad = ctx.createRadialGradient(
    st.sx - r * 0.35,
    st.sy - r * 0.35,
    1,
    st.sx,
    st.sy,
    r
  );
  bodyGrad.addColorStop(0, p.side === 'CT' ? '#2B5B99' : '#855A10');
  bodyGrad.addColorStop(1, teamDeep);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(st.sx, st.sy, r, 0, Math.PI * 2);
  ctx.fill();

  // Recessed outer HP track
  ctx.strokeStyle = 'rgba(8, 11, 16, 0.92)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(st.sx, st.sy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Glowing HP arc
  const hpFrac = Math.max(0, Math.min(1, p.hp / 100));
  ctx.strokeStyle = p.hp <= 25 ? '#E5484D' : teamColor;
  ctx.lineWidth = 2.6;
  if (st.dimmed || p.walking) ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.arc(st.sx, st.sy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpFrac);
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle crouch inner ring or metallic inner bevel highlight
  if (p.ducking) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r - 3.0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r - 2.2, Math.PI * 0.95, Math.PI * 1.75);
    ctx.stroke();
  }

  // Flash-blind frosted radial bloom + white blinding ring
  if ((p.flashAlpha || 0) > 0.08) {
    const fa = Math.min(0.92, p.flashAlpha || 0);
    const fg = ctx.createRadialGradient(st.sx, st.sy, 1, st.sx, st.sy, r + 5);
    fg.addColorStop(0, `rgba(255, 255, 255, ${fa})`);
    fg.addColorStop(0.7, `rgba(226, 232, 240, ${fa * 0.72})`);
    fg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(254, 240, 138, ${fa * 0.95})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 3.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, fa * 1.15));
    ctx.stroke();
  }

  // Slot number
  ctx.fillStyle = (p.flashAlpha || 0) > 0.55 ? '#0B0E13' : '#F8FAFC';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.slot), st.sx, st.sy + 0.5);

  // Tactile C4 carrier badge (T) or Defuse Kit badge (CT)
  if (p.hasC4) {
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = '#0B0E13';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(st.sx + r - 4, st.sy - r - 2, 7, 5, 1);
    ctx.fill();
    ctx.stroke();
  } else if (p.hasKit) {
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#0B0E13';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(st.sx + r - 1.5, st.sy - r + 0.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Active angle-hold / throw-aim / plant stance ring & pill
  if (p.holdingState && p.holdingState.remainingSec > 0.05) {
    const hColor =
      p.holdingState.action === 'throw'
        ? '#F0B232'
        : p.holdingState.action === 'plant'
          ? '#EF4444'
          : '#38BDF8';
    const hText =
      p.holdingState.action === 'throw'
        ? `瞄点 ${p.holdingState.remainingSec.toFixed(1)}s`
        : p.holdingState.action === 'plant'
          ? `下包 ${p.holdingState.remainingSec.toFixed(1)}s`
          : p.holdingState.action === 'peek'
            ? `拉枪 ${p.holdingState.remainingSec.toFixed(1)}s`
            : `架枪 ${p.holdingState.remainingSec.toFixed(1)}s`;
    ctx.strokeStyle = hColor;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 3.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '700 8.5px "JetBrains Mono", "PingFang SC", sans-serif';
    const hw = ctx.measureText(hText).width + 8;
    const hy = st.sy - r - 12;
    ctx.fillStyle = 'rgba(11, 14, 19, 0.9)';
    ctx.strokeStyle = hColor;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(st.sx - hw / 2, hy - 6, hw, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hText, st.sx, hy + 0.4);
  }

  // In-Smoke ("混烟") top-right cloud pip
  if (p.inSmoke) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(st.sx - r + 2, st.sy - r + 1, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 6.5px "Inter", sans-serif';
    ctx.fillText('烟', st.sx - r + 2, st.sy - r + 1.5);
  }

  // Planting / Defusing ring
  if (p.planting || p.defusing) {
    ctx.strokeStyle = p.planting ? '#EF4444' : '#38BDF8';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, r + 4.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Multi-level indicator when overlay
  if (map.hasLower && floorMode === 'overlay') {
    const floorChar = st.floor === 'upper' ? '▲' : '▼';
    ctx.fillStyle = st.floor === 'upper' ? '#93C5FD' : '#FCD34D';
    ctx.font = '700 8px sans-serif';
    ctx.fillText(floorChar, st.sx - r - 3.5, st.sy - r + 2);
  }

  // Nameplate + official CS2 held weapon silhouette
  if (showNames) {
    const shortName = p.name.length > 9 ? p.name.slice(0, 8) + '…' : p.name;
    const activeWepKey = p.weapon ? resolveCs2WeaponIconKey(p.weapon) : '';
    const wepTint =
      activeWepKey === 'c4'
        ? '#FCA5A5'
        : activeWepKey === 'awp' || activeWepKey === 'ssg08'
          ? '#FDE047'
          : activeWepKey === 'smokegrenade'
            ? '#CBD5E1'
            : activeWepKey === 'flashbang'
              ? '#FEF08A'
              : activeWepKey === 'hegrenade'
                ? '#FCA5A5'
                : activeWepKey === 'molotov' || activeWepKey === 'incgrenade'
                  ? '#FDBA74'
                  : '#F8FAFC';
    const wepCanvas = activeWepKey ? getTintedCs2Icon(activeWepKey, wepTint) : null;
    ctx.font = '600 9.5px "Inter", sans-serif';
    const nameW = ctx.measureText(shortName).width;
    const iconH = 9;
    const iconW = wepCanvas ? Math.min(24, (wepCanvas.width / Math.max(1, wepCanvas.height)) * iconH) : 0;
    const fallbackText = !wepCanvas && p.weapon ? ` · ${weaponLabel(p.weapon)}` : '';
    const fbW = fallbackText ? ctx.measureText(fallbackText).width : 0;
    const w = nameW + (wepCanvas ? iconW + 13 : fbW + 9);
    const ty = st.sy + r + 9.5;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.roundRect(st.sx - w / 2 + 1, ty - 5, w, 13, 3);
    ctx.fill();

    ctx.fillStyle = p.inSmoke ? 'rgba(30, 41, 59, 0.92)' : 'rgba(12, 16, 24, 0.88)';
    ctx.strokeStyle = p.inSmoke ? 'rgba(203, 213, 225, 0.7)' : 'rgba(51, 67, 90, 0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(st.sx - w / 2, ty - 6, w, 13, 3);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(shortName + fallbackText, st.sx - w / 2 + 4.5, ty + 0.6);

    if (wepCanvas) {
      ctx.drawImage(
        wepCanvas,
        st.sx + w / 2 - iconW - 4,
        ty - iconH / 2 + 0.5,
        iconW,
        iconH
      );
    }
    ctx.textAlign = 'center';

    // Compact remaining carried grenade pips underneath nameplate
    if (p.carriedUtilities && p.carriedUtilities.length > 0) {
      const pipSize = 4.2;
      const gap = 2.6;
      const totalW = p.carriedUtilities.length * pipSize + (p.carriedUtilities.length - 1) * gap;
      const startX = st.sx - totalW / 2;
      const py = ty + 10.5;
      p.carriedUtilities.forEach((g, idx) => {
        const px = startX + idx * (pipSize + gap);
        ctx.fillStyle =
          g === 'smoke'
            ? '#CBD5E1'
            : g === 'flash'
              ? '#FACC15'
              : g === 'he'
                ? '#F87171'
                : g === 'decoy'
                  ? '#A78BFA'
                  : '#FB923C';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.roundRect(px, py - pipSize / 2, pipSize, pipSize, 1.2);
        ctx.fill();
        ctx.stroke();
      });
    }
  }

  ctx.restore();
}

export function renderReplayFrame(
  ctx: CanvasRenderingContext2D,
  demo: ReplayDemo,
  round: ReplayRound,
  currentTick: number,
  opts: RenderOptions
): InterpolatedPlayer[] {
  const { map, floorMode, showTrails, showHeatmap, showUtilities } = opts;

  drawMapBase(ctx, opts);

  const hmMode: HeatmapMode = opts.heatmapMode ?? (showHeatmap ? 'kills' : 'off');

  if (hmMode !== 'off') {
    ctx.save();
    if (hmMode === 'kills') {
      for (const r of demo.rounds) {
        for (const ev of r.events) {
          if (ev.type !== 'kill') continue;
          const vSt = worldToStage(ev.vx, ev.vy, ev.vz, map, floorMode);
          const g = ctx.createRadialGradient(vSt.sx, vSt.sy, 2, vSt.sx, vSt.sy, 28);
          g.addColorStop(0, 'rgba(229, 72, 77, 0.56)');
          g.addColorStop(1, 'rgba(229, 72, 77, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(vSt.sx, vSt.sy, 28, 0, Math.PI * 2);
          ctx.fill();

          if (r.number === round.number && ev.ax !== undefined && ev.ay !== undefined) {
            const aSt = worldToStage(ev.ax, ev.ay, ev.az || 0, map, floorMode);
            ctx.strokeStyle =
              ev.attackerSide === 'CT'
                ? 'rgba(77, 166, 255, 0.48)'
                : 'rgba(240, 178, 50, 0.48)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(aSt.sx, aSt.sy);
            ctx.lineTo(vSt.sx, vSt.sy);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }
    } else if (hmMode === 'positions') {
      const metaById = new Map(demo.meta.players.map((p) => [p.id, p]));
      for (const r of demo.rounds) {
        const stride = Math.max(2, Math.floor(r.frames.length / 45));
        for (let fi = 0; fi < r.frames.length; fi += stride) {
          const frame = r.frames[fi];
          for (const pf of frame[1]) {
            if ((pf[11] & 1) === 0) continue;
            const side = resolvePlayerSide(pf, metaById.get(pf[0]), r);
            const st = worldToStage(pf[1], pf[2], pf[3], map, floorMode);
            if (st.dimmed) continue;
            const g = ctx.createRadialGradient(st.sx, st.sy, 1, st.sx, st.sy, 20);
            g.addColorStop(
              0,
              side === 'CT' ? 'rgba(77, 166, 255, 0.14)' : 'rgba(240, 178, 50, 0.14)'
            );
            g.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(st.sx, st.sy, 20, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else if (hmMode === 'utility') {
      for (const r of demo.rounds) {
        for (const ev of r.events) {
          if (ev.type !== 'grenade') continue;
          const st = worldToStage(ev.to[0], ev.to[1], ev.to[2], map, floorMode);
          const col =
            ev.grenadeType === 'smoke'
              ? 'rgba(148, 163, 184, 0.36)'
              : ev.grenadeType === 'molotov' || ev.grenadeType === 'incendiary'
                ? 'rgba(251, 146, 60, 0.42)'
                : ev.grenadeType === 'flash'
                  ? 'rgba(250, 204, 21, 0.32)'
                  : 'rgba(248, 113, 113, 0.36)';
          const rad = ev.grenadeType === 'smoke' ? 28 : 22;
          const g = ctx.createRadialGradient(st.sx, st.sy, 2, st.sx, st.sy, rad);
          g.addColorStop(0, col);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(st.sx, st.sy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  if (showTrails && round.frames.length > 1) {
    const trailTicks = demo.meta.tickRate * 6;
    const minT = currentTick - trailTicks;
    const byPlayer = new Map<number, { sx: number; sy: number; side: TeamSide }[]>();
    const metaById = new Map(demo.meta.players.map((p) => [p.id, p]));

    for (const frame of round.frames) {
      const ft = frame[0];
      if (ft < minT || ft > currentTick) continue;
      for (const pf of frame[1]) {
        if ((pf[11] & 1) === 0) continue;
        const st = worldToStage(pf[1], pf[2], pf[3], map, floorMode);
        if (st.dimmed) continue;
        const meta = metaById.get(pf[0]);
        const side = resolvePlayerSide(pf, meta, round);
        let arr = byPlayer.get(pf[0]);
        if (!arr) {
          arr = [];
          byPlayer.set(pf[0], arr);
        }
        arr.push({ sx: st.sx, sy: st.sy, side });
      }
    }

    ctx.save();
    for (const pts of byPlayer.values()) {
      if (pts.length < 2) continue;
      ctx.strokeStyle =
        pts[0].side === 'CT'
          ? 'rgba(77, 166, 255, 0.34)'
          : 'rgba(240, 178, 50, 0.34)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pts[0].sx, pts[0].sy);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].sx, pts[i].sy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  const activeUtils = showUtilities
    ? computeActiveUtilitiesAtTick(round, currentTick, demo.meta.tickRate, map)
    : [];

  if (showUtilities) {
    for (const u of activeUtils) {
      if (u.phase === 'flight' || u.type !== 'smoke') {
        drawUtilityEffect(ctx, u, map, floorMode);
      }
    }
    for (const u of activeUtils) {
      if (u.phase === 'active' && u.type === 'smoke') {
        drawUtilityEffect(ctx, u, map, floorMode);
      }
    }
  }

  // Fiery barrel muzzle flash + tapered tracer streaks
  const tracerWindow = Math.round(demo.meta.tickRate * 0.18);
  ctx.save();
  for (const ev of round.events) {
    if (ev.type === 'shot' && currentTick >= ev.tick && currentTick <= ev.tick + tracerWindow) {
      const age = (currentTick - ev.tick) / tracerWindow;
      const st = worldToStage(ev.x, ev.y, ev.z, map, floorMode);
      const rad = yawToCanvasRad(ev.yaw);
      const startX = st.sx + Math.cos(rad) * 12;
      const startY = st.sy + Math.sin(rad) * 12;
      const len = 95 * (1 - age * 0.28);
      const endX = st.sx + Math.cos(rad) * (12 + len);
      const endY = st.sy + Math.sin(rad) * (12 + len);

      const tg = ctx.createLinearGradient(startX, startY, endX, endY);
      tg.addColorStop(0, `rgba(255, 255, 255, ${(1 - age) * 0.9})`);
      tg.addColorStop(0.25, `rgba(253, 224, 71, ${(1 - age) * 0.8})`);
      tg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = 2 * (1 - age * 0.5);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      if (age < 0.45) {
        ctx.fillStyle = `rgba(254, 240, 138, ${(1 - age / 0.45) * 0.9})`;
        ctx.beginPath();
        ctx.arc(startX, startY, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  const players = interpolateRoundPlayers(demo, round, currentTick);
  const c4 = computeC4StateAtTick(round, players, currentTick, map, demo.meta.tickRate);

  if (c4.status === 'dropped') {
    const bSt = worldToStage(c4.x, c4.y, c4.z, map, floorMode);
    ctx.save();
    if (bSt.dimmed) ctx.globalAlpha = 0.45;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(bSt.sx - 6, bSt.sy - 3, 14, 9, 2);
    ctx.fill();

    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bSt.sx - 7, bSt.sy - 4.5, 14, 9, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FEF3C7';
    ctx.font = '700 7px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('C4', bSt.sx, bSt.sy + 0.5);
    ctx.restore();
  } else if (c4.status === 'planting') {
    const bSt = worldToStage(c4.x, c4.y, c4.z, map, floorMode);
    const prog = c4.plantProgress ?? 0;
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bSt.sx, bSt.sy, 17, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bSt.sx, bSt.sy, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
    ctx.stroke();

    ctx.fillStyle = 'rgba(11, 14, 19, 0.9)';
    ctx.beginPath();
    ctx.roundRect(bSt.sx - 20, bSt.sy - 29, 40, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#FCA5A5';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`PLANT ${c4.site || ''}`, bSt.sx, bSt.sy - 22.5);
    ctx.restore();
  } else if (c4.status === 'planted' || c4.status === 'defusing') {
    const remaining = c4.bombTimeRemaining ?? 0;
    const bSt = worldToStage(c4.x, c4.y, c4.z, map, floorMode);
    const beepPeriod = remaining < 5 ? 240 : remaining < 10 ? 450 : remaining < 20 ? 750 : 1000;
    const beepPhase = (performance.now() % beepPeriod) / beepPeriod;
    const ledOn = beepPhase < 0.28;
    const c4Color = remaining < 10 ? '#EF4444' : '#F59E0B';

    ctx.save();
    if (bSt.dimmed) ctx.globalAlpha = 0.55;
    ctx.strokeStyle =
      remaining < 10
        ? `rgba(239, 68, 68, ${(1 - beepPhase) * 0.75})`
        : `rgba(245, 158, 11, ${(1 - beepPhase) * 0.65})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(bSt.sx, bSt.sy, 14 + beepPhase * 22, 0, Math.PI * 2);
    ctx.stroke();

    // Tactile C4 brick body
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.beginPath();
    ctx.roundRect(bSt.sx - 12, bSt.sy - 6.5, 26, 16, 2.5);
    ctx.fill();

    ctx.fillStyle = '#3F3A32';
    ctx.strokeStyle = c4Color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bSt.sx - 13, bSt.sy - 8, 26, 16, 2.5);
    ctx.fill();
    ctx.stroke();

    // Site badge + LCD digital timer
    ctx.fillStyle = '#090C11';
    ctx.fillRect(bSt.sx - 11, bSt.sy - 6, 22, 12);
    ctx.fillStyle = c4Color;
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${c4.site || ''}:${remaining.toFixed(1)}`, bSt.sx, bSt.sy + 0.5);

    ctx.fillStyle = ledOn ? '#FF2E2E' : '#521414';
    ctx.beginPath();
    ctx.arc(bSt.sx + 10, bSt.sy - 5.5, 2, 0, Math.PI * 2);
    ctx.fill();

    // Defuse progress arc (5s kit vs 10s no kit)
    if (c4.status === 'defusing') {
      const defProg = c4.defuseProgress ?? 0;
      const defSec = c4.defuseDuration ?? 10;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(bSt.sx, bSt.sy, 20, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = defSec === 5 ? '#38BDF8' : '#A78BFA';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(bSt.sx, bSt.sy, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * defProg);
      ctx.stroke();

      ctx.fillStyle = 'rgba(11, 14, 19, 0.92)';
      ctx.beginPath();
      ctx.roundRect(bSt.sx - 24, bSt.sy - 31, 48, 13, 3);
      ctx.fill();
      ctx.fillStyle = '#7DD3FC';
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.fillText(`DEF ${defSec}s`, bSt.sx, bSt.sy - 24.5);
    }

    ctx.restore();
  }

  const sorted = [...players].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? 1 : -1;
    const fa = getEntityFloor(a.z, map) === 'lower' ? 0 : 1;
    const fb = getEntityFloor(b.z, map) === 'lower' ? 0 : 1;
    return fa - fb;
  });

  for (const p of sorted) {
    drawPlayerToken(ctx, p, opts);
  }

  return players;
}

export function drawStratLineupPin(
  ctx: CanvasRenderingContext2D,
  lineup: StratLineup,
  map: CsMapMeta,
  floorMode: NukeFloorMode,
  selected: boolean
): void {
  const fromS = worldToStage(lineup.from[0], lineup.from[1], lineup.from[2], map, floorMode);
  const toS = worldToStage(lineup.to[0], lineup.to[1], lineup.to[2], map, floorMode);

  const color =
    lineup.type === 'smoke'
      ? '#CBD5E1'
      : lineup.type === 'flash'
        ? '#FACC15'
        : lineup.type === 'he'
          ? '#F87171'
          : '#FB923C';

  ctx.save();
  ctx.strokeStyle = selected ? '#FFFFFF' : color;
  ctx.lineWidth = selected ? 2.4 : 1.6;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(fromS.sx, fromS.sy);
  ctx.lineTo(toS.sx, toS.sy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Stand point bevel pin
  ctx.fillStyle = '#0B0E13';
  ctx.strokeStyle = selected ? '#FFFFFF' : color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(fromS.sx, fromS.sy, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Land point metallic pin
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(toS.sx, toS.sy, 8.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0B0E13';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const glyph =
    lineup.type === 'smoke'
      ? 'S'
      : lineup.type === 'flash'
        ? 'F'
        : lineup.type === 'he'
          ? 'G'
          : 'M';
  ctx.fillStyle = '#0B0E13';
  ctx.font = '700 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, toS.sx, toS.sy + 0.5);

  if (selected) {
    ctx.font = '600 10px "Inter", sans-serif';
    const w = ctx.measureText(lineup.title).width + 10;
    ctx.fillStyle = 'rgba(11, 14, 19, 0.92)';
    ctx.beginPath();
    ctx.roundRect(toS.sx - w / 2, toS.sy - 24, w, 15, 3);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(lineup.title, toS.sx, toS.sy - 16.5);
  }
  ctx.restore();
}

export function drawStratDrawings(
  ctx: CanvasRenderingContext2D,
  strat: StratDocument,
  map: CsMapMeta,
  floorMode: NukeFloorMode
): void {
  for (const d of strat.drawings) {
    const zRef = d.floor === 'lower' && map.lowerMaxZ !== undefined ? map.lowerMaxZ - 140 : 0;
    ctx.save();

    if (d.kind === 'pen' || d.kind === 'arrow' || d.kind === 'dashed') {
      if (d.points.length < 2) {
        ctx.restore();
        continue;
      }
      ctx.strokeStyle = d.color;
      ctx.fillStyle = d.color;
      ctx.lineWidth = d.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (d.kind === 'dashed') ctx.setLineDash([7, 5]);

      ctx.beginPath();
      const p0 = worldToStage(d.points[0][0], d.points[0][1], zRef, map, floorMode);
      ctx.moveTo(p0.sx, p0.sy);
      for (let i = 1; i < d.points.length; i++) {
        const pi = worldToStage(d.points[i][0], d.points[i][1], zRef, map, floorMode);
        ctx.lineTo(pi.sx, pi.sy);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      if (d.kind === 'arrow' || d.kind === 'dashed') {
        const last = worldToStage(
          d.points[d.points.length - 1][0],
          d.points[d.points.length - 1][1],
          zRef,
          map,
          floorMode
        );
        const prev = worldToStage(
          d.points[d.points.length - 2][0],
          d.points[d.points.length - 2][1],
          zRef,
          map,
          floorMode
        );
        const ang = Math.atan2(last.sy - prev.sy, last.sx - prev.sx);
        const head = 8 + d.width;
        ctx.beginPath();
        ctx.moveTo(last.sx, last.sy);
        ctx.lineTo(last.sx - Math.cos(ang - 0.45) * head, last.sy - Math.sin(ang - 0.45) * head);
        ctx.lineTo(last.sx - Math.cos(ang + 0.45) * head, last.sy - Math.sin(ang + 0.45) * head);
        ctx.closePath();
        ctx.fill();
      }
    } else if (d.kind === 'zone' && d.points.length >= 3) {
      ctx.fillStyle = d.color + '29';
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      const p0 = worldToStage(d.points[0][0], d.points[0][1], zRef, map, floorMode);
      ctx.moveTo(p0.sx, p0.sy);
      let sumX = p0.sx;
      let sumY = p0.sy;
      for (let i = 1; i < d.points.length; i++) {
        const pi = worldToStage(d.points[i][0], d.points[i][1], zRef, map, floorMode);
        ctx.lineTo(pi.sx, pi.sy);
        sumX += pi.sx;
        sumY += pi.sy;
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      if (d.label) {
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '600 11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(d.label, sumX / d.points.length, sumY / d.points.length);
      }
    } else if (d.kind === 'text') {
      const pt = worldToStage(d.x, d.y, zRef, map, floorMode);
      ctx.font = '600 12px "Inter", sans-serif';
      const w = ctx.measureText(d.text).width + 12;
      ctx.fillStyle = 'rgba(11, 14, 19, 0.88)';
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(pt.sx - w / 2, pt.sy - 10, w, 20, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.text, pt.sx, pt.sy + 0.5);
    }

    ctx.restore();
  }
}

export function hitTestRadarStage(
  sx: number,
  sy: number,
  map: CsMapMeta,
  floorMode: NukeFloorMode,
  worldX: number,
  worldY: number,
  worldZ: number,
  radiusPx = 15
): boolean {
  const st = worldToStage(worldX, worldY, worldZ, map, floorMode);
  const dx = st.sx - sx;
  const dy = st.sy - sy;
  return dx * dx + dy * dy <= radiusPx * radiusPx;
}

export { worldToRadar };

/**
 * Draws the 2D Tactical Rotation Ruler & Distance/ETA CAD overlay.
 */
export function drawRulerOverlay(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
  map: CsMapMeta,
  floorMode: NukeFloorMode
): void {
  const s1 = worldToStage(from.x, from.y, from.z, map, floorMode);
  const s2 = worldToStage(to.x, to.y, to.z, map, floorMode);
  const m = computeTacticalMeasurement(from.x, from.y, to.x, to.y);

  ctx.save();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(s1.sx, s1.sy);
  ctx.lineTo(s2.sx, s2.sy);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const pt of [s1, s2]) {
    ctx.fillStyle = '#090C11';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (m.units > 20) {
    const mx = (s1.sx + s2.sx) / 2;
    const my = (s1.sy + s2.sy) / 2 - 14;
    const label = `${m.units}u (${m.meters}m) · 刀 ${m.knifeSec}s · 步枪 ${m.rifleSec}s`;
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(9, 12, 17, 0.92)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(mx - w / 2, my - 10, w, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E0F2FE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx, my + 0.5);
  }
  ctx.restore();
}
