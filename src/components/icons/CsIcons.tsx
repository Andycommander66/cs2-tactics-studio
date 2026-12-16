import React from 'react';
import { CS2_ICON_RATIOS } from '../../data/cs2IconMeta';
import type { GrenadeType } from '../../types/replay';

const WEAPON_ALIAS_MAP: Record<string, string> = {
  ak47: 'ak47',
  ak_47: 'ak47',
  m4a4: 'm4a1',
  m4a1: 'm4a1',
  m4a1_silencer: 'm4a1_silencer',
  m4a1_silencer_off: 'm4a1_silencer_off',
  m4a1_s: 'm4a1_silencer',
  awp: 'awp',
  ssg08: 'ssg08',
  scout: 'ssg08',
  scar20: 'scar20',
  scar_20: 'scar20',
  g3sg1: 'g3sg1',
  aug: 'aug',
  sg556: 'sg556',
  sg553: 'sg556',
  sg_553: 'sg556',
  famas: 'famas',
  galilar: 'galilar',
  galil_ar: 'galilar',
  galil: 'galilar',
  mp9: 'mp9',
  mac10: 'mac10',
  mac_10: 'mac10',
  mp7: 'mp7',
  mp5sd: 'mp5sd',
  mp5_sd: 'mp5sd',
  ump45: 'ump45',
  ump_45: 'ump45',
  p90: 'p90',
  bizon: 'bizon',
  pp_bizon: 'bizon',
  nova: 'nova',
  xm1014: 'xm1014',
  mag7: 'mag7',
  mag_7: 'mag7',
  sawedoff: 'sawedoff',
  sawed_off: 'sawedoff',
  m249: 'm249',
  negev: 'negev',
  glock: 'glock',
  glock_18: 'glock',
  usp_silencer: 'usp_silencer',
  usp_silencer_off: 'usp_silencer_off',
  usp_s: 'usp_silencer',
  usp: 'usp_silencer',
  hkp2000: 'hkp2000',
  p2000: 'hkp2000',
  p250: 'p250',
  fiveseven: 'fiveseven',
  five_seven: 'fiveseven',
  tec9: 'tec9',
  tec_9: 'tec9',
  cz75a: 'cz75a',
  cz75_auto: 'cz75a',
  deagle: 'deagle',
  desert_eagle: 'deagle',
  elite: 'elite',
  dual_berettas: 'elite',
  revolver: 'revolver',
  r8_revolver: 'revolver',
  taser: 'taser',
  zeus_x27: 'taser',
  knife: 'knife',
  knife_t: 'knife_t',
  c4: 'c4',
  c4_explosive: 'c4',
  planted_c4: 'planted_c4',
  smokegrenade: 'smokegrenade',
  smoke_grenade: 'smokegrenade',
  smoke: 'smokegrenade',
  flashbang: 'flashbang',
  flash: 'flashbang',
  hegrenade: 'hegrenade',
  high_explosive_grenade: 'hegrenade',
  he: 'hegrenade',
  molotov: 'molotov',
  incgrenade: 'incgrenade',
  incendiary: 'incgrenade',
  incendiary_grenade: 'incgrenade',
  decoy: 'decoy',
  decoy_grenade: 'decoy',
  kevlar: 'kevlar',
  assaultsuit: 'assaultsuit',
  defuser: 'defuser',
};

/**
 * Resolves any raw CS2 weapon/grenade/equipment identifier into a key present in public/icons/cs2/.
 */
