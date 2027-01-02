import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Link2,
  Magnet,
  Pause,
  PauseCircle,
  Play,
  Plus,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import { CS_MAPS } from '../data/maps';
import {
  computeSegmentSpeedUnitsPerSec,
  retimeWaypoint,
  setWaypointHold,
} from '../engine/stratChoreography';
import { useStudioStore } from '../store/useStudioStore';
import type { GrenadeType } from '../types/replay';
import type { StratDocument } from '../types/strat';
import { Cs2Icon, resolveCs2WeaponIconKey } from './icons/CsIcons';
import { TacticalTooltip } from './TacticalTooltip';

interface StratTimelineProps {
  strat: StratDocument;
  currentTime: number;
  onSeekTime: (t: number) => void;
}

type TimelineSelKey = string; // `kf:${actorId}:${kIdx}` or `u:${utilId}`

const GRENADE_COLOR: Record<GrenadeType, string> = {
  smoke: '#CBD5E1',
  flash: '#FACC15',
  he: '#F87171',
  molotov: '#FB923C',
  incendiary: '#FB923C',
  decoy: '#A78BFA',
};

const GRENADE_SHORT: Record<GrenadeType, string> = {
  smoke: '烟',
  flash: '闪',
  he: '雷',
  molotov: '火',
  incendiary: '火',
  decoy: '诱',
};

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function updateLabelTime(label: string, t: number): string {
  return /@\s*\d+(\.\d+)?s$/.test(label)
    ? label.replace(/@\s*\d+(\.\d+)?s$/, `@ ${t.toFixed(1)}s`)
    : label;
}

