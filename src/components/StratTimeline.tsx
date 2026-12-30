import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Plus, Repeat, RotateCcw } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { StratDocument } from '../types/strat';
import { TacticalTooltip } from './TacticalTooltip';

interface StratTimelineProps {
  strat: StratDocument;
  currentTime: number;
  onSeekTime: (t: number) => void;
}

export const StratTimeline: React.FC<StratTimelineProps> = ({
  strat,
  currentTime,
  onSeekTime,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  const isPlaying = useStudioStore((s) => s.isPlaying);
  const setIsPlaying = useStudioStore((s) => s.setIsPlaying);
  const playbackSpeed = useStudioStore((s) => s.playbackSpeed);
  const setPlaybackSpeed = useStudioStore((s) => s.setPlaybackSpeed);
  const stratLoop = useStudioStore((s) => s.stratLoop);
  const setStratLoop = useStudioStore((s) => s.setStratLoop);
  const loopPhaseId = useStudioStore((s) => s.loopPhaseId);
  const setLoopPhaseId = useStudioStore((s) => s.setLoopPhaseId);
  const stratViewMode = useStudioStore((s) => s.stratViewMode);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const setSelectedActorId = useStudioStore((s) => s.setSelectedActorId);
  const selectedWaypointIdx = useStudioStore((s) => s.selectedWaypointIdx);
  const selectedUtilityId = useStudioStore((s) => s.selectedUtilityId);
  const setSelectedUtilityId = useStudioStore((s) => s.setSelectedUtilityId);
  const updateActiveStrat = useStudioStore((s) => s.updateActiveStrat);
  const commitStratSnapshot = useStudioStore((s) => s.commitStratSnapshot);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const duration = Math.max(0.01, strat.duration);
  const pct = Math.min(100, Math.max(0, (currentTime / duration) * 100));

  const currentPhaseIdx = strat.phases.findIndex(
    (ph) => currentTime >= ph.start - 0.05 && currentTime <= ph.end + 0.05
  );
  const activePhase = currentPhaseIdx >= 0 ? strat.phases[currentPhaseIdx] : strat.phases[0];

  const startHorizontalDrag = React.useCallback((
    e: React.PointerEvent,
    onMoveTime: (newSec: number) => void,
    onDone?: () => void
  ) => {
    e.stopPropagation();
    dragCleanupRef.current?.();
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const computeTime = (cx: number) => {
      const frac = Math.min(1, Math.max(0, (cx - rect.left) / Math.max(1, rect.width)));
      return Math.round(frac * duration * 10) / 10;
    };
    const handleMove = (pe: PointerEvent) => onMoveTime(computeTime(pe.clientX));
    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      dragCleanupRef.current = null;
    };
    const handleUp = () => {
      cleanup();
      onDone?.();
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  }, [duration]);

  // Advancing the playhead should not rebuild thousands of draggable keyframes.
  const actorTracks = React.useMemo(() => strat.review ? (
    <div className="h-7 relative rounded bg-[var(--bg-elevated)]">
      {strat.review.moments.map(m => (
        <button key={m.id} type="button" title={m.at.toFixed(2) + 's · ' + m.title}
          className="absolute w-2 h-2 -translate-x-1/2 hover:ring-2 hover:z-10 rounded-full"
          style={{
            left: (m.at / duration) * 100 + '%',
            top: m.kind === 'utility' ? 16 : 4,
            background: m.kind === 'kill' ? 'var(--danger)' : m.kind === 'utility' ? 'var(--ct)' : 'var(--t)',
          }}
          onPointerDown={e => e.stopPropagation()}
          onClick={() => { setIsPlaying(false); onSeekTime(m.at); }}
        />
      ))}
    </div>
  ) : (
    <div className="flex flex-col gap-0.5">
      {strat.actors.map((actor) => {
        const isSel = actor.id === selectedActorId;
        const actorUtils = strat.utilities.filter((u) => u.actorId === actor.id);
        return (
          <div
            key={actor.id}
            onClick={(ev) => {
              ev.stopPropagation();
              setSelectedActorId(actor.id);
            }}
            className={`${strat.actors.length > 5 ? 'h-1.5' : 'h-3'} relative rounded-xs ${
              isSel ? 'bg-[var(--bg-active)]' : 'bg-[var(--bg-elevated)]'
            }`}
          >
            {stratViewMode === 'present' && actor.keyframes.length > 96 ? (
              <div className="absolute inset-y-1 rounded-full opacity-60"
                title={actor.label + ' · ' + actor.keyframes.length + ' KF'}
                style={{
                  left: (actor.keyframes[0].t / duration) * 100 + '%',
                  width: ((actor.keyframes[actor.keyframes.length - 1].t - actor.keyframes[0].t) / duration) * 100 + '%',
                  backgroundColor: actor.side === 'CT' ? 'var(--ct)' : 'var(--t)',
                }}
              />
            ) : actor.keyframes.map((kf, kIdx) => {
              const isWpSel = isSel && selectedWaypointIdx === kIdx;
              return (
              <div
                key={kIdx}
                onPointerDown={(e) => {
                  if (stratViewMode !== 'edit') return;
                  setSelectedActorId(actor.id, kIdx);
                  const beforeDoc = useStudioStore
                    .getState()
                    .strats.find((st) => st.id === strat.id);
                  startHorizontalDrag(
                    e,
                    (newSec) => {
                      const clamped = Math.min(duration, Math.max(0, newSec));
                      updateActiveStrat(
                        (prev) => ({
                          ...prev,
                          actors: prev.actors.map((a) => {
                            if (a.id !== actor.id) return a;
                            const nextKfs = actor.keyframes.map((item, idx) =>
                              idx === kIdx ? { ...item, t: clamped } : item
                            );
                            nextKfs.sort((a1, a2) => a1.t - a2.t);
                            return { ...a, keyframes: nextKfs };
                          }),
                        }),
                        'preview'
                      );
                      onSeekTime(clamped);
                    },
                    () => {
                      if (beforeDoc) commitStratSnapshot(beforeDoc);
                    }
                  );
                }}
                className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rotate-45 z-10 ${
                  isWpSel ? 'w-2.5 h-2.5 ring-2 ring-[#F0B232]' : 'w-2 h-2'
                } ${stratViewMode === 'edit' ? 'cursor-ew-resize hover:scale-125' : ''}`}
                style={{
                  left: `${(kf.t / duration) * 100}%`,
                  backgroundColor: isWpSel ? '#F0B232' : actor.side === 'CT' ? 'var(--ct)' : 'var(--t)',
                }}
                title={`${actor.label} 点#${kIdx + 1} (${kf.t.toFixed(1)}s${stratViewMode === 'edit' ? '，点击选中 / 左右拖拽调时机' : ''})`}
              />
              );
            })}
            {actorUtils.map((u) => {
              const isUSel = selectedUtilityId === u.id;
              return (
              <div
                key={u.id}
                data-testid={`timeline-util-${u.id}`}
                onPointerDown={(e) => {
                  if (stratViewMode !== 'edit') return;
                  setSelectedUtilityId(u.id);
                  const beforeDoc = useStudioStore
                    .getState()
                    .strats.find((st) => st.id === strat.id);
                  startHorizontalDrag(
                    e,
                    (newSec) => {
                      const clamped = Math.min(duration - 0.5, Math.max(0, newSec));
                      updateActiveStrat(
                        (prev) => ({
                          ...prev,
                          utilities: prev.utilities.map((item) =>
                            item.id === u.id
                              ? {
                                  ...item,
                                  tThrow: clamped,
                                  label: /@\s*\d+(\.\d+)?s$/.test(item.label)
                                    ? item.label.replace(/@\s*\d+(\.\d+)?s$/, `@ ${clamped.toFixed(1)}s`)
                                    : item.label,
                                }
                              : item
                          ),
                        }),
                        'preview'
                      );
                      onSeekTime(clamped);
                    },
                    () => {
                      if (beforeDoc) commitStratSnapshot(beforeDoc);
                    }
                  );
                }}
                className={`absolute top-1/2 -translate-y-1/2 h-2 rounded-full opacity-90 z-10 ${
                  isUSel ? 'ring-2 ring-white scale-y-125' : ''
                } ${stratViewMode === 'edit' ? 'cursor-ew-resize hover:ring-1 hover:ring-white' : ''}`}
                style={{
                  left: `${(u.tThrow / duration) * 100}%`,
                  width: `${Math.max(2, (u.flightSec / duration) * 100)}%`,
                  backgroundColor:
                    u.type === 'smoke'
                      ? '#CBD5E1'
                      : u.type === 'flash'
                        ? '#FACC15'
                        : u.type === 'he'
                          ? '#F87171'
                          : '#FB923C',
                }}
                title={`${u.label} (${u.tThrow.toFixed(1)}s${stratViewMode === 'edit' ? '，点击编辑瞄点 / 拖拽改时刻' : ''})`}
              />
              );
            })}
          </div>
        );
      })}
    </div>
  ), [strat, selectedActorId, selectedWaypointIdx, selectedUtilityId, stratViewMode, duration, startHorizontalDrag,
    setSelectedActorId, setSelectedUtilityId, updateActiveStrat, commitStratSnapshot, onSeekTime, setIsPlaying]);

  return (
    <footer
      data-testid="strat-timeline"
      className="shrink-0 border-t px-2 sm:px-3 py-1.5 sm:py-2 flex flex-col gap-1.5 z-20"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {/* Top Row on Desktop; 2 Clean Rows on Mobile (<640px) so multi-track scrubber gets full width */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2.5 min-w-0">
        <div className="flex items-center gap-1 shrink-0">
          <TacticalTooltip placement="top" title={isPlaying ? '暂停演示' : '播放战术演示'} shortcut="Space">
            <button
              data-testid="strat-play-btn"
              onClick={() => {
                if (currentTime >= duration - 0.05) onSeekTime(0);
                setIsPlaying(!isPlaying);
              }}
              className="w-[var(--play-btn)] h-[var(--play-btn)] rounded flex items-center justify-center bg-[#F0B232] hover:bg-[#e0a224] text-[#0B0E13] transition-colors shadow-sm"
            >
              {isPlaying ? (
                <Pause className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
              ) : (
                <Play className="w-[var(--ctl-icon)] h-[var(--ctl-icon)] ml-0.5" />
              )}
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="top" title="回到战术起点 (0.0s)">
            <button
              onClick={() => {
                setIsPlaying(false);
                onSeekTime(0);
              }}
              className="h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <RotateCcw className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onSeekTime(Math.max(0, Math.round((currentTime - 0.5) * 10) / 10));
            }}
            className="hidden sm:inline-flex h-[var(--ctl-h)] px-1.5 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[10px] font-mono-num text-[var(--text-secondary)]"
            title="后退 0.5 秒"
          >
            -0.5s
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onSeekTime(Math.min(duration, Math.round((currentTime + 0.5) * 10) / 10));
            }}
            className="hidden sm:inline-flex h-[var(--ctl-h)] px-1.5 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[10px] font-mono-num text-[var(--text-secondary)]"
            title="前进 0.5 秒"
          >
            +0.5s
          </button>
          <TacticalTooltip placement="top" title="整段战术循环播放">
            <button
              onClick={() => setStratLoop(!stratLoop)}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 flex items-center justify-center rounded ${
                stratLoop
                  ? 'bg-[var(--bg-active)] text-[#F0B232]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Repeat className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
        </div>

        {/* Phase Quick Controls */}
        {!strat.review && (strat.phases.length > 0 || stratViewMode === 'edit') && (
          <div
            className="flex items-center gap-0.5 px-1 py-0.5 rounded border shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              onClick={() => {
                const idx = Math.max(0, (currentPhaseIdx > 0 ? currentPhaseIdx : 1) - 1);
                if (strat.phases[idx]) onSeekTime(strat.phases[idx].start);
              }}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              disabled={!activePhase}
              title="上一战术阶段"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              data-testid="loop-phase-btn"
              disabled={!activePhase}
              onClick={() => {
                if (!activePhase) return;
                if (loopPhaseId === activePhase.id) {
                  setLoopPhaseId(null);
                } else {
                  setLoopPhaseId(activePhase.id);
                  onSeekTime(activePhase.start);
                }
              }}
              className={`px-1.5 py-0.5 rounded-xs text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                activePhase && loopPhaseId === activePhase.id
                  ? 'bg-[#F0B232]/20 text-[#F0B232] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="点击循环/取消循环当前战术阶段"
            >
              <span className="max-w-[78px] sm:max-w-[180px] truncate">{activePhase ? activePhase.title : '阶段'}</span>
              {activePhase && loopPhaseId === activePhase.id && <Repeat className="w-2.5 h-2.5" />}
            </button>
            <button
              onClick={() => {
                const base = currentPhaseIdx >= 0 ? currentPhaseIdx : 0;
                const idx = Math.min(strat.phases.length - 1, base + 1);
                if (strat.phases[idx]) onSeekTime(strat.phases[idx].start);
              }}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              title="下一战术阶段"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {stratViewMode === 'edit' && (
              <button
                data-testid="timeline-add-phase"
                onClick={() => {
                  const lastEnd = strat.phases.length
                    ? Math.max(...strat.phases.map((p) => p.end))
                    : 0;
                  const newStart = lastEnd;
                  const newEnd = newStart + 6;
                  updateActiveStrat((prev) => ({
                    ...prev,
                    duration: Math.max(prev.duration, newEnd),
                    phases: [
                      ...prev.phases,
                      {
                        id: `ph-${Date.now()}`,
                        title: `阶段 ${prev.phases.length + 1}`,
                        start: newStart,
                        end: newEnd,
                        note: '点击右侧面板编辑说明',
                      },
                    ],
                  }));
                  onSeekTime(newStart);
                }}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[#F0B232]"
                title="快速追加战术阶段"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="font-mono-num text-[11px] sm:text-xs font-semibold ml-auto sm:ml-0 w-14 sm:w-24 shrink-0 whitespace-nowrap tabular-nums text-right sm:text-left">
          {currentTime.toFixed(1)}s <span className="text-[var(--text-muted)] hidden sm:inline">/ {Number(duration.toFixed(1))}s</span>
        </div>

        {/* Speed (shown on row 1 right side on phones; rightmost on sm+) */}
        <button
          type="button"
          onClick={() => {
            const spList = [0.5, 1, 1.5, 2];
            const idx = spList.indexOf(playbackSpeed);
            setPlaybackSpeed(spList[(idx + 1) % spList.length]);
          }}
          className="sm:hidden h-[var(--ctl-h)] px-2 rounded border font-mono-num text-[11px] font-bold shrink-0 bg-[#F0B232]/20 border-[#F0B232]/60 text-[#F0B232]"
          title="切换播放倍速"
        >
          {playbackSpeed}x
        </button>

        {/* Interactive Multi-Track Scrubber */}
        <div
          ref={trackRef}
          className="relative order-3 sm:order-none basis-full sm:basis-auto sm:flex-1 min-w-0 cursor-pointer select-none touch-none"
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const seekTo = (cx: number) => {
              const frac = Math.min(1, Math.max(0, (cx - rect.left) / Math.max(1, rect.width)));
              onSeekTime(Math.round(frac * duration * 10) / 10);
            };
            seekTo(e.clientX);
            startHorizontalDrag(e, (sec) => onSeekTime(sec));
          }}
        >
          {/* Phase Bands */}
          {!strat.review && <div className="h-4 relative rounded-xs overflow-hidden bg-[var(--bg-elevated)] mb-1 flex">
            {strat.phases.map((ph, idx) => {
              const left = (ph.start / duration) * 100;
              const width = ((ph.end - ph.start) / duration) * 100;
              const isLoopingThis = loopPhaseId === ph.id;
              return (
                <div
                  key={ph.id}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    onSeekTime(ph.start);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setLoopPhaseId(isLoopingThis ? null : ph.id);
                    onSeekTime(ph.start);
                  }}
                  style={{ left: `${left}%`, width: `${Math.max(2, width)}%` }}
                  className={`absolute inset-y-0 px-1.5 text-[9px] font-medium truncate border-r border-[var(--bg-panel)] flex items-center justify-between ${
                    isLoopingThis
                      ? 'bg-[#F0B232]/35 text-[var(--text-primary)] ring-1 ring-[#F0B232]'
                      : idx % 2 === 0
                        ? 'bg-[#3B82F6]/20 text-[var(--text-primary)]'
                        : 'bg-[#F0B232]/20 text-[var(--text-primary)]'
                  }`}
                  title={ph.title + " · " + ph.start.toFixed(1) + "s · 单击跳转，双击循环"}
                >
                  <span className="truncate">{ph.title}</span>
                </div>
              );
            })}
          </div>}

          {actorTracks}

          {/* Vertical Playhead */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white pointer-events-none z-20"
            style={{ left: `${pct}%` }}
          >
            <div className="w-2.5 h-2.5 -translate-x-1 -translate-y-1 rounded-full bg-[#F0B232] border border-[#0B0E13]" />
          </div>
        </div>

        {/* Desktop Speed Bar */}
        <div
          className="hidden sm:flex items-center p-0.5 rounded border shrink-0"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {[0.5, 1, 1.5, 2].map((sp) => (
            <button
              key={sp}
              onClick={() => setPlaybackSpeed(sp)}
              className={`h-[calc(var(--ctl-h)-4px)] px-2 rounded-xs font-mono-num text-[11px] font-semibold ${
                playbackSpeed === sp
                  ? 'bg-[#F0B232] text-[#0B0E13]'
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
