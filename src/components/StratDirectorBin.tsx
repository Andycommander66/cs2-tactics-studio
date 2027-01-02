import React, { useMemo, useState } from 'react';
import {
  Bomb,
  Crosshair,
  Footprints,
  GripVertical,
  PauseCircle,
  Search,
  Shield,
  Users,
  Zap,
} from 'lucide-react';
import { MAP_FORMATIONS } from '../data/formations';
import { PRO_LINEUPS } from '../data/proLineups';
import { CS_MAPS } from '../data/maps';
import { assignAndRouteThrower } from '../engine/stratChoreography';
import { splitActorMovementAtTime, type TeamBuyPresetKind } from '../engine/timelineClips';
import { useStudioStore } from '../store/useStudioStore';
import type { GrenadeType } from '../types/replay';
import type { StratLineup } from '../types/strat';
import { GrenadeGlyph } from './icons/CsIcons';

export const BIN_DRAG_MIME = 'application/x-cs2-bin-item';

export type BinDragPayload =
  | { kind: 'lineup'; lineup: StratLineup }
  | {
      kind: 'action';
      actionId: 'hold_2_5' | 'hold_4_0' | 'peek_1_0' | 'plant_c4' | 'toggle_walk';
      label: string;
    };

const ACTION_PRESETS: {
  id: 'hold_2_5' | 'hold_4_0' | 'peek_1_0' | 'plant_c4' | 'toggle_walk';
  label: string;
  desc: string;
  badge: string;
  color: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'hold_2_5',
    label: '架枪驻留 2.5s',
    desc: '在当前时刻原地停住架枪 2.5 秒',
    badge: '2.5s',
    color: 'var(--ae-hold)',
    icon: PauseCircle,
  },
  {
    id: 'hold_4_0',
    label: '长架枪口 4.0s',
    desc: '卡住关键过点或防前压 4.0 秒',
    badge: '4.0s',
    color: 'var(--ae-hold)',
    icon: Shield,
  },
  {
    id: 'peek_1_0',
    label: '探头拉枪 Peek',
    desc: '1.0 秒对枪晃身动作停顿块',
    badge: '1.0s',
    color: 'var(--ae-amber)',
    icon: Zap,
  },
  {
    id: 'plant_c4',
    label: '安放 C4 下包',
    desc: '标准 3.2 秒下包读条驻留块',
    badge: '3.2s',
    color: 'var(--danger)',
    icon: Bomb,
  },
  {
    id: 'toggle_walk',
    label: '静步摸点',
    desc: '切换抵达该段路的移动为 130u/s 静步',
    badge: '130u/s',
    color: 'var(--ae-walk)',
    icon: Footprints,
  },
];

const TEAM_BUY_ITEMS: {
  id: TeamBuyPresetKind;
  testId: string;
  label: string;
  desc: string;
}[] = [
  {
    id: 'standard_1awp4rifle',
    testId: 'team-buy-standard',
    label: '1 狙 4 步标准长枪',
    desc: '5 号位配 AWP，其余全装步枪 + 满配道具',
  },
  {
    id: 'five_rifles_exec',
    testId: 'team-buy-exec',
    label: '5 步枪满道具爆弹',
    desc: '5 人全甲 AK/M4 + 烟火闪雷齐全',
  },
  {
    id: 'smg_force',
    testId: 'team-buy-smg',
    label: '半起冲锋强攻',
    desc: '全甲 MAC-10 / MP9 搭配快攻道具',
  },
  {
    id: 'deagle_eco',
    testId: 'team-buy-deagle',
    label: '强起沙鹰翻盘',
    desc: '半甲沙鹰 + 单闪光',
  },
  {
    id: 'pistol_round',
    testId: 'team-buy-pistol',
    label: '标准手枪局',
    desc: '默认手枪配烟闪 / CT 拆弹器',
  },
];