export const StratTimeline: React.FC<StratTimelineProps> = ({
  strat,
  currentTime,
  onSeekTime,
}) => {
  const lanesRef = useRef<HTMLDivElement>(null);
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
  const autoNav = useStudioStore((s) => s.autoNav);
  const smoothPaths = useStudioStore((s) => s.smoothPaths);
  const updateActiveStrat = useStudioStore((s) => s.updateActiveStrat);
  const commitStratSnapshot = useStudioStore((s) => s.commitStratSnapshot);
  const recalibrateStratTimings = useStudioStore((s) => s.recalibrateStratTimings);
  const setActorWaypointHold = useStudioStore((s) => s.setActorWaypointHold);

  const isEdit = stratViewMode === 'edit' && !strat.review;
  const [tracksExpanded, setTracksExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 && isEdit : true
  );
  const [rippleEdit, setRippleEdit] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [timelineZoom, setTimelineZoom] = useState<1 | 2 | 3>(1);
  const [snapGuideT, setSnapGuideT] = useState<number | null>(null);
  const [multiSel, setMultiSel] = useState<TimelineSelKey[]>([]);

  useEffect(() => {
    if (stratViewMode === 'present') setTracksExpanded(false);
    else if (typeof window !== 'undefined' && window.innerWidth >= 640 && !strat.review) {
      setTracksExpanded(true);
    }
  }, [stratViewMode, strat.review]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const duration = Math.max(1, strat.duration);
  const pct = Math.min(100, Math.max(0, (currentTime / duration) * 100));
  const mapMeta = CS_MAPS[strat.map];

  const currentPhaseIdx = strat.phases.findIndex(
    (ph) => currentTime >= ph.start - 0.05 && currentTime <= ph.end + 0.05
  );
  const activePhase = currentPhaseIdx >= 0 ? strat.phases[currentPhaseIdx] : strat.phases[0];

  const snapTargets = useMemo(() => {
    const set = new Set<number>([0, duration, round1(currentTime)]);
    for (const ph of strat.phases) {
      set.add(round1(ph.start));
      set.add(round1(ph.end));
    }
    for (const a of strat.actors) {
      for (const k of a.keyframes) {
        set.add(round1(k.t));
        if (k.holdSec) set.add(round1(k.t + k.holdSec));
      }
    }
    for (const u of strat.utilities) {
      set.add(round1(u.tThrow));
      set.add(round1(u.tThrow + u.flightSec));
    }
    return Array.from(set);
  }, [strat, duration, currentTime]);

  const applySnap = React.useCallback(
    (rawT: number, exclude: number[] = []): number => {
      const clamped = Math.min(duration, Math.max(0, round1(rawT)));
      if (!snapEnabled) {
        setSnapGuideT(null);
        return clamped;
      }
      const threshold = 0.22 / timelineZoom;
      let best = clamped;
      let bestDist = threshold;
      for (const cand of snapTargets) {
        if (exclude.some((ex) => Math.abs(ex - cand) < 0.04)) continue;
        const d = Math.abs(cand - clamped);
        if (d <= bestDist) {
          bestDist = d;
          best = cand;
        }
      }
      setSnapGuideT(bestDist < threshold ? best : null);
      return best;
    },
    [duration, snapEnabled, snapTargets, timelineZoom]
  );

  const startTimeDrag = React.useCallback(
    (
      e: React.PointerEvent,
      onMoveTime: (newSec: number, startSec: number) => void,
      onDone?: () => void
    ) => {
      e.stopPropagation();
      dragCleanupRef.current?.();
      const el = lanesRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pxToSec = (cx: number) => {
        const frac = Math.min(1, Math.max(0, (cx - rect.left) / Math.max(1, rect.width)));
        return round1(frac * duration);
      };
      const startSec = pxToSec(e.clientX);
      const handleMove = (pe: PointerEvent) => onMoveTime(pxToSec(pe.clientX), startSec);
      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
        dragCleanupRef.current = null;
        setSnapGuideT(null);
      };
      const handleUp = () => {
        cleanup();
        onDone?.();
      };
      dragCleanupRef.current = cleanup;
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [duration]
  );

  const unboundUtilities = useMemo(() => {
    const actorIds = new Set(strat.actors.map((a) => a.id));
    return strat.utilities.filter((u) => !u.actorId || !actorIds.has(u.actorId));
  }, [strat.actors, strat.utilities]);

  const rulerTicks = useMemo(() => {
    const step = duration > 45 ? 5 : duration > 22 ? 2 : 1;
    const ticks: number[] = [];
    for (let t = 0; t <= duration; t += step) ticks.push(t);
    return ticks;
  }, [duration]);

  const handleAlignSelectedToPlayhead = () => {
    const targetT = round1(currentTime);
    if (selectedUtilityId) {
      updateActiveStrat((prev) => ({
        ...prev,
        utilities: prev.utilities.map((u) =>
          u.id === selectedUtilityId
            ? { ...u, tThrow: targetT, label: updateLabelTime(u.label, targetT) }
            : u
        ),
      }));
      return;
    }
    if (selectedActorId && selectedWaypointIdx !== null) {
      updateActiveStrat((prev) =>
        retimeWaypoint(prev, selectedActorId, selectedWaypointIdx, targetT, { ripple: rippleEdit })
      );
    }
  };

  const handleQuickAddHold = () => {
    const targetActor =
      strat.actors.find((a) => a.id === selectedActorId) || strat.actors[0];
    if (!targetActor || !targetActor.keyframes.length) return;
    let wpIdx = selectedWaypointIdx ?? -1;
    if (wpIdx < 0 || wpIdx >= targetActor.keyframes.length) {
      // Find closest keyframe at or before currentTime
      wpIdx = 0;
      for (let i = 0; i < targetActor.keyframes.length; i++) {
        if (targetActor.keyframes[i].t <= currentTime + 0.2) wpIdx = i;
      }
    }
    const curHold = targetActor.keyframes[wpIdx].holdSec || 0;
    setSelectedActorId(targetActor.id, wpIdx);
    setActorWaypointHold(targetActor.id, wpIdx, curHold + 2, rippleEdit, 'hold');
  };

  const beginKfDrag = (
    e: React.PointerEvent,
    actorId: string,
    kIdx: number,
    baseT: number
  ) => {
    if (!isEdit) return;
    const key: TimelineSelKey = `kf:${actorId}:${kIdx}`;
    if (e.shiftKey) {
      e.stopPropagation();
      setMultiSel((prev) =>
        prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
      );
      setSelectedActorId(actorId, kIdx);
      return;
    }

    const activeGroup = multiSel.includes(key) && multiSel.length > 1 ? multiSel : [key];
    if (!multiSel.includes(key)) setMultiSel([key]);
    setSelectedActorId(actorId, kIdx);
    const beforeDoc = useStudioStore.getState().strats.find((st) => st.id === strat.id);
    if (!beforeDoc) return;

    startTimeDrag(
      e,
      (rawSec, startSec) => {
        if (activeGroup.length === 1) {
          const snapped = applySnap(rawSec, [baseT]);
          updateActiveStrat(
            () => retimeWaypoint(beforeDoc, actorId, kIdx, snapped, { ripple: rippleEdit }),
            'preview'
          );
          onSeekTime(snapped);
        } else {
          const delta = round1(rawSec - startSec);
          const groupKfs = new Map<string, number>();
          const groupUtils = new Set<string>();
          for (const item of activeGroup) {
            if (item.startsWith('kf:')) {
              const [, aId, idxStr] = item.split(':');
              groupKfs.set(`${aId}:${idxStr}`, Number(idxStr));
            } else if (item.startsWith('u:')) {
              groupUtils.add(item.slice(2));
            }
          }
          updateActiveStrat(
            () => ({
              ...beforeDoc,
              actors: beforeDoc.actors.map((a) => ({
                ...a,
                keyframes: a.keyframes.map((k, idx) =>
                  groupKfs.has(`${a.id}:${idx}`)
                    ? { ...k, t: round1(Math.max(0, k.t + delta)) }
                    : k
                ),
              })),
              utilities: beforeDoc.utilities.map((u) => {
                if (!groupUtils.has(u.id)) return u;
                const nt = round1(Math.max(0, u.tThrow + delta));
                return { ...u, tThrow: nt, label: updateLabelTime(u.label, nt) };
              }),
            }),
            'preview'
          );
          onSeekTime(Math.max(0, round1(baseT + delta)));
        }
      },
      () => commitStratSnapshot(beforeDoc)
    );
  };

  const beginHoldResize = (
    e: React.PointerEvent,
    actorId: string,
    kIdx: number,
    kfT: number
  ) => {
    if (!isEdit) return;
    setSelectedActorId(actorId, kIdx);
    const beforeDoc = useStudioStore.getState().strats.find((st) => st.id === strat.id);
    if (!beforeDoc) return;
    startTimeDrag(
      e,
      (rawSec) => {
        const snappedEnd = applySnap(Math.max(kfT, rawSec));
        const nextHold = Math.max(0, round1(snappedEnd - kfT));
        updateActiveStrat(
          () => setWaypointHold(beforeDoc, actorId, kIdx, nextHold, { ripple: rippleEdit }),
          'preview'
        );
      },
      () => commitStratSnapshot(beforeDoc)
    );
  };

  const beginUtilDrag = (e: React.PointerEvent, utilId: string, baseT: number) => {
    if (!isEdit) return;
    const key: TimelineSelKey = `u:${utilId}`;
    if (e.shiftKey) {
      e.stopPropagation();
      setMultiSel((prev) =>
        prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
      );
      setSelectedUtilityId(utilId);
      return;
    }

    const activeGroup = multiSel.includes(key) && multiSel.length > 1 ? multiSel : [key];
    if (!multiSel.includes(key)) setMultiSel([key]);
    setSelectedUtilityId(utilId);
    const beforeDoc = useStudioStore.getState().strats.find((st) => st.id === strat.id);
    if (!beforeDoc) return;

    startTimeDrag(
      e,
      (rawSec, startSec) => {
        if (activeGroup.length === 1) {
          const snapped = Math.min(Math.max(0, duration - 0.5), applySnap(rawSec, [baseT]));
          updateActiveStrat(
            () => ({
              ...beforeDoc,
              utilities: beforeDoc.utilities.map((item) =>
                item.id === utilId
                  ? { ...item, tThrow: snapped, label: updateLabelTime(item.label, snapped) }
                  : item
              ),
            }),
            'preview'
          );
          onSeekTime(snapped);
        } else {
          const delta = round1(rawSec - startSec);
          const groupKfs = new Set<string>();
          const groupUtils = new Set<string>();
          for (const item of activeGroup) {
            if (item.startsWith('kf:')) {
              const [, aId, idxStr] = item.split(':');
              groupKfs.add(`${aId}:${idxStr}`);
            } else if (item.startsWith('u:')) {
              groupUtils.add(item.slice(2));
            }
          }
          updateActiveStrat(
            () => ({
              ...beforeDoc,
              actors: beforeDoc.actors.map((a) => ({
                ...a,
                keyframes: a.keyframes.map((k, idx) =>
                  groupKfs.has(`${a.id}:${idx}`)
                    ? { ...k, t: round1(Math.max(0, k.t + delta)) }
                    : k
                ),
              })),
              utilities: beforeDoc.utilities.map((u) => {
                if (!groupUtils.has(u.id)) return u;
                const nt = round1(Math.max(0, u.tThrow + delta));
                return { ...u, tThrow: nt, label: updateLabelTime(u.label, nt) };
              }),
            }),
            'preview'
          );
          onSeekTime(Math.max(0, round1(baseT + delta)));
        }
      },
      () => commitStratSnapshot(beforeDoc)
    );
  };

  const beginPhaseEdgeDrag = (
    e: React.PointerEvent,
    phaseId: string,
    edge: 'start' | 'end'
  ) => {
    if (!isEdit) return;
    const beforeDoc = useStudioStore.getState().strats.find((st) => st.id === strat.id);
    if (!beforeDoc) return;
    startTimeDrag(
      e,
      (rawSec) => {
        const snapped = applySnap(rawSec);
        updateActiveStrat(
          () => ({
            ...beforeDoc,
            phases: beforeDoc.phases.map((p) => {
              if (p.id !== phaseId) return p;
              if (edge === 'start') {
                return { ...p, start: round1(Math.min(snapped, p.end - 0.5)) };
              }
              return { ...p, end: round1(Math.max(snapped, p.start + 0.5)) };
            }),
          }),
          'preview'
        );
      },
      () => commitStratSnapshot(beforeDoc)
    );
  };

  const renderUtilClip = (u: StratDocument['utilities'][number]) => {
    const isUSel = selectedUtilityId === u.id || multiSel.includes(`u:${u.id}`);
    const col = GRENADE_COLOR[u.type] || '#CBD5E1';
    const flightLeft = (u.tThrow / duration) * 100;
    const flightW = Math.max(1.4, (u.flightSec / duration) * 100);
    const activeLeft = ((u.tThrow + u.flightSec) / duration) * 100;
    const activeW = Math.min(100 - activeLeft, (u.durationSec / duration) * 100);
    return (
      <React.Fragment key={u.id}>
        {/* Active smoke/fire/flash effect duration tail */}
        {activeW > 0.3 && (
          <div
            className="absolute top-1/2 -translate-y-1/2 h-2 rounded-r-full pointer-events-none"
            style={{
              left: `${activeLeft}%`,
              width: `${activeW}%`,
              backgroundColor: col,
              opacity: 0.22,
            }}
          />
        )}
        {/* Flight segment handle (draggable) */}
        <div
          data-testid={`timeline-util-${u.id}`}
          onPointerDown={(e) => beginUtilDrag(e, u.id, u.tThrow)}
          className={`absolute top-1/2 -translate-y-1/2 h-3.5 rounded-xs z-20 flex items-center px-1 text-[8px] font-bold text-[#0B0E13] border border-black/25 overflow-hidden select-none ${
            isUSel ? 'ring-2 ring-[var(--text-primary)] z-30' : 'opacity-95'
          } ${isEdit ? 'cursor-ew-resize hover:brightness-105' : ''}`}
          style={{
            left: `${flightLeft}%`,
            width: `${flightW}%`,
            minWidth: 16,
            backgroundColor: col,
          }}
          title={`${u.label} (${u.tThrow.toFixed(1)}s 出手 · 飞行 ${u.flightSec.toFixed(1)}s · 持续 ${u.durationSec.toFixed(1)}s${isEdit ? '，拖拽改时机 / Shift+点击多选' : ''})`}
        >
          <span className="truncate leading-none">{GRENADE_SHORT[u.type]}</span>
        </div>
        {/* Bloom/detonation tick */}
        <div
          className="absolute top-1 bottom-1 w-px pointer-events-none"
          style={{
            left: `${Math.min(100, activeLeft)}%`,
            backgroundColor: col,
            opacity: 0.65,
          }}
        />
      </React.Fragment>
    );
  };

  return (
    <footer
      data-testid="strat-timeline"
      className="shrink-0 border-t px-2 sm:px-3 py-1.5 flex flex-col gap-1.5 z-20"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {/* Top Transport & AE Authoring Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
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
              className="h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <RotateCcw className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onSeekTime(Math.max(0, round1(currentTime - 0.5)));
            }}
            className="hidden sm:inline-flex h-[var(--ctl-h)] px-1 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[10px] font-mono-num text-[var(--text-secondary)]"
            title="后退 0.5 秒"
          >
            -0.5
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onSeekTime(Math.min(duration, round1(currentTime + 0.5)));
            }}
            className="hidden sm:inline-flex h-[var(--ctl-h)] px-1 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[10px] font-mono-num text-[var(--text-secondary)]"
            title="前进 0.5 秒"
          >
            +0.5
          </button>
          <TacticalTooltip placement="top" title="整段战术循环播放">
            <button
              onClick={() => setStratLoop(!stratLoop)}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1 flex items-center justify-center rounded ${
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
        {!strat.review && (strat.phases.length > 0 || isEdit) && (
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
              className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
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
                if (loopPhaseId === activePhase.id) setLoopPhaseId(null);
                else {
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
              <span className="max-w-[74px] sm:max-w-[130px] truncate">
                {activePhase ? activePhase.title : '阶段'}
              </span>
              {activePhase && loopPhaseId === activePhase.id && <Repeat className="w-2.5 h-2.5" />}
            </button>
            <button
              onClick={() => {
                const base = currentPhaseIdx >= 0 ? currentPhaseIdx : 0;
                const idx = Math.min(strat.phases.length - 1, base + 1);
                if (strat.phases[idx]) onSeekTime(strat.phases[idx].start);
              }}
              className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              title="下一战术阶段"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {isEdit && (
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
                className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[#F0B232]"
                title="快速追加战术阶段"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="font-mono-num text-[11px] font-semibold shrink-0 whitespace-nowrap tabular-nums flex items-center gap-1">
          <span>{currentTime.toFixed(1)}s</span>
          <span className="text-[var(--text-muted)] hidden sm:inline">/ {Number(duration.toFixed(1))}s</span>
          {isEdit && (
            <button
              type="button"
              onClick={() =>
                updateActiveStrat((prev) => ({ ...prev, duration: Math.ceil(prev.duration + 5) }))
              }
              className="hidden sm:inline-flex px-1 py-0.5 rounded-xs border border-[var(--border-default)] text-[9px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              title="延长总时长 +5 秒"
            >
              +5s
            </button>
          )}
        </div>

        {/* AE Authoring Tools (Edit Mode) */}
        {isEdit && (
          <div className="hidden md:flex items-center gap-1 pl-2 ml-1 border-l border-[var(--border-subtle)] text-[10px]">
            <button
              type="button"
              data-testid="timeline-ripple-toggle"
              aria-pressed={rippleEdit}
              onClick={() => setRippleEdit((v) => !v)}
              className="h-6 px-1.5 rounded border inline-flex items-center gap-1 font-medium"
              style={
                rippleEdit
                  ? {
                      borderColor: 'var(--ae-amber)',
                      backgroundColor: 'var(--ae-amber-dim)',
                      color: 'var(--ae-amber)',
                    }
                  : {
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-muted)',
                    }
              }
              title="波纹联动：拖拽走位点或拉伸架枪条时，后续动作与绑定道具自动顺移"
            >
              <Link2 className="w-3 h-3" /> 波纹
            </button>
            <button
              type="button"
              data-testid="timeline-snap-toggle"
              aria-pressed={snapEnabled}
              onClick={() => setSnapEnabled((v) => !v)}
              className="h-6 px-1.5 rounded border inline-flex items-center gap-1 font-medium"
              style={
                snapEnabled
                  ? {
                      borderColor: 'var(--ae-hold)',
                      backgroundColor: 'var(--ae-hold-dim)',
                      color: 'var(--ae-hold)',
                    }
                  : {
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-muted)',
                    }
              }
              title="磁吸对齐：自动吸附播放头、阶段边界、其他走位点与道具爆开时间"
            >
              <Magnet className="w-3 h-3" /> 磁吸
            </button>
            <button
              type="button"
              data-testid="timeline-hold-btn"
              onClick={handleQuickAddHold}
              className="h-6 px-1.5 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center gap-1"
              title="在所选队员当前走位点追加 2 秒架枪停顿"
            >
              <PauseCircle className="w-3 h-3" style={{ color: 'var(--ae-hold)' }} /> 架枪+2s
            </button>
            <button
              type="button"
              data-testid="timeline-snap-playhead-btn"
              disabled={!selectedUtilityId && !(selectedActorId && selectedWaypointIdx !== null)}
              onClick={handleAlignSelectedToPlayhead}
              className="h-6 px-1.5 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center gap-1 disabled:opacity-35"
              title="将所选走位点或道具出手时刻对齐到当前播放头"
            >
              <AlignCenterHorizontal className="w-3 h-3" style={{ color: 'var(--ae-amber)' }} /> 对齐播放头
            </button>
            <button
              type="button"
              data-testid="timeline-calibrate-btn"
              onClick={recalibrateStratTimings}
              className="h-6 px-1.5 rounded border hover:brightness-95 inline-flex items-center gap-1 font-medium"
              style={{
                borderColor: 'var(--ae-hold)',
                backgroundColor: 'var(--ae-hold-dim)',
                color: 'var(--ae-hold)',
              }}
              title="按真实跑速/静步速度校准所有路线，并同步适配绑定道具出手时机与齐投"
            >
              <Clock className="w-3 h-3" /> 跑速校准
            </button>
            {multiSel.length > 1 && (
              <span className="px-1.5 py-0.5 rounded bg-[#4DA6FF]/15 text-[#93C5FD] font-mono-num">
                已选 {multiSel.length} 项
              </span>
            )}
          </div>
        )}

        <div className="flex-1" />

        {/* Horizontal Timeline Zoom + Expand/Collapse + Speed */}
        {!strat.review && tracksExpanded && (
          <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-mono-num">
            {([1, 2, 3] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setTimelineZoom(z)}
                className={`px-1.5 py-0.5 rounded-xs ${
                  timelineZoom === z
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-bold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
                title={`时间轴横向缩放 ${z}x`}
              >
                {z}x
              </button>
            ))}
          </div>
        )}

        {!strat.review && (
          <button
            type="button"
            data-testid="timeline-expand-toggle"
            onClick={() => setTracksExpanded((v) => !v)}
            className="h-[var(--ctl-h)] px-1.5 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[10px] text-[var(--text-secondary)] inline-flex items-center gap-0.5 shrink-0"
            title={tracksExpanded ? '收起多轨时间轴' : '展开 AE 多轨时间轴'}
          >
            {tracksExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            <span className="hidden sm:inline">{tracksExpanded ? '收起轨道' : '展开轨道'}</span>
          </button>
        )}

        {/* Speed Selector */}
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
        <div
          className="hidden sm:flex items-center rounded border p-0.5 shrink-0"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {[0.5, 1, 1.5, 2].map((sp) => (
            <button
              key={sp}
              onClick={() => setPlaybackSpeed(sp)}
              className={`px-1.5 py-0.5 rounded-xs font-mono-num text-[10px] transition-colors ${
                playbackSpeed === sp
                  ? 'bg-[#F0B232] text-[#0B0E13] font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {sp}x
            </button>
          ))}
        </div>
      </div>

      {/* Review Mode Compact Moment Bar */}
      {strat.review ? (
        <div
          ref={lanesRef}
          className="h-7 relative rounded bg-[var(--bg-elevated)] cursor-pointer select-none touch-none"
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
            onSeekTime(round1(frac * duration));
            startTimeDrag(e, (sec) => onSeekTime(sec));
          }}
        >
          {strat.review.moments.map((m) => (
            <button
              key={m.id}
              type="button"
              title={`${m.at.toFixed(2)}s · ${m.title}`}
              className="absolute w-2 h-2 -translate-x-1/2 hover:ring-2 hover:z-10 rounded-full"
              style={{
                left: `${(m.at / duration) * 100}%`,
                top: m.kind === 'utility' ? 16 : 4,
                background:
                  m.kind === 'kill'
                    ? 'var(--danger)'
                    : m.kind === 'utility'
                      ? 'var(--ct)'
                      : 'var(--t)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                setIsPlaying(false);
                onSeekTime(m.at);
              }}
            />
          ))}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#F0B232] pointer-events-none"
            style={{ left: `${pct}%` }}
          />
        </div>
      ) : !tracksExpanded ? (
        /* Collapsed compact scrubber bar */
        <div
          ref={lanesRef}
          className="h-6 relative rounded bg-[var(--bg-elevated)] cursor-pointer select-none touch-none overflow-hidden"
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
            onSeekTime(round1(frac * duration));
            startTimeDrag(e, (sec) => onSeekTime(sec));
          }}
        >
          {strat.phases.map((ph, idx) => (
            <div
              key={ph.id}
              className="absolute inset-y-0 border-r border-[var(--border-subtle)] text-[9px] px-1 flex items-center text-[var(--text-muted)] truncate"
              style={{
                left: `${(ph.start / duration) * 100}%`,
                width: `${Math.max(2, ((ph.end - ph.start) / duration) * 100)}%`,
                backgroundColor: idx % 2 === 0 ? 'rgba(148,163,184,0.06)' : 'transparent',
              }}
            >
              {ph.title}
            </div>
          ))}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#F0B232] pointer-events-none"
            style={{ left: `${pct}%` }}
          />
        </div>
      ) : (
        /* Expanded AE Multi-Track Authoring Workspace */
        <div
          className="border rounded overflow-x-auto overflow-y-auto tactical-scroll max-h-[196px]"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <div className="flex min-w-[680px]">
            {/* Sticky Left Track Header Column */}
            <div
              className="w-[152px] shrink-0 sticky left-0 z-30 border-r flex flex-col"
              style={{
                borderColor: 'var(--border-default)',
                backgroundColor: 'var(--bg-panel)',
              }}
            >
              <div
                className="h-9 px-2 border-b flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-[var(--text-muted)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span>轨道 / 队员</span>
                <span className="font-mono-num">{strat.actors.length}</span>
              </div>
              {strat.actors.map((actor) => {
                const isSel = actor.id === selectedActorId;
                return (
                  <button
                    key={actor.id}
                    type="button"
                    onClick={() => setSelectedActorId(actor.id)}
                    className={`h-7 px-1.5 border-b flex items-center justify-between gap-1 text-left transition-colors ${
                      isSel ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]'
                    }`}
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="flex items-center gap-1 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-xs font-mono-num text-[9px] font-bold flex items-center justify-center text-[#0B0E13] shrink-0"
                        style={{ backgroundColor: actor.side === 'CT' ? 'var(--ct)' : 'var(--t)' }}
                      >
                        {actor.slot}
                      </span>
                      <span className="text-[10px] font-medium truncate">{actor.label}</span>
                    </span>
                    <span className="flex items-center gap-0.5 shrink-0">
                      {(actor.loadout?.primary || actor.loadout?.secondary) && (
                        <Cs2Icon
                          name={resolveCs2WeaponIconKey(actor.loadout?.primary || actor.loadout?.secondary)}
                          className="h-2.5 text-[var(--text-muted)]"
                        />
                      )}
                      {actor.loadout?.hasC4 && (
                        <span className="w-1.5 h-1.5 rounded-xs bg-[#EF4444]" title="C4" />
                      )}
                      {actor.loadout?.hasKit && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]" title="拆弹器" />
                      )}
                      {actor.loadout?.utilities?.slice(0, 4).map((g, gi) => (
                        <span
                          key={gi}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: GRENADE_COLOR[g] }}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
              {unboundUtilities.length > 0 && (
                <div
                  className="h-7 px-2 border-b flex items-center justify-between text-[10px] text-[var(--text-muted)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span>独立道具</span>
                  <span className="font-mono-num">{unboundUtilities.length}</span>
                </div>
              )}
            </div>

            {/* Right Zoomable Track Lanes */}
            <div className="flex-1 min-w-0 overflow-x-auto tactical-scroll">
              <div
                ref={lanesRef}
                className="relative flex flex-col select-none touch-none"
                style={{ width: `${timelineZoom * 100}%`, minWidth: '100%' }}
              >
                {/* Ruler + Resizable Phase Band */}
                <div
                  className="h-9 border-b flex flex-col cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                  onPointerDown={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
                    onSeekTime(round1(frac * duration));
                    startTimeDrag(e, (sec) => onSeekTime(sec));
                  }}
                >
                  {/* Time Ticks */}
                  <div className="h-4 relative text-[9px] font-mono-num text-[var(--text-muted)]">
                    {rulerTicks.map((tk) => (
                      <div
                        key={tk}
                        className="absolute top-0 bottom-0 flex flex-col items-start pointer-events-none"
                        style={{ left: `${(tk / duration) * 100}%` }}
                      >
                        <span className={`${tk === 0 ? 'pl-1.5' : 'pl-0.5'} leading-none`}>{tk}s</span>
                        <span className="mt-auto h-1.5 w-px bg-[var(--border-strong)]" />
                      </div>
                    ))}
                  </div>
                  {/* Resizable Phase Blocks */}
                  <div className="h-5 relative bg-black/15">
                    {strat.phases.map((ph, idx) => {
                      const left = (ph.start / duration) * 100;
                      const width = Math.max(2, ((ph.end - ph.start) / duration) * 100);
                      const isLoopingThis = loopPhaseId === ph.id;
                      return (
                        <div
                          key={ph.id}
                          style={{
                            left: `${left}%`,
                            width: `${width}%`,
                            backgroundColor: isLoopingThis
                              ? 'rgba(240,178,50,0.22)'
                              : idx % 2 === 0
                                ? 'rgba(148,163,184,0.12)'
                                : 'rgba(148,163,184,0.06)',
                          }}
                          className={`absolute inset-y-0.5 rounded-xs border flex items-center px-2 overflow-hidden ${
                            isLoopingThis
                              ? 'border-[#F0B232]/70 text-[#F0B232]'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSeekTime(ph.start);
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setLoopPhaseId(isLoopingThis ? null : ph.id);
                            onSeekTime(ph.start);
                          }}
                          title={`${ph.title} (${ph.start}s–${ph.end}s)${isEdit ? '，拖拽左右边缘调整阶段区间' : ''}`}
                        >
                          {isEdit && (
                            <div
                              onPointerDown={(e) => beginPhaseEdgeDrag(e, ph.id, 'start')}
                              className="w-1.5 h-full absolute left-0 top-0 cursor-ew-resize hover:bg-[#F0B232]/60"
                            />
                          )}
                          <span className="text-[9.5px] font-medium truncate">{ph.title}</span>
                          {isEdit && (
                            <div
                              onPointerDown={(e) => beginPhaseEdgeDrag(e, ph.id, 'end')}
                              className="w-1.5 h-full absolute right-0 top-0 cursor-ew-resize hover:bg-[#F0B232]/60"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Actor Multi-Layer Tracks */}
                {strat.actors.map((actor) => {
                  const isSel = actor.id === selectedActorId;
                  const actorUtils = strat.utilities.filter((u) => u.actorId === actor.id);
                  const teamCol = actor.side === 'CT' ? '#4DA6FF' : '#F0B232';
                  return (
                    <div
                      key={actor.id}
                      onPointerDown={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
                        setSelectedActorId(actor.id);
                        onSeekTime(round1(frac * duration));
                        startTimeDrag(e, (sec) => onSeekTime(sec));
                      }}
                      className={`h-7 relative border-b ${
                        isSel ? 'bg-[var(--bg-active)]/75' : 'hover:bg-white/[0.02]'
                      }`}
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {/* Vertical grid guide ticks */}
                      {rulerTicks.map((tk) => (
                        <div
                          key={tk}
                          className="absolute top-0 bottom-0 w-px bg-white/[0.03] pointer-events-none"
                          style={{ left: `${(tk / duration) * 100}%` }}
                        />
                      ))}

                      {/* Movement segment bars (walk dotted, >265 u/s overspeed warning) */}
                      {actor.keyframes.slice(0, -1).map((kf, sIdx) => {
                        const next = actor.keyframes[sIdx + 1];
                        const depart = kf.t + Math.max(0, kf.holdSec || 0);
                        if (next.t <= depart + 0.05) return null;
                        const spd = computeSegmentSpeedUnitsPerSec(kf, next, {
                          map: mapMeta,
                          autoNav,
                          smoothPaths,
                        });
                        if (spd.dist < 12) return null;
                        const left = (depart / duration) * 100;
                        const width = ((next.t - depart) / duration) * 100;
                        return (
                          <div
                            key={`seg-${sIdx}`}
                            className="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full pointer-events-none"
                            style={{
                              left: `${left}%`,
                              width: `${width}%`,
                              backgroundColor: spd.overspeed ? '#EF4444' : teamCol,
                              opacity: spd.overspeed ? 0.52 : next.walk ? 0.28 : 0.34,
                              border: spd.overspeed
                                ? '1px solid #FCA5A5'
                                : next.walk
                                  ? '1px dotted #C4B5FD'
                                  : undefined,
                            }}
                            title={
                              spd.overspeed
                                ? `速度过快: ${Math.round(spd.unitsPerSec)} u/s (建议点击跑速校准)`
                                : next.walk
                                  ? `静步段: ~${Math.round(spd.unitsPerSec)} u/s`
                                  : `移动段: ~${Math.round(spd.unitsPerSec)} u/s`
                            }
                          />
                        );
                      })}

                      {/* Hold / Angle-Hold blocks with draggable right-edge resize handle */}
                      {actor.keyframes.map((kf, kIdx) => {
                        const hold = Math.max(0, kf.holdSec || 0);
                        if (hold <= 0) return null;
                        const left = (kf.t / duration) * 100;
                        const width = Math.max(1.2, (hold / duration) * 100);
                        const hColor =
                          kf.action === 'throw'
                            ? 'var(--ae-amber)'
                            : kf.action === 'plant'
                              ? 'var(--danger)'
                              : 'var(--ae-hold)';
                        const hBg =
                          kf.action === 'throw'
                            ? 'var(--ae-amber-dim)'
                            : kf.action === 'plant'
                              ? 'var(--danger-dim)'
                              : 'var(--ae-hold-dim)';
                        const hTag =
                          kf.action === 'throw'
                            ? '投'
                            : kf.action === 'plant'
                              ? '包'
                              : kf.action === 'peek'
                                ? '拉'
                                : '架';
                        return (
                          <div
                            key={`hold-${kIdx}`}
                            data-testid={`timeline-hold-bar-${actor.id}-${kIdx}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedActorId(actor.id, kIdx);
                              onSeekTime(kf.t);
                            }}
                            className="absolute top-1/2 -translate-y-1/2 h-4 rounded-xs border flex items-center pl-3 pr-1.5 text-[8.5px] font-mono-num font-bold overflow-hidden z-10"
                            style={{
                              left: `${left}%`,
                              width: `${width}%`,
                              minWidth: 32,
                              borderColor: hColor,
                              backgroundColor: hBg,
                              color: hColor,
                            }}
                            title={`停顿驻留 ${hold.toFixed(1)}s（拖拽右边缘伸缩时长）`}
                          >
                            <span className="truncate">{hTag}{hold.toFixed(1)}s</span>
                            {isEdit && (
                              <div
                                onPointerDown={(e) => beginHoldResize(e, actor.id, kIdx, kf.t)}
                                className="w-2 h-full absolute right-0 top-0 cursor-ew-resize hover:bg-white/40"
                                title="拖拽调整停顿/架枪时长"
                              />
                            )}
                          </div>
                        );
                      })}

                      {/* Bound 2-Stage Utility Clips */}
                      {actorUtils.map(renderUtilClip)}

                      {/* Keyframe Diamonds */}
                      {actor.keyframes.map((kf, kIdx) => {
                        const isWpSel =
                          (isSel && selectedWaypointIdx === kIdx) ||
                          multiSel.includes(`kf:${actor.id}:${kIdx}`);
                        return (
                          <div
                            key={`kf-${kIdx}`}
                            data-testid={`timeline-kf-${actor.id}-${kIdx}`}
                            onPointerDown={(e) => beginKfDrag(e, actor.id, kIdx, kf.t)}
                            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rotate-45 z-20 transition-transform ${
                              isWpSel ? 'w-3 h-3 ring-2 ring-[#F0B232]' : 'w-2.5 h-2.5'
                            } ${isEdit ? 'cursor-ew-resize hover:scale-125' : ''}`}
                            style={{
                              left: `${(kf.t / duration) * 100}%`,
                              backgroundColor: isWpSel ? '#F0B232' : teamCol,
                              border: '1px solid #0B0E13',
                            }}
                            title={`${actor.label} 点#${kIdx + 1} (${kf.t.toFixed(1)}s${kf.holdSec ? `，架枪${kf.holdSec.toFixed(1)}s` : ''}${kf.walk ? '，静步' : ''}${isEdit ? '，拖拽调整 / Shift+点击多选' : ''})`}
                          />
                        );
                      })}
                    </div>
                  );
                })}

                {/* Unbound Utilities Track */}
                {unboundUtilities.length > 0 && (
                  <div
                    className="h-7 relative border-b"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {unboundUtilities.map(renderUtilClip)}
                  </div>
                )}

                {/* Vertical Snap Guide Line */}
                {snapGuideT !== null && (
                  <div
                    className="absolute top-0 bottom-0 w-px bg-[#38BDF8] pointer-events-none z-40"
                    style={{ left: `${(snapGuideT / duration) * 100}%` }}
                  />
                )}

                {/* Full-Height Playhead Line + Cap */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#F0B232] pointer-events-none z-40"
                  style={{ left: `${pct}%` }}
                >
                  <div className="w-2.5 h-2.5 -ml-1 bg-[#F0B232] rotate-45 -mt-1 shadow-sm" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
};
