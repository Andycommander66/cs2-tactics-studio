import type { GrenadeType } from '../types/replay';
import type { ThrowTechnique } from '../types/strat';

export interface AimDiagramOptions {
  mapName: string;
  title: string;
  type: GrenadeType;
  throwType: ThrowTechnique;
  standSpot: string;
  landmarkHint: string;
  /** Crosshair normalized offsets in viewframe (0.2..0.8) */
  aimX?: number;
  aimY?: number;
}

const THROW_SHORT: Record<ThrowTechnique, string> = {
  stand: 'LMB STAND',
  jumpthrow: 'JUMPTHROW',
  run_jumpthrow: 'RUN + JUMPTHROW',
  w_jumpthrow: 'W + JUMPTHROW',
  right_click: 'RMB THROW',
  both_click: 'LMB+RMB THROW',
};

const TYPE_ACCENT: Record<GrenadeType, { label: string; color: string }> = {
  smoke: { label: 'SMOKE', color: '#94A3B8' },
  flash: { label: 'FLASH', color: '#FACC15' },
  molotov: { label: 'MOLOTOV', color: '#FB923C' },
  incendiary: { label: 'INCENDIARY', color: '#FB923C' },
  he: { label: 'HE GRENADE', color: '#F87171' },
  decoy: { label: 'DECOY', color: '#A1A1AA' },
};

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a crisp self-contained tactical aiming reference SVG data URL
 * depicting silhouette skyline geometry, alignment crosshair, and throw metadata.
 */
export function generateAimDiagramDataUrl(opts: AimDiagramOptions): string {
  const accent = TYPE_ACCENT[opts.type] || TYPE_ACCENT.smoke;
  const cx = Math.round((opts.aimX ?? 0.5) * 480);
  const cy = Math.round((opts.aimY ?? 0.42) * 260);
  const badge = THROW_SHORT[opts.throwType] || 'THROW';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 260" width="480" height="260">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0B1220"/>
      <stop offset="65%" stop-color="#17243A"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.08)" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="480" height="260" fill="url(#sky)"/>
  <rect width="480" height="260" fill="url(#grid)"/>

  <!-- Simulated map architectural horizon & landmark silhouette -->
  <path d="M0 198 L65 198 L65 138 L128 138 L128 164 L185 164 L185 96 L272 96 L272 152 L338 152 L338 118 L412 118 L412 172 L480 172 L480 260 L0 260 Z" fill="#0B101B" stroke="rgba(148,163,184,0.28)" stroke-width="1.2"/>
  <rect x="208" y="64" width="6" height="34" fill="#1E293B" stroke="rgba(148,163,184,0.4)" stroke-width="0.8"/>
  <line x1="201" y1="74" x2="221" y2="74" stroke="rgba(148,163,184,0.5)" stroke-width="1.5"/>
  <rect x="295" y="138" width="24" height="28" fill="#162032" stroke="rgba(148,163,184,0.25)"/>

  <!-- Trajectory sight arc guide -->
  <path d="M240 248 Q ${(240 + cx) / 2} ${Math.min(cy, 150) - 24} ${cx} ${cy}" fill="none" stroke="${accent.color}" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.72"/>

  <!-- Target Landmark Alignment Box & Tactical Crosshair -->
  <circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${accent.color}" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.85"/>
  <line x1="${cx - 26}" y1="${cy}" x2="${cx - 6}" y2="${cy}" stroke="#22C55E" stroke-width="2"/>
  <line x1="${cx + 6}" y1="${cy}" x2="${cx + 26}" y2="${cy}" stroke="#22C55E" stroke-width="2"/>
  <line x1="${cx}" y1="${cy - 26}" x2="${cx}" y2="${cy - 6}" stroke="#22C55E" stroke-width="2"/>
  <line x1="${cx}" y1="${cy + 6}" x2="${cx}" y2="${cy + 26}" stroke="#22C55E" stroke-width="2"/>
  <circle cx="${cx}" cy="${cy}" r="2.2" fill="#22C55E"/>

  <!-- Top HUD Header -->
  <rect x="12" y="10" width="456" height="28" rx="4" fill="rgba(9,12,17,0.82)" stroke="rgba(148,163,184,0.25)"/>
  <circle cx="24" cy="24" r="4.5" fill="${accent.color}"/>
  <text x="35" y="28" fill="#F8FAFC" font-family="sans-serif" font-size="12" font-weight="700">${escXml(opts.mapName)} · ${escXml(opts.title)}</text>
  <rect x="364" y="15" width="96" height="18" rx="3" fill="${accent.color}"/>
  <text x="412" y="27.5" text-anchor="middle" fill="#090C11" font-family="monospace" font-size="10" font-weight="800">${escXml(badge)}</text>

  <!-- Bottom Reference Callout Strip -->
  <rect x="0" y="214" width="480" height="46" fill="rgba(9,12,17,0.92)"/>
  <line x1="0" y1="214" x2="480" y2="214" stroke="${accent.color}" stroke-width="1.5" opacity="0.65"/>
  <text x="14" y="232" fill="#94A3B8" font-family="sans-serif" font-size="11" font-weight="600">站位: <tspan fill="#F8FAFC">${escXml(opts.standSpot)}</tspan></text>
  <text x="14" y="249" fill="#94A3B8" font-family="sans-serif" font-size="11" font-weight="600">参照: <tspan fill="#FCD34D">${escXml(opts.landmarkHint)}</tspan></text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
