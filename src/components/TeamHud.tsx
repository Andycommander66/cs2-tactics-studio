import React from 'react';
import { Crosshair, Flame, Cloud, Sparkles, X } from 'lucide-react';
import type { InterpolatedPlayer } from '../engine/ReplayRenderer';
import type { TeamSide } from '../types/replay';
import { useStudioStore } from '../store/useStudioStore';
import { TacticalTooltip } from './TacticalTooltip';
import {
  ArmorIcon,
  C4Icon,
  DefuseKitIcon,
  GrenadeGlyph,
  WeaponSilhouette,
} from './icons/CsIcons';

interface TeamHudProps {
  side: TeamSide;
  players: InterpolatedPlayer[];
  teamName: string;
  killsByPlayer: Map<number, number>;
  deathsByPlayer: Map<number, number>;
  assistsByPlayer?: Map<number, number>;
  isOverlay?: boolean;
  onClose?: () => void;
}

const WEAPON_DISPLAY_NAMES: Record<string, string> = {
  ak47: 'AK-47',
  m4a1: 'M4A4',
  m4a1_silencer: 'M4A1-S',
  awp: 'AWP',
  ssg08: 'SSG 08',
  scar20: 'SCAR-20',
  g3sg1: 'G3SG1',
  aug: 'AUG',
  sg556: 'SG 553',
  famas: 'FAMAS',
  galilar: 'Galil AR',
  mp9: 'MP9',
  mac10: 'MAC-10',
  mp7: 'MP7',
  mp5sd: 'MP5-SD',
  ump45: 'UMP-45',
  p90: 'P90',
  bizon: 'PP-Bizon',
  xm1014: 'XM1014',
  mag7: 'MAG-7',
  nova: 'Nova',
  sawedoff: 'Sawed-Off',
  deagle: 'Desert Eagle',
  usp_silencer: 'USP-S',
  hkp2000: 'P2000',
  glock: 'Glock-18',
  p250: 'P250',
  fiveseven: 'Five-SeveN',
  tec9: 'Tec-9',
  cz75a: 'CZ75-Auto',
  elite: 'Dual Berettas',
  revolver: 'R8 Revolver',
  taser: 'Zeus x27',
  knife: '匕首',
  knife_t: '匕首',
  c4: 'C4 炸弹',
  smokegrenade: '烟雾弹',
  flashbang: '闪光弹',
  molotov: '燃烧瓶',
  incgrenade: '燃烧弹',
  hegrenade: '高爆手雷',
  decoy: '诱饵弹',
};

function formatWeaponTitle(w: string): string {
  const clean = w.replace(/^weapon_/, '').toLowerCase();
  return WEAPON_DISPLAY_NAMES[clean] || clean.toUpperCase();
}

function isSidearmOrUtility(w: string): boolean {
  const s = w.replace(/^weapon_/, '').toLowerCase();
  return (
    s.includes('knife') ||
    s === 'c4' ||
    s.includes('smoke') ||
    s.includes('flash') ||
    s.includes('hegrenade') ||
    s.includes('molotov') ||
    s.includes('incgrenade') ||
    s.includes('decoy') ||
    s === 'glock' ||
    s === 'usp_silencer' ||
    s === 'hkp2000' ||
    s === 'p2000' ||
    s === 'p250' ||
    s === 'deagle' ||
    s === 'fiveseven' ||
    s === 'tec9' ||
    s === 'cz75a' ||
    s === 'elite' ||
    s === 'revolver' ||
    s === 'taser'
  );
}

