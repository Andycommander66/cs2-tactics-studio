import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ListVideo,
  Clapperboard,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import type { ReplayDemo, ReplayEvent, ReplayRound } from '../types/replay';
import { useStudioStore } from '../store/useStudioStore';
import { TacticalTooltip } from './TacticalTooltip';

interface ReplayTimelineProps {
  onMakeReview: () => void;
  demo: ReplayDemo;
  round: ReplayRound;
  currentTick: number;
  onSeekTick: (tick: number) => void;
}

const SPEEDS = [0.25, 0.5, 1, 2, 4];

export const ReplayTimeline: React.FC<ReplayTimelineProps> = ({
  demo,
  round,
  currentTick,
  onSeekTick, onMakeReview,
}) => {
  const en = useStudioStore(s => s.lang === 'en');
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const setIsPlaying = useStudioStore((s) => s.setIsPlaying);
  const autoNextRound = useStudioStore((s) => s.autoNextRound);
  const setAutoNextRound = useStudioStore((s) => s.setAutoNextRound);
  const playbackSpeed = useStudioStore((s) => s.playbackSpeed);
  const setPlaybackSpeed = useStudioStore((s) => s.setPlaybackSpeed);
  const selectedRoundIdx = useStudioStore((s) => s.selectedRoundIdx);
  const selectRound = useStudioStore((s) => s.selectRound);

  const tickRate = demo.meta.tickRate || 64;
  const span = Math.max(1, round.endTick - round.startTick);
  const progress = Math.min(1, Math.max(0, (currentTick - round.startTick) / span));

  const formatClock = (tick: number) => {
    const sec = Math.max(0, (tick - round.freezeEndTick) / tickRate);
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(1).padStart(4, '0');
    return `${m}:${s}`;
  };

  // Economy bar ratio
  const totalEq = Math.max(1, round.economy.ctEquip + round.economy.tEquip);
  const ctPct = (round.economy.ctEquip / totalEq) * 100;

  // Key timeline markers
  const markers = round.events.filter(
    (ev): ev is Extract<ReplayEvent, { type: 'kill' | 'bomb_planted' | 'bomb_defused' | 'bomb_exploded' }> =>
      ev.type === 'kill' ||
      ev.type === 'bomb_planted' ||
      ev.type === 'bomb_defused' ||
      ev.type === 'bomb_exploded'
  );

  return (
    <footer
      className="shrink-0 border-t px-2 sm:px-3 py-1.5 sm:py-2 flex flex-col gap-1.5 sm:gap-2 z-20"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {/* Top Row: Round Pills + Team Economy Bar */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-1 overflow-x-auto tactical-scroll pb-0.5 min-w-0 flex-1">
          {demo.rounds.map((r, idx) => {
            const active = idx === selectedRoundIdx;
            const winColor = r.winner === 'CT' ? 'var(--ct)' : 'var(--t)';
            return (
              <button
                key={r.number}
                onClick={() => selectRound(idx)}
                className={`h-6 px-2 rounded-xs border font-mono-num text-[11px] font-semibold flex items-center gap-1 shrink-0 transition-colors ${
                  active
                    ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                title={`第 ${r.number} 回合 (${r.winner} 胜 - ${r.reason})`}
              >
                <span>R{r.number}</span>
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: winColor }}
                />
              </button>
            );
          })}
        </div>

        {/* Team Equipment Value Bar */}
        <button type="button" data-testid="make-review" onClick={onMakeReview}
          className="inline-flex items-center gap-1 shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] px-2 h-7 text-xs font-semibold"
          title={en ? 'Create a review from this round' : '用当前回合制作双方讲解板'}>
          <Clapperboard size={14} stroke="var(--accent)"/>{en ? 'From demo' : 'Demo 制板'}
        </button>
        <div className="hidden md:flex items-center gap-2 shrink-0 font-mono-num text-[11px]">
          <span className="text-[var(--ct)] font-semibold">
            CT ${round.economy.ctEquip.toLocaleString()}
          </span>
          <div className="w-28 h-1.5 rounded-full overflow-hidden flex bg-[var(--bg-elevated)]">
            <div style={{ width: `${ctPct}%`, backgroundColor: 'var(--ct)' }} />
            <div style={{ width: `${100 - ctPct}%`, backgroundColor: 'var(--t)' }} />
          </div>
          <span className="text-[var(--t)] font-semibold">
            ${round.economy.tEquip.toLocaleString()} T
          </span>
        </div>
      </div>

      {/* Bottom Row: Transport Controls + Event Scrubber + Speed */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        {/* Playback Buttons */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <TacticalTooltip placement="top" title="上一回合" shortcut="[">
            <button
              onClick={() => selectRound(Math.max(0, selectedRoundIdx - 1))}
              disabled={selectedRoundIdx === 0}
              className="hidden sm:flex h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 items-center justify-center rounded hover:bg-[var(--bg-hover)] disabled:opacity-35 text-[var(--text-secondary)]"
            >
              <SkipBack className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="top" title="后退 3 秒" shortcut="←">
            <button
              onClick={() => onSeekTick(Math.max(round.startTick, currentTick - tickRate * 3))}
              className="hidden sm:flex h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <ChevronLeft className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="top" title={isPlaying ? '暂停复盘' : '播放复盘'} shortcut="Space">
            <button
              data-testid="replay-play-btn"
              onClick={() => setIsPlaying(!isPlaying)}
              className="w-[var(--play-btn)] h-[var(--play-btn)] rounded flex items-center justify-center bg-[#4DA6FF] hover:bg-[#3B8CE8] text-[#0B0E13] transition-colors shadow-sm"
            >
              {isPlaying ? (
                <Pause className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
              ) : (
                <Play className="w-[var(--ctl-icon)] h-[var(--ctl-icon)] ml-0.5" />
              )}
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="top" title="前进 3 秒" shortcut="→">
            <button
              onClick={() => onSeekTick(Math.min(round.endTick, currentTick + tickRate * 3))}
              className="hidden sm:flex h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <ChevronRight className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="top" title="下一回合" shortcut="]">
            <button
              onClick={() => selectRound(Math.min(demo.rounds.length - 1, selectedRoundIdx + 1))}
              disabled={selectedRoundIdx >= demo.rounds.length - 1}
              className="hidden sm:flex h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 items-center justify-center rounded hover:bg-[var(--bg-hover)] disabled:opacity-35 text-[var(--text-secondary)]"
            >
              <SkipForward className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="top" title="回到冻结结束">
            <button
              onClick={() => onSeekTick(round.freezeEndTick)}
              className="h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <RotateCcw className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="top" title="回合自动连播" desc="当前回合结束后自动连播下一回合">
            <button
              onClick={() => setAutoNextRound(!autoNextRound)}
              className={`h-[var(--ctl-h)] px-1.5 sm:px-2.5 rounded border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                autoNextRound
                  ? 'bg-[#4DA6FF]/20 border-[#4DA6FF]/60 text-[#93C5FD]'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ListVideo className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
              <span className="hidden sm:inline">连播</span>
            </button>
          </TacticalTooltip>
        </div>

        {/* Clock */}
        <div className="font-mono-num text-[11px] sm:text-xs font-semibold w-11 sm:w-14 text-right shrink-0">
          {formatClock(currentTick)}
        </div>

        {/* Interactive Scrubber with Event Markers (Pointer Events for touch & mouse) */}
        <div
          data-testid="replay-scrubber"
          className="relative flex-1 min-w-[80px] h-8 sm:h-7 flex items-center cursor-pointer group touch-none select-none"
          onPointerDown={(e) => {
            const el = e.currentTarget;
            const rect = el.getBoundingClientRect();
            const seekFromEvent = (clientX: number) => {
              const frac = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
              onSeekTick(Math.round(round.startTick + frac * span));
            };
            seekFromEvent(e.clientX);
            const onMove = (pe: PointerEvent) => seekFromEvent(pe.clientX);
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              window.removeEventListener('pointercancel', onUp);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onUp);
          }}
        >
          {/* Track */}
          <div
            className="w-full h-1.5 rounded-full overflow-hidden relative"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            {/* Freeze-time shade */}
            <div
              className="absolute inset-y-0 left-0 opacity-30 bg-slate-500"
              style={{
                width: `${((round.freezeEndTick - round.startTick) / span) * 100}%`,
              }}
            />
            {/* Progress */}
            <div
              className="h-full bg-[#4DA6FF]"
              style={{ width: `${progress * 100}%` }}
            />
          </div>

          {/* Key Event Pins */}
          {markers.map((ev, i) => {
            const pct = ((ev.tick - round.startTick) / span) * 100;
            const isBomb = ev.type !== 'kill';
            const color = isBomb
              ? '#EF4444'
              : ev.attackerSide === 'CT'
                ? '#4DA6FF'
                : '#F0B232';
            return (
              <div
                key={`${ev.type}-${ev.tick}-${i}`}
                className="absolute top-0.5 -translate-x-1/2 pointer-events-none"
                style={{ left: `${pct}%` }}
              >
                <div
                  className={isBomb ? 'w-2 h-2 rotate-45' : 'w-1.5 h-1.5 rounded-full'}
                  style={{ backgroundColor: color }}
                />
              </div>
            );
          })}

          {/* Playhead Thumb */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white border-2 border-[#4DA6FF] shadow pointer-events-none"
            style={{ left: `${progress * 100}%` }}
          />
        </div>

        {/* Speed Selector: compact cycle button on phones, full bar on sm+ */}
        <button
          type="button"
          onClick={() => {
            const idx = SPEEDS.indexOf(playbackSpeed);
            setPlaybackSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
          }}
          className="sm:hidden h-[var(--ctl-h)] px-2 rounded border font-mono-num text-[11px] font-bold shrink-0 bg-[#4DA6FF]/20 border-[#4DA6FF]/60 text-[#93C5FD]"
          title="切换播放倍速"
        >
          {playbackSpeed}x
        </button>
        <div
          className="hidden sm:flex items-center p-0.5 rounded border shrink-0"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {SPEEDS.map((sp) => (
            <button
              key={sp}
              onClick={() => setPlaybackSpeed(sp)}
              className={`h-[calc(var(--ctl-h)-4px)] px-2 rounded-xs font-mono-num text-[11px] font-semibold ${
                playbackSpeed === sp
                  ? 'bg-[#4DA6FF] text-[#0B0E13]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {sp}x
            </button>
          ))}
        </div>
      </div>
    </footer>
  );
};
