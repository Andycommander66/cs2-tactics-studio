import React from 'react';
import { Bomb, Eye, X } from 'lucide-react';
import { CS_MAPS } from '../data/maps';
import type { InterpolatedPlayer } from '../engine/ReplayRenderer';
import { computeC4StateAtTick } from '../engine/replayState';
import type { ReplayDemo, ReplayRound } from '../types/replay';

interface ReplayBroadcastHudProps {
  demo: ReplayDemo;
  round: ReplayRound;
  currentTick: number;
  players: InterpolatedPlayer[];
  followPlayerId: number | null;
  onClearFollow: () => void;
  onToggleCtHud?: () => void;
  onToggleTHud?: () => void;
}

export const ReplayBroadcastHud: React.FC<ReplayBroadcastHudProps> = ({
  demo,
  round,
  currentTick,
  players,
  followPlayerId,
  onClearFollow,
  onToggleCtHud,
  onToggleTHud,
}) => {
  const tickRate = demo.meta.tickRate || 64;
  const map = CS_MAPS[demo.meta.map];
  const c4 = computeC4StateAtTick(round, players, currentTick, map, tickRate);

  const ctAlive = players.filter((p) => p.side === 'CT' && p.alive).length;
  const tAlive = players.filter((p) => p.side === 'T' && p.alive).length;

  const isFreeze = currentTick < round.freezeEndTick;
  const elapsedSec = Math.max(0, (currentTick - round.freezeEndTick) / tickRate);
  const roundRemainSec = Math.max(0, 115 - elapsedSec);
  const freezeRemainSec = Math.max(0, (round.freezeEndTick - currentTick) / tickRate);

  const formatCountdown = (sec: number) => {
    const whole = Math.max(0, Math.ceil(sec));
    const m = Math.floor(whole / 60);
    const s = String(whole % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const bombRemain = c4.bombTimeRemaining ?? 0;
  const defuseRemain = c4.defuseTimeRemaining ?? 0;
  const canMakeDefuse =
    c4.status === 'defusing' && bombRemain >= Math.max(0, defuseRemain - 0.05);

  const followed = followPlayerId !== null ? players.find((p) => p.id === followPlayerId) : null;

  return (
    <div
      data-testid="replay-broadcast-hud"
      className="pointer-events-none flex flex-col items-center gap-1.5"
    >
      {/* Main Broadcast Score + Clock / C4 Pill */}
      <div
        className="flex items-center gap-1.5 sm:gap-2.5 px-2 sm:px-3 py-1 rounded-md border shadow-2xl font-mono-num studio-sheen"
        style={{
          backgroundColor: 'rgba(9, 13, 20, 0.92)',
          borderColor:
            c4.status === 'planted' || c4.status === 'defusing'
              ? 'rgba(239, 68, 68, 0.72)'
              : 'var(--border-strong)',
        }}
      >
        {/* CT Alive Pips (clickable on compact viewports to open CT HUD drawer) */}
        <button
          type="button"
          onClick={onToggleCtHud}
          className="pointer-events-auto flex items-center gap-1 rounded px-1 py-0.5 hover:bg-white/10 active:bg-white/15 transition-colors"
          title={`CT 存活 ${ctAlive} 人（点击展开/收起 CT 状态栏）`}
        >
          <span className="text-[10px] font-bold text-[#4DA6FF] mr-0.5">{ctAlive}</span>
          <div className="flex items-center gap-0.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <span
                key={idx}
                className={`w-1.5 h-3 rounded-xs ${
                  idx < ctAlive ? 'bg-[#4DA6FF]' : 'bg-slate-700/70'
                }`}
              />
            ))}
          </div>
        </button>

        {/* Center Clock or Live C4 Countdown */}
        {c4.status === 'planted' || c4.status === 'defusing' ? (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#EF4444]/18 text-[#FCA5A5] border border-[#EF4444]/40">
            <Bomb className="w-3.5 h-3.5 text-[#EF4444] animate-pulse" />
            <span className="text-xs font-extrabold tracking-wide">
              {c4.site || 'A'} · {bombRemain.toFixed(1)}s
            </span>
          </div>
        ) : c4.status === 'defused' ? (
          <div className="px-2 py-0.5 rounded bg-[#4DA6FF]/20 text-[#93C5FD] text-xs font-bold">
            已拆除 ({c4.site || ''})
          </div>
        ) : c4.status === 'exploded' ? (
          <div className="px-2 py-0.5 rounded bg-[#EF4444]/25 text-[#FCA5A5] text-xs font-bold">
            C4 已引爆 ({c4.site || ''})
          </div>
        ) : (
          <div className="px-2 text-center min-w-[54px]">
            <span
              className={`text-xs font-bold ${
                isFreeze
                  ? 'text-[#38BDF8]'
                  : roundRemainSec < 15
                    ? 'text-[#F87171]'
                    : 'text-slate-100'
              }`}
            >
              {isFreeze ? `冻结 ${freezeRemainSec.toFixed(0)}s` : formatCountdown(roundRemainSec)}
            </span>
          </div>
        )}

        {/* T Alive Pips (clickable on compact viewports to open T HUD drawer) */}
        <button
          type="button"
          onClick={onToggleTHud}
          className="pointer-events-auto flex items-center gap-1 rounded px-1 py-0.5 hover:bg-white/10 active:bg-white/15 transition-colors"
          title={`T 存活 ${tAlive} 人（点击展开/收起 T 状态栏）`}
        >
          <div className="flex items-center gap-0.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <span
                key={idx}
                className={`w-1.5 h-3 rounded-xs ${
                  idx < tAlive ? 'bg-[#F0B232]' : 'bg-slate-700/70'
                }`}
              />
            ))}
          </div>
          <span className="text-[10px] font-bold text-[#F0B232] ml-0.5">{tAlive}</span>
        </button>
      </div>

      {/* Defuse Feasibility Indicator */}
      {c4.status === 'defusing' && (
        <div
          className={`px-2.5 py-0.5 rounded border font-mono-num text-[11px] font-bold shadow ${
            canMakeDefuse
              ? 'bg-[#10B981]/20 border-[#10B981]/60 text-[#6EE7B7]'
              : 'bg-[#EF4444]/25 border-[#EF4444]/70 text-[#FCA5A5]'
          }`}
        >
          {c4.defuseDuration === 5 ? '5s 雷钳拆弹' : '10s 无钳拆弹'} ·{' '}
          {defuseRemain.toFixed(1)}s · {canMakeDefuse ? '时间充足 ✓' : '时间不足 ✕'}
        </div>
      )}

      {/* POV Follow Banner */}
      {followed && (
        <div
          className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-0.5 rounded border text-[11px]"
          style={{
            backgroundColor: 'rgba(11, 14, 19, 0.9)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <Eye className="w-3 h-3 text-[#38BDF8]" />
          <span className="text-slate-200 font-medium">
            视角跟随：<strong style={{ color: followed.side === 'CT' ? '#4DA6FF' : '#F0B232' }}>{followed.name}</strong>
          </span>
          <button
            onClick={onClearFollow}
            className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white"
            title="退出第一视角跟随"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