export const TeamHud: React.FC<TeamHudProps> = ({
  side,
  players,
  teamName,
  killsByPlayer,
  deathsByPlayer,
  assistsByPlayer,
  isOverlay = false,
  onClose,
}) => {
  const followPlayerId = useStudioStore((s) => s.followPlayerId);
  const setFollowPlayerId = useStudioStore((s) => s.setFollowPlayerId);

  const teamPlayers = players
    .filter((p) => p.side === side)
    .sort((a, b) => a.slot - b.slot);

  const isCT = side === 'CT';
  const accent = isCT ? 'var(--ct)' : 'var(--t)';
  const alivePlayers = teamPlayers.filter((p) => p.alive);
  const totalAlive = alivePlayers.length;

  // Aggregate remaining team utility & economy
  let smokes = 0;
  let flashes = 0;
  let molos = 0;
  let hes = 0;
  let totalMoney = 0;
  for (const p of alivePlayers) {
    totalMoney += p.money || 0;
    if ((p.utilMask & 1) !== 0) smokes++;
    if ((p.utilMask & 2) !== 0) flashes++;
    if ((p.utilMask & 4) !== 0) flashes++;
    if ((p.utilMask & 8) !== 0) molos++;
    if ((p.utilMask & 16) !== 0) hes++;
  }

  return (
    <aside
      data-testid={`team-hud-${side.toLowerCase()}`}
      className={`${
        isOverlay
          ? `w-[min(240px,82vw)] absolute inset-y-0 ${isCT ? 'left-0' : 'right-0'} z-40 shadow-2xl`
          : 'w-[var(--hud-w)] shrink-0'
      } flex flex-col border-x overflow-y-auto tactical-scroll`}
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {/* Top team color keyline */}
      <div className="h-[2px] w-full shrink-0" style={{ backgroundColor: accent }} />

      {/* Team Broadcast Header */}
      <div
        className="px-2 py-1.5 border-b flex flex-col gap-1"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-1.5 h-3 rounded-xs shrink-0" style={{ backgroundColor: accent }} />
            <span className="font-display text-xs font-bold tracking-wide uppercase truncate">{teamName}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <div className="flex items-center gap-0.5" title={`存活 ${totalAlive}/${teamPlayers.length}`}>
              {teamPlayers.map((tp) => (
                <span
                  key={tp.id}
                  className="w-1.5 h-2.5 rounded-[1px] transition-colors"
                  style={{
                    backgroundColor: tp.alive ? accent : 'var(--bg-elevated)',
                    opacity: tp.alive ? 0.95 : 0.45,
                  }}
                />
              ))}
            </div>
            <span className="font-mono-num text-[10px] font-bold text-[var(--text-secondary)]">
              {totalAlive}/{teamPlayers.length}
            </span>
            {isOverlay && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="ml-1 p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                aria-label="Close team HUD"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Team Utility Summary + Bank */}
        <TacticalTooltip title="全队剩余道具与经济" desc="统计当前存活队员手雷包剩余数量及现金总额" placement="bottom">
          <div
            className="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono-num"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`flex items-center gap-0.5 ${smokes > 0 ? 'text-slate-200' : 'opacity-30'}`}>
                <GrenadeGlyph type="smoke" className="h-3" />
                {smokes}
              </span>
              <span className={`flex items-center gap-0.5 ${flashes > 0 ? 'text-yellow-300' : 'opacity-30'}`}>
                <GrenadeGlyph type="flash" className="h-3" />
                {flashes}
              </span>
              <span className={`flex items-center gap-0.5 ${molos > 0 ? 'text-orange-400' : 'opacity-30'}`}>
                <GrenadeGlyph type={isCT ? 'incendiary' : 'molotov'} className="h-3" />
                {molos}
              </span>
              <span className={`flex items-center gap-0.5 ${hes > 0 ? 'text-red-400' : 'opacity-30'}`}>
                <GrenadeGlyph type="he" className="h-3" />
                {hes}
              </span>
            </div>
            <span
              className="pl-1.5 border-l text-[var(--success)] font-semibold shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              ${(totalMoney / 1000).toFixed(1)}k
            </span>
          </div>
        </TacticalTooltip>
      </div>

      {/* Player Broadcast Cards */}
      <div className="flex-1 divide-y divide-[var(--border-subtle)]">
        {teamPlayers.map((p) => {
          const isFollowed = followPlayerId === p.id;
          const k = killsByPlayer.get(p.id) || 0;
          const d = deathsByPlayer.get(p.id) || 0;
          const a = assistsByPlayer?.get(p.id) || 0;
          const flashed = (p.flashAlpha || 0) > 0.25;
          const hasPrimary = Boolean(p.primaryWeapon && p.primaryWeapon !== p.weapon);
          const displayWeapon = p.primaryWeapon || p.weapon;

          return (
            <button
              key={p.id}
              data-testid={`player-card-${p.id}`}
              onClick={() => setFollowPlayerId(isFollowed ? null : p.id)}
              className={`w-full text-left px-2 py-1.5 transition-colors relative overflow-hidden ${
                !p.alive ? 'opacity-45 grayscale-[30%]' : 'hover:bg-[var(--bg-hover)]'
              } ${isFollowed ? 'bg-[var(--bg-active)] ring-1 ring-inset ring-[#3B82F6]/60' : ''}`}
              title="点击跟随或取消跟随该队员视角"
            >
              {/* HP Fill Background (Mirrored CT-left / T-right for OB broadcast symmetry) */}
              {p.alive && (
                <div
                  className={`absolute inset-y-0 pointer-events-none transition-all duration-75 ${
                    isCT ? 'left-0' : 'right-0'
                  }`}
                  style={{
                    width: `${Math.max(0, Math.min(100, p.hp))}%`,
                    backgroundColor:
                      p.hp <= 25 ? 'var(--danger-dim)' : isCT ? 'var(--ct-dim)' : 'var(--t-dim)',
                    opacity: 0.44,
                  }}
                />
              )}

              {/* Hit Damage Crimson Pulse */}
              {p.alive && (p.recentlyHurt || 0) > 0.08 && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: 'rgba(239, 68, 68, 0.24)',
                    opacity: Math.min(1, p.recentlyHurt || 0),
                  }}
                />
              )}

              {/* Row 1: Slot + Name + Tactical Live Status Badges + HP */}
              <div className="relative z-10 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="font-mono-num w-4 h-4 rounded-xs text-[10px] font-bold flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: p.alive ? accent : 'var(--bg-elevated)',
                      color: p.alive ? '#0B0E13' : 'var(--text-muted)',
                    }}
                  >
                    {p.slot}
                  </span>
                  <span className="text-xs font-semibold truncate">{p.name}</span>

                  {isFollowed && <Crosshair className="w-3 h-3 text-[#3B82F6] shrink-0" />}

                  {p.alive && p.inSmoke && (
                    <span
                      className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded-xs bg-slate-600/80 border border-slate-300/40 text-slate-100 text-[9px] font-bold shrink-0"
                      title="处于烟雾内部 (混烟状态)"
                    >
                      <Cloud className="w-2.5 h-2.5" />烟
                    </span>
                  )}

                  {p.alive && flashed && (
                    <span
                      className="inline-flex items-center gap-0.5 px-1 rounded-xs bg-amber-200/95 text-slate-900 text-[9px] font-bold shrink-0"
                      title="闪光致盲中"
                    >
                      <Sparkles className="w-2.5 h-2.5" />闪
                    </span>
                  )}

                  {p.alive && p.inFire && (
                    <span
                      className="inline-flex items-center gap-0.5 px-1 rounded-xs bg-orange-500/90 text-white text-[9px] font-bold shrink-0"
                      title="处于燃烧弹火区"
                    >
                      <Flame className="w-2.5 h-2.5" />火
                    </span>
                  )}

                  {p.alive && p.hasC4 && (
                    <C4Icon className="h-3 text-[#EF4444] shrink-0" />
                  )}
                </div>

                <span
                  className="font-mono-num text-xs font-bold shrink-0"
                  style={{
                    color: !p.alive
                      ? 'var(--text-muted)'
                      : p.hp <= 25
                        ? 'var(--danger)'
                        : 'var(--text-primary)',
                  }}
                >
                  {p.alive ? p.hp : 'DEAD'}
                </span>
              </div>

              {/* Row 2: Official CS2 Weapon Silhouettes + Armor/Defuser + Grenade Belt */}
              <div className="relative z-10 mt-1.5 flex items-center justify-between gap-1 text-[11px] text-[var(--text-secondary)]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <div
                    className="flex items-center gap-1"
                    title={`当前手持: ${formatWeaponTitle(p.weapon)}${
                      hasPrimary ? ` · 主武器: ${formatWeaponTitle(displayWeapon)}` : ''
                    }`}
                  >
                    <WeaponSilhouette
                      weapon={displayWeapon}
                      className={`h-3.5 ${
                        displayWeapon === p.weapon
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] opacity-75'
                      }`}
                    />
                    {hasPrimary && isSidearmOrUtility(p.weapon) && (
                      <WeaponSilhouette
                        weapon={p.weapon}
                        className="h-3 text-[#38BDF8]"
                      />
                    )}
                  </div>

                  {p.armor > 0 && (
                    <ArmorIcon
                      hasHelmet={p.hasHelmet}
                      className="h-3 text-slate-200"
                    />
                  )}
                  {p.hasKit && <DefuseKitIcon className="h-3 text-[var(--ct)]" />}
                </div>

                {/* Official CS2 Grenade Belt */}
                {p.alive && p.utilMask > 0 && (
                  <span className="flex items-center gap-1 shrink-0" title="携带道具">
                    {(p.utilMask & 1) !== 0 && (
                      <GrenadeGlyph type="smoke" className="h-3 text-slate-300" />
                    )}
                    {(p.utilMask & 2) !== 0 && (
                      <GrenadeGlyph type="flash" className="h-3 text-yellow-300" />
                    )}
                    {(p.utilMask & 4) !== 0 && (
                      <GrenadeGlyph type="flash" className="h-3 text-yellow-300" />
                    )}
                    {(p.utilMask & 8) !== 0 && (
                      <GrenadeGlyph
                        type={isCT ? 'incendiary' : 'molotov'}
                        className="h-3 text-orange-400"
                      />
                    )}
                    {(p.utilMask & 16) !== 0 && (
                      <GrenadeGlyph type="he" className="h-3 text-red-400" />
                    )}
                    {(p.utilMask & 32) !== 0 && (
                      <GrenadeGlyph type="decoy" className="h-3 text-slate-400" />
                    )}
                  </span>
                )}
              </div>

              {/* Row 3: Money / Equip Value + K/A/D + Round Impact Pips */}
              <div className="relative z-10 mt-1 flex items-center justify-between font-mono-num text-[10px]">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-[var(--success)] font-medium">${p.money}</span>
                  {p.equipValue && p.equipValue > 0 ? (
                    <span className="hidden 2xl:inline text-[var(--text-muted)]" title="当前装备总价值">
                      EQ ${p.equipValue}
                    </span>
                  ) : null}
                  {p.alive && p.defusing && (
                    <span className="text-sky-400 font-bold">DEFUSING</span>
                  )}
                  {p.alive && p.planting && (
                    <span className="text-red-400 font-bold">PLANTING</span>
                  )}
                </div>

                <span className="text-[var(--text-muted)]">
                  {k}/{a}/{d}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
