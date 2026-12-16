import React, { useMemo } from 'react';
import { Award, BarChart3, X } from 'lucide-react';
import { computeMatchAnalytics, type PlayerMatchStats } from '../engine/matchAnalytics';
import { useStudioStore } from '../store/useStudioStore';
import type { ReplayDemo } from '../types/replay';

interface MatchStatsDrawerProps {
  demo?: ReplayDemo;
}

const BUY_COLORS: Record<string, string> = {
  全买: 'bg-[#30A46C]/20 text-[#6EE7B7] border-[#30A46C]/40',
  半起: 'bg-[#3B82F6]/20 text-[#93C5FD] border-[#3B82F6]/40',
  强起: 'bg-[#F0B232]/20 text-[#FCD34D] border-[#F0B232]/40',
  ECO: 'bg-[#E5484D]/20 text-[#FCA5A5] border-[#E5484D]/40',
  手枪局: 'bg-slate-600/30 text-slate-200 border-slate-500/40',
};

export const MatchStatsDrawer: React.FC<MatchStatsDrawerProps> = ({ demo }) => {
  const open = useStudioStore((s) => s.statsDrawerOpen);
  const setOpen = useStudioStore((s) => s.setStatsDrawerOpen);
  const selectedRoundIdx = useStudioStore((s) => s.selectedRoundIdx);
  const selectRound = useStudioStore((s) => s.selectRound);

  const analytics = useMemo(() => (demo ? computeMatchAnalytics(demo) : null), [demo]);

  if (!open || !demo || !analytics) return null;

  const ctPlayers = analytics.players.filter((p) => p.initialSide === 'CT');
  const tPlayers = analytics.players.filter((p) => p.initialSide === 'T');

  const renderPlayerTable = (title: string, sideColor: string, list: PlayerMatchStats[]) => (
    <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] overflow-hidden">
      <div
        className="px-3 py-1.5 border-b border-[var(--border-subtle)] text-xs font-bold flex items-center justify-between"
        style={{ color: sideColor }}
      >
        <span>{title}</span>
        <span className="text-[10px] font-normal text-[var(--text-muted)]">
          统计覆盖 {analytics.totalRounds} 回合
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse font-mono-num text-[11px]">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <th className="py-1.5 px-2.5 font-sans font-semibold">选手</th>
              <th className="py-1.5 px-2 text-right">K</th>
              <th className="py-1.5 px-2 text-right">D</th>
              <th className="py-1.5 px-2 text-right">A</th>
              <th className="py-1.5 px-2 text-right">+/-</th>
              <th className="py-1.5 px-2 text-right">ADR</th>
              <th className="py-1.5 px-2 text-right">HS%</th>
              <th className="py-1.5 px-2 text-right" title="首杀">FK</th>
              <th className="py-1.5 px-2 text-right" title="闪光助攻">FA</th>
              <th className="py-1.5 px-2.5 text-right" title="投掷道具数">道具</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr
                key={p.id}
                className="border-b last:border-b-0 border-[var(--border-subtle)]/60 hover:bg-[var(--bg-hover)]"
              >
                <td className="py-1.5 px-2.5 font-sans font-medium text-[var(--text-primary)] truncate max-w-[140px]">
                  {p.name}
                </td>
                <td className="py-1.5 px-2 text-right font-bold">{p.kills}</td>
                <td className="py-1.5 px-2 text-right text-[var(--text-secondary)]">{p.deaths}</td>
                <td className="py-1.5 px-2 text-right text-[var(--text-secondary)]">{p.assists}</td>
                <td
                  className={`py-1.5 px-2 text-right font-semibold ${
                    p.kdDiff > 0
                      ? 'text-[#30A46C]'
                      : p.kdDiff < 0
                        ? 'text-[#E5484D]'
                        : 'text-[var(--text-muted)]'
                  }`}
                >
                  {p.kdDiff > 0 ? `+${p.kdDiff}` : p.kdDiff}
                </td>
                <td className="py-1.5 px-2 text-right font-bold text-[#F0B232]">{p.adr}</td>
                <td className="py-1.5 px-2 text-right">{p.hsPct}%</td>
                <td className="py-1.5 px-2 text-right">{p.openingKills}</td>
                <td className="py-1.5 px-2 text-right">{p.flashAssists}</td>
                <td className="py-1.5 px-2.5 text-right text-[var(--text-secondary)]">{p.utilityThrown}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div
      data-testid="match-stats-drawer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-4xl max-h-[88dvh] rounded border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#F0B232]" />
            <h2 className="text-sm font-bold">{demo.title} · 对局数据分析面板</h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-4 flex flex-col gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {renderPlayerTable(`初始 CT 方 (${demo.meta.teams.ct})`, '#4DA6FF', ctPlayers)}
            {renderPlayerTable(`初始 T 方 (${demo.meta.teams.t})`, '#F0B232', tPlayers)}
          </div>

          {/* Round Economy & Outcome Breakdown (click any row to jump) */}
          <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] overflow-hidden">
            <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#F0B232]" />
                回合经济分级与胜负明细（点击任意回合直接跳转）
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono-num text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="py-1.5 px-2.5">回合</th>
                    <th className="py-1.5 px-2">比分</th>
                    <th className="py-1.5 px-2">胜方 / 方式</th>
                    <th className="py-1.5 px-2">CT 经济</th>
                    <th className="py-1.5 px-2">T 经济</th>
                    <th className="py-1.5 px-2 text-center">下包点</th>
                    <th className="py-1.5 px-2.5 text-right">击杀</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.rounds.map((r) => {
                    const isCur = r.roundIdx === selectedRoundIdx;
                    return (
                      <tr
                        key={r.number}
                        onClick={() => {
                          selectRound(r.roundIdx);
                          setOpen(false);
                        }}
                        className={`border-b last:border-b-0 border-[var(--border-subtle)]/60 cursor-pointer transition-colors ${
                          isCur ? 'bg-[#F0B232]/15' : 'hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <td className="py-1.5 px-2.5 font-bold">R{r.number}</td>
                        <td className="py-1.5 px-2">
                          {r.score[0]} : {r.score[1]}
                        </td>
                        <td className="py-1.5 px-2">
                          <span
                            className="font-bold mr-1.5"
                            style={{ color: r.winner === 'CT' ? '#4DA6FF' : '#F0B232' }}
                          >
                            {r.winner}
                          </span>
                          <span className="text-[10px] text-[var(--text-secondary)] font-sans">
                            {r.reason}
                          </span>
                        </td>
                        <td className="py-1.5 px-2">
                          <span className="text-[#4DA6FF] mr-1.5">${r.ctEquip.toLocaleString()}</span>
                          <span className={`px-1 py-0.2 rounded-xs border text-[9px] font-sans ${BUY_COLORS[r.ctBuy]}`}>
                            {r.ctBuy}
                          </span>
                        </td>
                        <td className="py-1.5 px-2">
                          <span className="text-[#F0B232] mr-1.5">${r.tEquip.toLocaleString()}</span>
                          <span className={`px-1 py-0.2 rounded-xs border text-[9px] font-sans ${BUY_COLORS[r.tBuy]}`}>
                            {r.tBuy}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-center font-bold">
                          {r.plantSite ? (
                            <span className="px-1.5 py-0.5 rounded-xs bg-[#EF4444]/20 text-[#FCA5A5]">
                              {r.plantSite}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]">-</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">{r.killCount}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