export const StratDirectorBin: React.FC = () => {
  const [tab, setTab] = useState<'lineups' | 'actions' | 'squad'>('lineups');
  const [typeFilter, setTypeFilter] = useState<'all' | GrenadeType>('all');
  const [query, setQuery] = useState('');
  const [tradeLeaderId, setTradeLeaderId] = useState<string>('');

  const mapId = useStudioStore((s) => s.mapId);
  const strats = useStudioStore((s) => s.strats);
  const activeStratId = useStudioStore((s) => s.activeStratId);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const stratCurrentTime = useStudioStore((s) => s.stratCurrentTime);
  const autoNav = useStudioStore((s) => s.autoNav);
  const smoothPaths = useStudioStore((s) => s.smoothPaths);
  const updateActiveStrat = useStudioStore((s) => s.updateActiveStrat);
  const setSelectedUtilityId = useStudioStore((s) => s.setSelectedUtilityId);
  const setStratCurrentTime = useStudioStore((s) => s.setStratCurrentTime);
  const applyFormation = useStudioStore((s) => s.applyFormation);
  const applyBuddyTradeRoute = useStudioStore((s) => s.applyBuddyTradeRoute);
  const applyTeamBuyPreset = useStudioStore((s) => s.applyTeamBuyPreset);
  const setTimelineSelection = useStudioStore((s) => s.setTimelineSelection);

  const strat = strats.find((s) => s.id === activeStratId);
  const lineups = PRO_LINEUPS[mapId] || [];
  const formations = MAP_FORMATIONS[mapId] || [];

  const filteredLineups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lineups.filter((l) => {
      if (typeFilter !== 'all' && l.type !== typeFilter) return false;
      if (!q) return true;
      return `${l.title} ${l.note} ${l.type}`.toLowerCase().includes(q);
    });
  }, [lineups, typeFilter, query]);

  const targetActor =
    strat?.actors.find((a) => a.id === selectedActorId) || strat?.actors[0] || null;
  const effectiveLeaderId =
    tradeLeaderId && strat?.actors.some((a) => a.id === tradeLeaderId)
      ? tradeLeaderId
      : strat?.actors.find((a) => a.id !== targetActor?.id)?.id || '';

  const applyLineupAtPlayhead = (lineup: StratLineup) => {
    if (!strat) return;
    const actorId = targetActor?.id || '';
    const newId = `u-${Date.now().toString(36)}`;
    const dur =
      lineup.type === 'smoke' ? 18 : lineup.type === 'molotov' || lineup.type === 'incendiary' ? 7 : 0.7;
    const tNow = Math.round(stratCurrentTime * 10) / 10;
    updateActiveStrat((prev) => {
      const base = {
        ...prev,
        utilities: [
          ...prev.utilities,
          {
            id: newId,
            type: lineup.type,
            actorId,
            tThrow: tNow,
            flightSec: 1.8,
            durationSec: dur,
            from: [...lineup.from] as [number, number, number],
            to: [...lineup.to] as [number, number, number],
            label: lineup.title,
            throwType: lineup.throwType,
            note: lineup.note,
            imageUrl: lineup.imageUrl,
          },
        ],
      };
      if (!actorId) return base;
      const routed = assignAndRouteThrower(base, newId, actorId, {
        map: CS_MAPS[prev.map] || CS_MAPS[mapId],
        autoNav,
        smoothPaths,
        autoRoute: true,
      });
      const placed = routed.utilities.find((u) => u.id === newId);
      if (placed) setStratCurrentTime(placed.tThrow);
      return routed;
    });
    setSelectedUtilityId(newId);
    setTimelineSelection([`u:${newId}`]);
  };

  const applyActionAtPlayhead = (actionId: (typeof ACTION_PRESETS)[number]['id']) => {
    if (!strat || !targetActor) return;
    const map = CS_MAPS[strat.map] || CS_MAPS[mapId];
    if (actionId === 'toggle_walk') {
      updateActiveStrat((prev) => {
        const res = splitActorMovementAtTime(prev, targetActor.id, stratCurrentTime, {
          map,
          autoNav,
          smoothPaths,
        });
        if (res.kIdx < 0) return prev;
        return {
          ...res.strat,
          actors: res.strat.actors.map((a) =>
            a.id === targetActor.id
              ? {
                  ...a,
                  keyframes: a.keyframes.map((k, idx) =>
                    idx === res.kIdx ? { ...k, walk: k.walk ? undefined : true } : k
                  ),
                }
              : a
          ),
        };
      });
      return;
    }

    const cfg: Record<'hold_2_5' | 'hold_4_0' | 'peek_1_0' | 'plant_c4', { hold: number; action: 'hold' | 'peek' | 'plant' }> = {
      hold_2_5: { hold: 2.5, action: 'hold' },
      hold_4_0: { hold: 4.0, action: 'hold' },
      peek_1_0: { hold: 1.0, action: 'peek' },
      plant_c4: { hold: 3.2, action: 'plant' },
    };
    const item = cfg[actionId];
    updateActiveStrat((prev) => {
      const res = splitActorMovementAtTime(prev, targetActor.id, stratCurrentTime, {
        map,
        autoNav,
        smoothPaths,
        insertHoldSec: item.hold,
        action: item.action,
        ripple: true,
      });
      if (res.kIdx >= 0) setTimelineSelection([`kf:${targetActor.id}:${res.kIdx}`]);
      return res.strat;
    });
  };

  return (
    <aside
      data-testid="strat-director-bin"
      className="w-full h-full flex flex-col min-h-0 overflow-hidden select-none"
      style={{ backgroundColor: 'var(--bg-panel)' }}
    >
      {/* Tabs */}
      <div
        className="grid grid-cols-3 gap-0.5 p-1 border-b shrink-0 text-[11px] font-semibold"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
      >
        {[
          { id: 'lineups' as const, label: '道具库', icon: Crosshair },
          { id: 'actions' as const, label: '动作块', icon: Zap },
          { id: 'squad' as const, label: '阵容配装', icon: Users },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`bin-tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`h-7 rounded flex items-center justify-center gap-1 transition-colors ${
              tab === t.id
                ? 'bg-[var(--bg-panel)] text-[var(--work-ink)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <t.icon className="w-3 h-3" />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Hint bar */}
      <div
        className="px-2 py-1 border-b text-[10px] text-[var(--text-muted)] flex items-center justify-between gap-1 shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <span className="truncate">
          {targetActor ? `目标：#${targetActor.slot} ${targetActor.label}` : '请先选中队员'}
        </span>
        <span className="font-mono-num shrink-0">{stratCurrentTime.toFixed(1)}s</span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto tactical-scroll p-2 flex flex-col gap-2">
        {tab === 'lineups' && (
          <>
            <label className="flex items-center gap-1.5 px-2 h-7 rounded border border-[var(--border-default)] bg-[var(--bg-app)]">
              <Search className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索点位或报点..."
                className="flex-1 min-w-0 bg-transparent text-[11px] outline-none"
              />
            </label>
            <div className="flex items-center gap-1 text-[10px]">
              {(
                [
                  ['all', '全部'],
                  ['smoke', '烟'],
                  ['molotov', '火'],
                  ['flash', '闪'],
                  ['he', '雷'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTypeFilter(id)}
                  className={`flex-1 h-6 rounded border font-medium transition-colors ${
                    typeFilter === id
                      ? 'border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--work-ink)] font-bold'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              可直接拖到下方任意队员轨道或地图画布上
            </div>
            <div className="flex flex-col gap-1.5">
              {filteredLineups.map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    const payload: BinDragPayload = { kind: 'lineup', lineup: item };
                    e.dataTransfer.setData(BIN_DRAG_MIME, JSON.stringify(payload));
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]/60 cursor-grab active:cursor-grabbing flex flex-col gap-1.5 transition-colors"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GripVertical className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                    <GrenadeGlyph type={item.type} className="h-3 shrink-0" />
                    <span className="text-[11px] font-semibold truncate">{item.title}</span>
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] line-clamp-2 leading-snug">
                    {item.note}
                  </div>
                  <button
                    type="button"
                    data-testid={`bin-apply-lineup-${item.id}`}
                    onClick={() => applyLineupAtPlayhead(item)}
                    className="h-6 rounded border border-[var(--ae-hold)] bg-[var(--ae-hold-dim)] text-[10px] font-semibold hover:brightness-95"
                    style={{ color: 'var(--ae-hold)' }}
                  >
                    + 投掷上轨（自动跑位）
                  </button>
                </div>
              ))}
              {filteredLineups.length === 0 && (
                <div className="py-6 text-center text-[11px] text-[var(--text-muted)]">
                  当前地图暂无匹配道具素材
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'actions' && (
          <>
            <div className="text-[10px] text-[var(--text-muted)]">
              拖到时间轴队员轨道，或点击直接插入当前播放头
            </div>
            <div className="flex flex-col gap-1.5">
              {ACTION_PRESETS.map((act) => (
                <div
                  key={act.id}
                  draggable
                  onDragStart={(e) => {
                    const payload: BinDragPayload = {
                      kind: 'action',
                      actionId: act.id,
                      label: act.label,
                    };
                    e.dataTransfer.setData(BIN_DRAG_MIME, JSON.stringify(payload));
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]/60 cursor-grab active:cursor-grabbing flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold min-w-0">
                      <act.icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{act.label}</span>
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded-xs font-mono-num text-[9px] font-bold shrink-0"
                      style={{ color: act.color, border: `1px solid ${act.color}` }}
                    >
                      {act.badge}
                    </span>
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)]">{act.desc}</div>
                  <button
                    type="button"
                    data-testid={`bin-apply-action-${act.id}`}
                    disabled={!targetActor}
                    onClick={() => applyActionAtPlayhead(act.id)}
                    className="h-6 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[10px] font-medium disabled:opacity-40"
                  >
                    在 {stratCurrentTime.toFixed(1)}s 插入到 #{targetActor?.slot || '?'}
                  </button>
                </div>
              ))}
            </div>

            {/* Buddy Trade Follow Generator */}
            {strat && strat.actors.length >= 2 && targetActor && (
              <div className="mt-1 p-2 rounded border border-[var(--ae-amber)]/50 bg-[var(--ae-amber-dim)] flex flex-col gap-1.5">
                <div className="text-[11px] font-bold" style={{ color: 'var(--ae-amber)' }}>
                  双人跟进补枪模板 (+0.8s)
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">
                  自动复制突破手走位路线到当前队员，并错开 0.8s 保持侧后身位。
                </div>
                <div className="flex items-center gap-1">
                  <select
                    value={effectiveLeaderId}
                    onChange={(e) => setTradeLeaderId(e.target.value)}
                    className="flex-1 min-w-0 h-6 px-1 rounded border border-[var(--border-default)] bg-[var(--bg-panel)] text-[10px] outline-none"
                  >
                    {strat.actors
                      .filter((a) => a.id !== targetActor.id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          跟随 #{a.slot} {a.label}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    data-testid="bin-apply-buddy-trade"
                    disabled={!effectiveLeaderId}
                    onClick={() => applyBuddyTradeRoute(effectiveLeaderId, targetActor.id, 0.8)}
                    className="h-6 px-2 rounded bg-[#F0B232] text-[#0B0E13] text-[10px] font-bold shrink-0"
                  >
                    套用
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'squad' && (
          <>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              全队一键起枪配装
            </div>
            <div className="flex flex-col gap-1">
              {TEAM_BUY_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={item.testId}
                  onClick={() => applyTeamBuyPreset(item.id)}
                  className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-left flex flex-col gap-0.5 transition-colors"
                >
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                    {item.label}
                  </span>
                  <span className="text-[10px] text-[var(--text-secondary)]">{item.desc}</span>
                </button>
              ))}
            </div>

            <div className="mt-2 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              5 人默认布阵 ({formations.length})
            </div>
            <div className="flex flex-col gap-1">
              {formations.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => applyFormation(f.id)}
                  className="px-2 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] flex items-center justify-between text-[11px]"
                >
                  <span className="font-medium truncate">{f.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-xs font-mono-num text-[9px] font-bold shrink-0 ${
                      f.side === 'CT'
                        ? 'bg-[var(--ct-dim)] text-[var(--ct)]'
                        : 'bg-[var(--t-dim)] text-[var(--t)]'
                    }`}
                  >
                    {f.side}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