export function resolveCs2WeaponIconKey(weapon: string | undefined | null): string {
  const clean = String(weapon || 'knife')
    .trim()
    .toLowerCase()
    .replace(/^weapon_/, '')
    .replace(/[\s-]+/g, '_');

  if (WEAPON_ALIAS_MAP[clean]) return WEAPON_ALIAS_MAP[clean];
  if (clean.includes('knife') || clean.includes('bayonet') || clean.includes('karambit') || clean.includes('daggers')) {
    return 'knife';
  }
  if (clean.includes('m4a1') && clean.includes('silencer')) return 'm4a1_silencer';
  if (clean.includes('usp')) return 'usp_silencer';
  if (clean.includes('ak47')) return 'ak47';
  if (clean.includes('awp')) return 'awp';
  if (clean.includes('smoke')) return 'smokegrenade';
  if (clean.includes('flash')) return 'flashbang';
  if (clean.includes('incgren') || clean.includes('incend')) return 'incgrenade';
  if (clean.includes('molotov') || clean.includes('inferno')) return 'molotov';
  if (clean.includes('hegren')) return 'hegrenade';
  if (clean.includes('decoy')) return 'decoy';
  if (clean in CS2_ICON_RATIOS) return clean;
  return 'knife';
}

export function resolveGrenadeIconKey(type: GrenadeType): string {
  switch (type) {
    case 'smoke':
      return 'smokegrenade';
    case 'flash':
      return 'flashbang';
    case 'molotov':
      return 'molotov';
    case 'incendiary':
      return 'incgrenade';
    case 'he':
      return 'hegrenade';
    case 'decoy':
      return 'decoy';
  }
}

interface Cs2IconProps {
  name: string;
  className?: string;
  title?: string;
  style?: React.CSSProperties;
}

/**
 * Renders an official Valve CS2 Panorama monochrome SVG tinted via currentColor CSS mask.
 */
export const Cs2Icon: React.FC<Cs2IconProps> = ({ name, className = 'h-3.5', title, style }) => {
  const ratio = CS2_ICON_RATIOS[name] || 1.6;
  const src = `./icons/cs2/${name}.svg`;
  return (
    <span
      role="img"
      aria-label={title || name}
      title={title}
      className={`inline-block shrink-0 align-middle ${className}`}
      style={{
        aspectRatio: `${ratio}`,
        backgroundColor: 'currentColor',
        WebkitMaskImage: `url("${src}")`,
        maskImage: `url("${src}")`,
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
        ...style,
      }}
    />
  );
};

export function WeaponSilhouette({
  weapon,
  className = 'h-3.5',
}: {
  weapon: string;
  className?: string;
}) {
  const key = resolveCs2WeaponIconKey(weapon);
  return <Cs2Icon name={key} className={className} title={weapon} />;
}

export function GrenadeGlyph({
  type,
  className = 'h-3.5',
}: {
  type: GrenadeType;
  className?: string;
}) {
  return <Cs2Icon name={resolveGrenadeIconKey(type)} className={className} title={type} />;
}

export function ArmorIcon({
  hasHelmet,
  className = 'h-3.5',
}: {
  hasHelmet: boolean;
  className?: string;
}) {
  return (
    <Cs2Icon
      name={hasHelmet ? 'assaultsuit' : 'kevlar'}
      className={className}
      title={hasHelmet ? '防弹衣 + 头盔' : '半甲 (Kevlar)'}
    />
  );
}

export function DefuseKitIcon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="defuser" className={className} title="拆弹器 (Defuse Kit)" />;
}

export function C4Icon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="c4" className={className} title="C4 炸弹" />;
}

export function HeadshotIcon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="icon_headshot" className={className} title="爆头击杀" />;
}

export function WallbangIcon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="penetrate" className={className} title="穿墙击杀" />;
}

export function ThroughSmokeIcon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="smoke_kill" className={className} title="穿烟击杀" />;
}

export function NoScopeIcon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="noscope" className={className} title="盲狙击杀" />;
}

export function BlindKillIcon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="blind_kill" className={className} title="致盲状态击杀" />;
}

export function FlashAssistIcon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="flashbang_assist" className={className} title="闪光弹助攻" />;
}

export function InAirIcon({ className = 'h-3.5' }: { className?: string }) {
  return <Cs2Icon name="inairkill" className={className} title="空中击杀" />;
}
