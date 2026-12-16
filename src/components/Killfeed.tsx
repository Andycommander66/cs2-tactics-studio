import React from 'react';
import type { ReplayDemo, ReplayEvent } from '../types/replay';
import {
  BlindKillIcon,
  FlashAssistIcon,
  HeadshotIcon,
  NoScopeIcon,
  ThroughSmokeIcon,
  WallbangIcon,
  WeaponSilhouette,
} from './icons/CsIcons';

interface KillfeedProps {
  demo: ReplayDemo;
  events: ReplayEvent[];
  currentTick: number;
  onSelectKill?: (tick: number, attackerId?: number) => void;
}

export const Killfeed: React.FC<KillfeedProps> = ({
  demo,
  events,
  currentTick,
  onSelectKill,
}) => {
  const windowTicks = demo.meta.tickRate * 6;
  const recentKills = events
    .filter(
      (ev): ev is Extract<ReplayEvent, { type: 'kill' }> =>
        ev.type === 'kill' && ev.tick <= currentTick && ev.tick >= currentTick - windowTicks
    )
    .slice(-5);

  if (!recentKills.length) return null;

  const playerMap = new Map(demo.meta.players.map((p) => [p.id, p]));

  return (
    <div className="flex flex-col items-end gap-1.5" data-testid="killfeed-list">
      {recentKills.map((k, idx) => {
        const attacker = playerMap.get(k.attackerId);
        const victim = playerMap.get(k.victimId);
        const assister = k.assisterId ? playerMap.get(k.assisterId) : null;
        const aColor = k.attackerSide === 'CT' ? '#4DA6FF' : '#F0B232';
        const vColor = k.victimSide === 'CT' ? '#4DA6FF' : '#F0B232';

        return (
          <button
            type="button"
            key={`${k.tick}-${k.victimId}-${idx}`}
            onClick={() => onSelectKill?.(Math.max(0, k.tick - demo.meta.tickRate * 2), k.attackerId || undefined)}
            title={onSelectKill ? '点击回看该次击杀前 2 秒视角' : undefined}
            className={`flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded border text-[11px] sm:text-xs font-medium shadow-sm transition-colors max-w-[200px] sm:max-w-none ${
              onSelectKill
                ? 'pointer-events-auto cursor-pointer hover:border-[#F0B232]/80 hover:bg-[#161D29]'
                : 'pointer-events-none'
            }`}
            style={{
              backgroundColor: 'rgba(11, 14, 19, 0.90)',
              borderColor: 'rgba(229, 72, 77, 0.48)',
            }}
          >
            {k.blindKill && <BlindKillIcon className="h-3.5 text-slate-200" />}
            <span className="font-semibold" style={{ color: aColor }}>
              {attacker?.name || 'World'}
            </span>
            {assister && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                <span>+</span>
                {k.flashAssist && <FlashAssistIcon className="h-3 text-amber-300" />}
                <span>{assister.name}</span>
              </span>
            )}
            <WeaponSilhouette weapon={k.weapon} className="h-3.5 text-slate-100 mx-0.5" />
            {k.headshot && <HeadshotIcon className="h-3.5 text-[#EF4444]" />}
            {k.throughSmoke && <ThroughSmokeIcon className="h-3.5 text-slate-200" />}
            {k.wallbang && <WallbangIcon className="h-3.5 text-amber-300" />}
            {k.noScope && <NoScopeIcon className="h-3.5 text-sky-300" />}
            <span className="font-semibold" style={{ color: vColor }}>
              {victim?.name || 'Player'}
            </span>
          </button>
        );
      })}
    </div>
  );
};
