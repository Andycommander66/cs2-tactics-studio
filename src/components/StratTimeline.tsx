import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Clock,
  Copy,
  FolderKanban,
  Link2,
  Magnet,
  MousePointer2,
  Pause,
  PauseCircle,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  Trash2,
} from 'lucide-react';
import { CS_MAPS } from '../data/maps';
import {
  assignAndRouteThrower,
  computeSegmentSpeedUnitsPerSec,
  retimeWaypoint,
  setWaypointHold,
} from '../engine/stratChoreography';
import {
  moveOrDuplicateHoldToTrack,
  moveOrDuplicateUtilityToTrack,
  splitActorMovementAtTime,
  type TimelineSelKey,
} from '../engine/timelineClips';
import { useStudioStore } from '../store/useStudioStore';
import { useWorkspaceLayoutStore } from '../store/useWorkspaceLayoutStore';
import type { GrenadeType } from '../types/replay';
import type { StratDocument } from '../types/strat';
import { Cs2Icon, resolveCs2WeaponIconKey } from './icons/CsIcons';
import { BIN_DRAG_MIME, type BinDragPayload } from './StratDirectorBin';
import { TacticalTooltip } from './TacticalTooltip';

interface StratTimelineProps {
  strat: StratDocument;
  currentTime: number;
  onSeekTime: (t: number) => void;
  panelHeight?: number;
}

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

const ZOOM_LEVELS = [1, 1.5, 2, 3, 4] as const;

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
  panelHeight,
}) => {
  const lanesRef = useRef<HTMLDivElement>(null);
  const rowsWrapRef = useRef<HTMLDivElement>(null);
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const rowH = panelHeight && panelHeight >= 330 ? 56 : 50;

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
  const toggleActorWaypointWalk = useStudioStore((s) => s.toggleActorWaypointWalk);
  const routeThrowerToUtility = useStudioStore((s) => s.routeThrowerToUtility);
  const assignUtilityThrower = useStudioStore((s) => s.assignUtilityThrower);

  const timelineTool = useStudioStore((s) => s.timelineTool);
  const setTimelineTool = useStudioStore((s) => s.setTimelineTool);
  const multiSel = useStudioStore((s) => s.timelineSelection);
  const setMultiSel = useStudioStore((s) => s.setTimelineSelection);
  const timelineClipboard = useStudioStore((s) => s.timelineClipboard);
  const copySelectedTimelineClips = useStudioStore((s) => s.copySelectedTimelineClips);
  const cutSelectedTimelineClips = useStudioStore((s) => s.cutSelectedTimelineClips);
  const pasteTimelineClipsAtPlayhead = useStudioStore((s) => s.pasteTimelineClipsAtPlayhead);
  const rippleDeleteSelectedTimelineClips = useStudioStore((s) => s.rippleDeleteSelectedTimelineClips);
  const applyBuddyTradeRoute = useStudioStore((s) => s.applyBuddyTradeRoute);

  const storeTracksExpanded = useWorkspaceLayoutStore((s) => s.timelineExpanded);
  const setStoreTracksExpanded = useWorkspaceLayoutStore((s) => s.setTimelineExpanded);
  const binOpen = useWorkspaceLayoutStore((s) => s.binOpen);
  const toggleBin = useWorkspaceLayoutStore((s) => s.toggleBin);

  const isEdit = stratViewMode === 'edit' && !strat.review;
  const tracksExpanded = stratViewMode === 'present' ? false : storeTracksExpanded;

  const [rippleEdit, setRippleEdit] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [timelineZoom, setTimelineZoom] = useState<(typeof ZOOM_LEVELS)[number]>(1);
  const [snapGuideT, setSnapGuideT] = useState<number | null>(null);
  const [dropTargetActorId, setDropTargetActorId] = useState<string | null>(null);
  const [dragBadge, setDragBadge] = useState<{ x: number; y: number; text: string } | null>(null);
  const [razorHover, setRazorHover] = useState<{ actorId: string; t: number } | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    t: number;
    actorId: string;
    utilId?: string;
    kIdx?: number;
  } | null>(null);

  useEffect(() => {
    const closeMenu = () => setCtxMenu(null);
    if (ctxMenu) {
      window.addEventListener('pointerdown', closeMenu);
      window.addEventListener('blur', closeMenu);
      return () => {
        window.removeEventListener('pointerdown', closeMenu);
        window.removeEventListener('blur', closeMenu);
      };
    }
  }, [ctxMenu]);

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

  const clientToSec = React.useCallback(
    (clientX: number): number => {
      const el = lanesRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const frac = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
      return round1(frac * duration);
    },
    [duration]
  );

  const findActorTrackAtY = React.useCallback((clientY: number): string | null => {
    const el = document.elementFromPoint(window.innerWidth * 0.5, clientY);
    const hit = el?.closest('[data-track-actor]') || null;
    if (hit) return hit.getAttribute('data-track-actor');
    const wrap = rowsWrapRef.current;
    if (!wrap) return null;
    const rows = Array.from(wrap.querySelectorAll<HTMLElement>('[data-track-actor]'));
    for (const r of rows) {
      const rect = r.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return r.getAttribute('data-track-actor');
      }
    }
    return null;
  }, []);

  const startTimeDrag = React.useCallback(
    (
      e: React.PointerEvent,
      onMove: (newSec: number, startSec: number, pe: PointerEvent) => void,
      onDone?: (pe?: PointerEvent) => void
    ) => {
      e.stopPropagation();
      dragCleanupRef.current?.();
      const startSec = clientToSec(e.clientX);
      const handleMove = (pe: PointerEvent) => onMove(clientToSec(pe.clientX), startSec, pe);
      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
        dragCleanupRef.current = null;
        setSnapGuideT(null);
        setDropTargetActorId(null);
        setDragBadge(null);
      };
      const handleUp = (pe: PointerEvent) => {
        cleanup();
        onDone?.(pe);
      };
      dragCleanupRef.current = cleanup;
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [clientToSec]
  );

  // Horizontal Ctrl/Alt+Wheel zoom inside scroll container
  useEffect(() => {
    const el = scrollWrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.altKey) return;
      e.preventDefault();
      setTimelineZoom((prev) => {
        const idx = ZOOM_LEVELS.indexOf(prev);
        if (e.deltaY < 0 && idx < ZOOM_LEVELS.length - 1) return ZOOM_LEVELS[idx + 1];
        if (e.deltaY > 0 && idx > 0) return ZOOM_LEVELS[idx - 1];
        return prev;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const unboundUtilities = useMemo(() => {
    const actorIds = new Set(strat.actors.map((a) => a.id));
    return strat.utilities.filter((u) => !u.actorId || !actorIds.has(u.actorId));
  }, [strat.actors, strat.utilities]);

  const rulerTicks = useMemo(() => {
    const step = duration > 55 ? 5 : duration > 24 && timelineZoom < 2 ? 2 : 1;
    const ticks: number[] = [];
    for (let t = 0; t <= duration; t += step) ticks.push(t);
    return ticks;
  }, [duration, timelineZoom]);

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
      wpIdx = 0;
      for (let i = 0; i < targetActor.keyframes.length; i++) {
        if (targetActor.keyframes[i].t <= currentTime + 0.2) wpIdx = i;
      }
    }
    const curHold = targetActor.keyframes[wpIdx].holdSec || 0;
    setSelectedActorId(targetActor.id, wpIdx);
    setActorWaypointHold(targetActor.id, wpIdx, curHold + 2, rippleEdit, 'hold');
  };

  const handleSplitClick = () => {
    const targetActorId = selectedActorId || strat.actors[0]?.id;
    if (!targetActorId) return;
    useStudioStore.getState().splitAtPlayhead(targetActorId);
  };

  const beginKfDrag = (
    e: React.PointerEvent,
    actorId: string,
    kIdx: number,
    baseT: number
  ) => {
    if (!isEdit || e.button !== 0) return;
    if (timelineTool === 'razor') {
      e.stopPropagation();
      updateActiveStrat((prev) =>
        splitActorMovementAtTime(prev, actorId, baseT, {
          map: mapMeta,
          autoNav,
          smoothPaths,
          insertHoldSec: 1.5,
        }).strat
      );
      return;
    }
    const key: TimelineSelKey = `kf:${actorId}:${kIdx}`;
    if (e.shiftKey) {
      e.stopPropagation();
      setMultiSel(
        multiSel.includes(key) ? multiSel.filter((x) => x !== key) : [...multiSel, key]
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
          const groupKfs = new Set<string>();
          const groupUtils = new Set<string>();
          for (const item of activeGroup) {
            if (item.startsWith('kf:')) groupKfs.add(item.slice(3));
            else if (item.startsWith('u:')) groupUtils.add(item.slice(2));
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

  const beginHoldMoveOrResize = (
    e: React.PointerEvent,
    actorId: string,
    kIdx: number,
    kfT: number,
    mode: 'move' | 'resize'
  ) => {
    if (!isEdit || e.button !== 0) return;
    setSelectedActorId(actorId, kIdx);
    const beforeDoc = useStudioStore.getState().strats.find((st) => st.id === strat.id);
    if (!beforeDoc) return;
    const isDuplicate = mode === 'move' && e.altKey;
    let lastTargetActor = actorId;
    let lastResultIdx = kIdx;

    startTimeDrag(
      e,
      (rawSec, _startSec, pe) => {
        if (mode === 'resize') {
          const snappedEnd = applySnap(Math.max(kfT, rawSec));
          const nextHold = Math.max(0, round1(snappedEnd - kfT));
          updateActiveStrat(
            () => setWaypointHold(beforeDoc, actorId, kIdx, nextHold, { ripple: rippleEdit }),
            'preview'
          );
          setDragBadge({ x: pe.clientX + 12, y: pe.clientY - 18, text: `时长 ${nextHold.toFixed(1)}s` });
          return;
        }
        const snappedT = applySnap(rawSec, [kfT]);
        const hoverTrack = findActorTrackAtY(pe.clientY);
        const destActor =
          hoverTrack && hoverTrack !== '__unbound__' ? hoverTrack : actorId;
        lastTargetActor = destActor;
        setDropTargetActorId(destActor !== actorId ? destActor : null);
        const res = moveOrDuplicateHoldToTrack(beforeDoc, actorId, kIdx, snappedT, destActor, {
          map: mapMeta,
          autoNav,
          smoothPaths,
          duplicate: isDuplicate,
          ripple: rippleEdit,
        });
        lastResultIdx = res.kIdx;
        updateActiveStrat(() => res.strat, 'preview');
        const destObj = beforeDoc.actors.find((a) => a.id === destActor);
        setDragBadge({
          x: pe.clientX + 12,
          y: pe.clientY - 18,
          text: `${isDuplicate ? '复制' : '移至'} ${destObj ? `#${destObj.slot}` : ''} @ ${snappedT.toFixed(1)}s`,
        });
      },
      () => {
        commitStratSnapshot(beforeDoc);
        if (lastResultIdx >= 0) {
          setSelectedActorId(lastTargetActor, lastResultIdx);
          setMultiSel([`kf:${lastTargetActor}:${lastResultIdx}`]);
        }
      }
    );
  };

  const beginUtilDrag = (e: React.PointerEvent, utilId: string, sourceActorId: string, baseT: number) => {
    if (!isEdit || e.button !== 0) return;
    const key: TimelineSelKey = `u:${utilId}`;
    if (e.shiftKey) {
      e.stopPropagation();
      setMultiSel(
        multiSel.includes(key) ? multiSel.filter((x) => x !== key) : [...multiSel, key]
      );
      setSelectedUtilityId(utilId);
      return;
    }

    const activeGroup = multiSel.includes(key) && multiSel.length > 1 ? multiSel : [key];
    if (!multiSel.includes(key)) setMultiSel([key]);
    setSelectedUtilityId(utilId);
    const beforeDoc = useStudioStore.getState().strats.find((st) => st.id === strat.id);
    if (!beforeDoc) return;
    const isDuplicate = e.altKey;
    let finalUtilId = utilId;

    startTimeDrag(
      e,
      (rawSec, startSec, pe) => {
        if (activeGroup.length === 1) {
          const snapped = Math.min(Math.max(0, duration + 2), applySnap(rawSec, [baseT]));
          const hoverTrack = findActorTrackAtY(pe.clientY);
          const destTrack = hoverTrack ?? (sourceActorId || '__unbound__');
          setDropTargetActorId(destTrack !== (sourceActorId || '__unbound__') ? destTrack : null);
          const res = moveOrDuplicateUtilityToTrack(beforeDoc, utilId, snapped, destTrack, {
            map: mapMeta,
            autoNav,
            smoothPaths,
            duplicate: isDuplicate,
            autoRoute: false,
          });
          finalUtilId = res.utilId;
          updateActiveStrat(() => res.strat, 'preview');
          onSeekTime(Math.min(res.strat.duration, snapped));
          const destActor = beforeDoc.actors.find((a) => a.id === destTrack);
          const targetLabel = destTrack === '__unbound__' ? '独立轨' : destActor ? `#${destActor.slot}` : '';
          setDragBadge({
            x: pe.clientX + 12,
            y: pe.clientY - 18,
            text: `${isDuplicate ? '复制' : '移至'} ${targetLabel} @ ${snapped.toFixed(1)}s`,
          });
        } else {
          const delta = round1(rawSec - startSec);
          const groupKfs = new Set<string>();
          const groupUtils = new Set<string>();
          for (const item of activeGroup) {
            if (item.startsWith('kf:')) groupKfs.add(item.slice(3));
            else if (item.startsWith('u:')) groupUtils.add(item.slice(2));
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
      () => {
        commitStratSnapshot(beforeDoc);
        if (isDuplicate) {
          setSelectedUtilityId(finalUtilId);
          setMultiSel([`u:${finalUtilId}`]);
        }
      }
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

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>, actorId: string) => {
    if (e.button !== 0) return;
    const tClicked = clientToSec(e.clientX);
    if (isEdit && timelineTool === 'razor' && actorId !== '__unbound__') {
      e.stopPropagation();
      const snapped = applySnap(tClicked);
      const res = splitActorMovementAtTime(strat, actorId, snapped, {
        map: mapMeta,
        autoNav,
        smoothPaths,
      });
      if (res.strat !== strat) updateActiveStrat(() => res.strat);
      if (res.kIdx >= 0) {
        setSelectedActorId(actorId, res.kIdx);
        setMultiSel([`kf:${actorId}:${res.kIdx}`]);
      }
      onSeekTime(snapped);
      return;
    }

    // Empty track drag > 5px draws marquee box across tracks; click <= 5px seeks playhead
    const wrapRect = rowsWrapRef.current?.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    let isMarquee = false;
    dragCleanupRef.current?.();

    const onMove = (pe: PointerEvent) => {
      if (!isEdit || !wrapRect) {
        onSeekTime(clientToSec(pe.clientX));
        return;
      }
      if (!isMarquee && Math.hypot(pe.clientX - startX, pe.clientY - startY) > 5) {
        isMarquee = true;
      }
      if (isMarquee) {
        setMarqueeBox({
          x1: startX - wrapRect.left,
          y1: startY - wrapRect.top,
          x2: pe.clientX - wrapRect.left,
          y2: pe.clientY - wrapRect.top,
        });
      }
    };

    const onUp = (pe: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      dragCleanupRef.current = null;
      if (isMarquee && wrapRect) {
        const minX = Math.min(startX, pe.clientX);
        const maxX = Math.max(startX, pe.clientX);
        const minY = Math.min(startY, pe.clientY);
        const maxY = Math.max(startY, pe.clientY);
        const hits: TimelineSelKey[] = [];
        const candidates = rowsWrapRef.current?.querySelectorAll<HTMLElement>('[data-clip-key]') || [];
        candidates.forEach((node) => {
          const r = node.getBoundingClientRect();
          if (r.right >= minX && r.left <= maxX && r.bottom >= minY && r.top <= maxY) {
            const key = node.getAttribute('data-clip-key');
            if (key && !hits.includes(key)) hits.push(key);
          }
        });
        setMultiSel(hits);
        setMarqueeBox(null);
      } else {
        if (actorId !== '__unbound__') setSelectedActorId(actorId);
        onSeekTime(tClicked);
      }
    };
    dragCleanupRef.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setMarqueeBox(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleBinDrop = (e: React.DragEvent<HTMLDivElement>, targetActorId: string) => {
    if (!isEdit) return;
    const raw = e.dataTransfer.getData(BIN_DRAG_MIME);
    if (!raw) return;
    e.preventDefault();
    setDropTargetActorId(null);
    try {
      const payload = JSON.parse(raw) as BinDragPayload;
      const dropT = applySnap(clientToSec(e.clientX));
      const actorId = targetActorId === '__unbound__' ? '' : targetActorId;
      if (payload.kind === 'lineup') {
        const l = payload.lineup;
        const newId = `u-${Date.now().toString(36)}`;
        const dur = l.type === 'smoke' ? 18 : l.type === 'molotov' || l.type === 'incendiary' ? 7 : 0.7;
        updateActiveStrat((prev) => {
          const base: StratDocument = {
            ...prev,
            utilities: [
              ...prev.utilities,
              {
                id: newId,
                type: l.type,
                actorId,
                tThrow: dropT,
                flightSec: 1.8,
                durationSec: dur,
                from: [...l.from] as [number, number, number],
                to: [...l.to] as [number, number, number],
                label: l.title,
                throwType: l.throwType,
                note: l.note,
                imageUrl: l.imageUrl,
              },
            ],
          };
          return actorId
            ? assignAndRouteThrower(base, newId, actorId, {
                map: mapMeta,
                autoNav,
                smoothPaths,
                autoRoute: true,
              })
            : base;
        });
        setSelectedUtilityId(newId);
        setMultiSel([`u:${newId}`]);
        onSeekTime(dropT);
      } else if (payload.kind === 'action' && actorId) {
        if (payload.actionId === 'toggle_walk') {
          updateActiveStrat((prev) => {
            const res = splitActorMovementAtTime(prev, actorId, dropT, {
              map: mapMeta,
              autoNav,
              smoothPaths,
            });
            if (res.kIdx < 0) return prev;
            return {
              ...res.strat,
              actors: res.strat.actors.map((a) =>
                a.id === actorId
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
        } else {
          const cfg = {
            hold_2_5: { hold: 2.5, action: 'hold' as const },
            hold_4_0: { hold: 4.0, action: 'hold' as const },
            peek_1_0: { hold: 1.0, action: 'peek' as const },
            plant_c4: { hold: 3.2, action: 'plant' as const },
          }[payload.actionId];
          updateActiveStrat((prev) => {
            const res = splitActorMovementAtTime(prev, actorId, dropT, {
              map: mapMeta,
              autoNav,
              smoothPaths,
              insertHoldSec: cfg.hold,
              action: cfg.action,
              ripple: rippleEdit,
            });
            if (res.kIdx >= 0) {
              setSelectedActorId(actorId, res.kIdx);
              setMultiSel([`kf:${actorId}:${res.kIdx}`]);
            }
            return res.strat;
          });
        }
        onSeekTime(dropT);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  const renderUtilClip = (u: StratDocument['utilities'][number]) => {
    const isUSel = selectedUtilityId === u.id || multiSel.includes(`u:${u.id}`);
    const col = GRENADE_COLOR[u.type] || '#CBD5E1';
    const flightLeft = (u.tThrow / duration) * 100;
    const flightW = Math.max(1.5, (u.flightSec / duration) * 100);
    const activeLeft = ((u.tThrow + u.flightSec) / duration) * 100;
    const activeW = Math.min(100 - activeLeft, (u.durationSec / duration) * 100);
    return (
      <React.Fragment key={u.id}>
        {activeW > 0.3 && (
          <div
            className="absolute top-1/2 -translate-y-1/2 h-2.5 rounded-r-full pointer-events-none"
            style={{
              left: `${activeLeft}%`,
              width: `${activeW}%`,
              backgroundColor: col,
              opacity: 0.24,
            }}
          />
        )}
        <div
          data-testid={`timeline-util-${u.id}`}
          data-clip-key={`u:${u.id}`}
          onPointerDown={(e) => beginUtilDrag(e, u.id, u.actorId, u.tThrow)}
          onContextMenu={(e) => {
            if (!isEdit) return;
            e.preventDefault();
            e.stopPropagation();
            setSelectedUtilityId(u.id);
            setMultiSel([`u:${u.id}`]);
            setCtxMenu({
              x: Math.min(e.clientX, window.innerWidth - 210),
              y: Math.max(16, e.clientY - 260),
              t: u.tThrow,
              actorId: u.actorId || '__unbound__',
              utilId: u.id,
            });
          }}
          className={`absolute top-1/2 -translate-y-1/2 h-[18px] rounded-xs z-20 flex items-center px-1.5 text-[10.5px] font-bold text-[#0B0E13] border border-black/30 overflow-hidden select-none ${
            isUSel ? 'ring-2 ring-[var(--text-primary)] z-30' : 'opacity-95'
          } ${isEdit ? 'cursor-grab active:cursor-grabbing hover:brightness-105' : ''}`}
          style={{
            left: `${flightLeft}%`,
            width: `${flightW}%`,
            minWidth: 24,
            backgroundColor: col,
          }}
          title={`${u.label} (${u.tThrow.toFixed(1)}s · 拖左右改时机 · 上下跨轨道转交投掷人 · Alt+拖复制)`}
        >
          <span className="truncate leading-none">
            {flightW > 8 ? `${GRENADE_SHORT[u.type]} · ${u.label.replace(/\s*@\s*\d+(\.\d+)?s$/, '')}` : GRENADE_SHORT[u.type]}
          </span>
        </div>
        <div
          className="absolute top-0.5 bottom-0.5 w-px pointer-events-none"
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
      className="w-full h-full min-h-0 px-2 sm:px-3 py-1.5 flex flex-col gap-1.5 z-20 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-panel)' }}
    >
      {/* Row 1: Transport, Scene Phase, Time, Zoom, Expand & Playback Speed */}
      <div className="flex items-center justify-between gap-1.5 min-w-0 shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <TacticalTooltip placement="top" title={isPlaying ? '暂停演示' : '播放战术演示'} shortcut="Space">
            <button
              data-testid="strat-play-btn"
              onClick={() => {
                if (currentTime >= duration - 0.05) onSeekTime(0);
                setIsPlaying(!isPlaying);
              }}
              className="w-[var(--play-btn)] h-[var(--play-btn)] rounded flex items-center justify-center bg-[#F0B232] hover:bg-[#e0a224] text-[#0B0E13] transition-colors shadow-sm shrink-0"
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
              className="h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] shrink-0"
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
            className="hidden sm:inline-flex h-[var(--ctl-h)] px-1 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[10px] font-mono-num text-[var(--text-secondary)] shrink-0"
            title="后退 0.5 秒 (,)"
          >
            -0.5
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onSeekTime(Math.min(duration, round1(currentTime + 0.5)));
            }}
            className="hidden sm:inline-flex h-[var(--ctl-h)] px-1 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[10px] font-mono-num text-[var(--text-secondary)] shrink-0"
            title="前进 0.5 秒 (.)"
          >
            +0.5
          </button>
          <TacticalTooltip placement="top" title="整段战术循环播放">
            <button
              onClick={() => setStratLoop(!stratLoop)}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1 flex items-center justify-center rounded shrink-0 ${
                stratLoop
                  ? 'bg-[var(--bg-active)] text-[#F0B232]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Repeat className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>

          {/* Phase Quick Controls */}
          {!strat.review && (strat.phases.length > 0 || isEdit) && (
            <div
              className="flex items-center gap-0.5 px-1 py-0.5 rounded border shrink-0 ml-0.5"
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
                title="上一战术幕 ([)"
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
                <span className="max-w-[74px] sm:max-w-[140px] truncate">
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
                title="下一战术幕 (])"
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

          <div className="font-mono-num text-[12.5px] font-bold shrink-0 whitespace-nowrap tabular-nums flex items-center gap-1 ml-1">
            <span>{currentTime.toFixed(1)}s</span>
            <span className="text-[var(--text-muted)] text-[11px] font-medium hidden sm:inline">/ {Number(duration.toFixed(1))}s</span>
            {isEdit && (
              <button
                type="button"
                onClick={() =>
                  updateActiveStrat((prev) => ({ ...prev, duration: Math.ceil(prev.duration + 5) }))
                }
                className="hidden sm:inline-flex px-1.5 py-0.5 rounded-xs border border-[var(--border-default)] text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                title="延长总时长 +5 秒"
              >
                +5s
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!strat.review && tracksExpanded && (
            <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-mono-num">
              {ZOOM_LEVELS.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setTimelineZoom(z)}
                  className={`px-1.5 py-0.5 rounded-xs ${
                    timelineZoom === z
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-bold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                  title={`时间轴横向缩放 ${z}x (也可用 Ctrl+滚轮)`}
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
              onClick={() => setStoreTracksExpanded(!storeTracksExpanded)}
              className="h-[var(--ctl-h)] px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[var(--text-secondary)] inline-flex items-center gap-1 shrink-0"
              title={tracksExpanded ? '收起多轨时间轴' : '展开 NLE 双层多轨时间轴'}
            >
              {tracksExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{tracksExpanded ? '收起轨道' : '展开轨道'}</span>
            </button>
          )}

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
                className={`px-1.5 py-0.5 rounded-xs font-mono-num text-[11px] transition-colors ${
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
      </div>

      {/* Row 2: Dedicated Sleek NLE Video-Editing Strip (Desktop & Touch Scrollable) */}
      {isEdit && (
        <div
          className="flex items-center gap-1 overflow-x-auto tactical-scroll text-[11.5px] font-medium pt-1 border-t shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center p-0.5 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] shrink-0">
            <button
              type="button"
              data-testid="timeline-tool-select"
              aria-pressed={timelineTool === 'select'}
              onClick={() => setTimelineTool('select')}
              className={`h-6 px-2 rounded-xs inline-flex items-center gap-1 ${
                timelineTool === 'select'
                  ? 'bg-[var(--accent)] text-white font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
              title="选择与框选模式 (拖空地框选多轨片段)"
            >
              <MousePointer2 className="w-3 h-3" /> 选择
            </button>
            <button
              type="button"
              data-testid="timeline-tool-razor"
              aria-pressed={timelineTool === 'razor'}
              onClick={() => setTimelineTool(timelineTool === 'razor' ? 'select' : 'razor')}
              className={`h-6 px-2 rounded-xs inline-flex items-center gap-1 ${
                timelineTool === 'razor'
                  ? 'bg-[#EF4444] text-white font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
              title="剃刀分割工具 (B)：点击任意轨道把走位片段切开"
            >
              <Scissors className="w-3 h-3" /> 剃刀
            </button>
          </div>

          <button
            type="button"
            data-testid="timeline-split-btn"
            onClick={handleSplitClick}
            className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center gap-1 shrink-0"
            title="在当前播放头处分割选中队员的走位片段 (Ctrl+B / S)"
          >
            <Scissors className="w-3.5 h-3.5 text-[#EF4444]" /> 分割
          </button>
          <button
            type="button"
            data-testid="timeline-copy-btn"
            onClick={() => copySelectedTimelineClips()}
            className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center gap-1 shrink-0"
            title="复制所选道具/动作/走位片段 (Ctrl+C)"
          >
            <Copy className="w-3.5 h-3.5" /> 复制
          </button>
          <button
            type="button"
            data-testid="timeline-cut-btn"
            onClick={() => cutSelectedTimelineClips(rippleEdit)}
            className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center gap-1 shrink-0"
            title="剪切所选片段 (Ctrl+X)"
          >
            剪切
          </button>
          <button
            type="button"
            data-testid="timeline-paste-btn"
            disabled={!timelineClipboard}
            onClick={() => pasteTimelineClipsAtPlayhead(selectedActorId)}
            className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center gap-1 disabled:opacity-35 shrink-0"
            title="粘贴到当前播放头及选中队员轨道 (Ctrl+V)"
          >
            <ClipboardPaste className="w-3.5 h-3.5" /> 粘贴
          </button>
          <button
            type="button"
            data-testid="timeline-ripple-delete-btn"
            disabled={!multiSel.length && !selectedUtilityId && selectedWaypointIdx === null}
            onClick={() => rippleDeleteSelectedTimelineClips()}
            className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--danger-dim)] hover:text-[var(--danger)] text-[var(--text-secondary)] inline-flex items-center gap-1 disabled:opacity-35 shrink-0"
            title="波纹删除：删除选中片段并自动收拢后续空隙 (Shift+Del)"
          >
            <Trash2 className="w-3.5 h-3.5" /> 波纹删
          </button>

          <span className="w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0" />

          <button
            type="button"
            data-testid="timeline-ripple-toggle"
            aria-pressed={rippleEdit}
            onClick={() => setRippleEdit((v) => !v)}
            className="h-7 px-2 rounded border inline-flex items-center gap-1 font-medium shrink-0"
            style={
              rippleEdit
                ? { borderColor: 'var(--ae-amber)', backgroundColor: 'var(--ae-amber-dim)', color: 'var(--ae-amber)' }
                : { borderColor: 'var(--border-default)', color: 'var(--text-muted)' }
            }
            title="波纹联动：拖拽走位点或拉伸架枪条时，后续动作与绑定道具自动顺移"
          >
            <Link2 className="w-3.5 h-3.5" /> 波纹
          </button>
          <button
            type="button"
            data-testid="timeline-snap-toggle"
            aria-pressed={snapEnabled}
            onClick={() => setSnapEnabled((v) => !v)}
            className="h-7 px-2 rounded border inline-flex items-center gap-1 font-medium shrink-0"
            style={
              snapEnabled
                ? { borderColor: 'var(--ae-hold)', backgroundColor: 'var(--ae-hold-dim)', color: 'var(--ae-hold)' }
                : { borderColor: 'var(--border-default)', color: 'var(--text-muted)' }
            }
            title="磁吸对齐：自动吸附播放头、阶段边界、其他走位点与道具爆开时间"
          >
            <Magnet className="w-3.5 h-3.5" /> 磁吸
          </button>
          <button
            type="button"
            data-testid="timeline-hold-btn"
            onClick={handleQuickAddHold}
            className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center gap-1 shrink-0"
            title="在所选队员当前走位点追加 2 秒架枪停顿"
          >
            <PauseCircle className="w-3.5 h-3.5" style={{ color: 'var(--ae-hold)' }} /> 架枪+2s
          </button>
          <button
            type="button"
            data-testid="timeline-snap-playhead-btn"
            disabled={!selectedUtilityId && !(selectedActorId && selectedWaypointIdx !== null)}
            onClick={handleAlignSelectedToPlayhead}
            className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] inline-flex items-center gap-1 disabled:opacity-35 shrink-0"
            title="将所选走位点或道具出手时刻对齐到当前播放头"
          >
            <AlignCenterHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--ae-amber)' }} /> 对齐
          </button>
          <button
            type="button"
            data-testid="timeline-calibrate-btn"
            onClick={recalibrateStratTimings}
            className="h-7 px-2 rounded border hover:brightness-95 inline-flex items-center gap-1 font-medium shrink-0"
            style={{
              borderColor: 'var(--ae-hold)',
              backgroundColor: 'var(--ae-hold-dim)',
              color: 'var(--ae-hold)',
            }}
            title="按真实跑速/静步速度校准所有路线，并同步适配绑定道具出手时机与齐投"
          >
            <Clock className="w-3.5 h-3.5" /> 跑速校准
          </button>
          <button
            type="button"
            data-testid="timeline-bin-toggle"
            aria-pressed={binOpen}
            onClick={toggleBin}
            className={`h-7 px-2 rounded border inline-flex items-center gap-1 font-medium shrink-0 ${
              binOpen
                ? 'border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--work-ink)]'
                : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
            title="展开/收起导演素材与动作箱"
          >
            <FolderKanban className="w-3.5 h-3.5" /> 素材箱
          </button>
          {multiSel.length > 1 && (
            <span className="px-1.5 py-0.5 rounded bg-[#4DA6FF]/15 text-[#93C5FD] font-mono-num shrink-0 ml-auto">
              已选 {multiSel.length} 项
            </span>
          )}
        </div>
      )}

      {/* Review Mode Compact Moment Bar */}
      {strat.review ? (
        <div
          ref={lanesRef}
          className="h-7 relative rounded bg-[var(--bg-elevated)] cursor-pointer select-none touch-none"
          onPointerDown={(e) => {
            onSeekTime(clientToSec(e.clientX));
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
        <div
          ref={lanesRef}
          className="h-6 relative rounded bg-[var(--bg-elevated)] cursor-pointer select-none touch-none overflow-hidden"
          onPointerDown={(e) => {
            onSeekTime(clientToSec(e.clientX));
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
        /* Expanded Unified-Scroll Dual-Sublane NLE Multi-Track Workspace */
        <div
          ref={scrollWrapRef}
          className="flex-1 min-h-0 border rounded overflow-auto tactical-scroll"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <div
            className="relative flex flex-col select-none touch-none"
            style={{ minWidth: `max(100%, ${Math.round(740 * timelineZoom)}px)` }}
          >
            {/* Sticky Top Header Row (Corner + Time Ruler + Resizable Phase Band) */}
            <div
              className="sticky top-0 z-30 h-10 shrink-0 flex border-b"
              style={{
                borderColor: 'var(--border-default)',
                backgroundColor: 'var(--bg-panel)',
              }}
            >
              <div
                className="sticky left-0 z-40 w-[132px] sm:w-[172px] shrink-0 px-2.5 border-r flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]"
                style={{
                  borderColor: 'var(--border-default)',
                  backgroundColor: 'var(--bg-panel)',
                }}
              >
                <span className="truncate">轨道 / 队员</span>
                <span className="font-mono-num px-1.5 py-0.2 rounded-xs bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                  {strat.actors.length}
                </span>
              </div>

              <div
                ref={lanesRef}
                className="flex-1 min-w-0 flex flex-col cursor-pointer"
                onPointerDown={(e) => {
                  onSeekTime(clientToSec(e.clientX));
                  startTimeDrag(e, (sec) => onSeekTime(sec));
                }}
              >
                <div className="h-[18px] relative text-[11px] font-semibold font-mono-num text-[var(--text-secondary)]">
                  {rulerTicks.map((tk) => (
                    <div
                      key={tk}
                      className="absolute top-0 bottom-0 flex flex-col items-start pointer-events-none"
                      style={{ left: `${(tk / duration) * 100}%` }}
                    >
                      <span className={`${tk === 0 ? 'pl-1.5' : 'pl-0.5'} leading-none mt-0.5`}>{tk}s</span>
                      <span className="mt-auto h-1.5 w-px bg-[var(--border-strong)]" />
                    </div>
                  ))}
                </div>
                <div className="h-[22px] relative bg-black/15">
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
                              ? 'rgba(148,163,184,0.14)'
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
                            className="w-2 h-full absolute left-0 top-0 cursor-ew-resize hover:bg-[#F0B232]/60"
                          />
                        )}
                        <span className="text-[11px] font-semibold truncate">{ph.title}</span>
                        {isEdit && (
                          <div
                            onPointerDown={(e) => beginPhaseEdgeDrag(e, ph.id, 'end')}
                            className="w-2 h-full absolute right-0 top-0 cursor-ew-resize hover:bg-[#F0B232]/60"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Body Rows: Sticky Left Actor Column + Right Dual-Sublane Lanes */}
            <div ref={rowsWrapRef} className="relative flex flex-col">
              {strat.actors.map((actor) => {
                const isSel = actor.id === selectedActorId;
                const isDropTarget = dropTargetActorId === actor.id;
                const actorUtils = strat.utilities.filter((u) => u.actorId === actor.id);
                const teamCol = actor.side === 'CT' ? '#4DA6FF' : '#F0B232';
                return (
                  <div
                    key={actor.id}
                    className="flex border-b shrink-0"
                    style={{ height: rowH, borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedActorId(actor.id)}
                      className={`sticky left-0 z-20 w-[132px] sm:w-[172px] shrink-0 px-2 border-r flex flex-col justify-center gap-0.5 text-left transition-colors ${
                        isDropTarget
                          ? 'bg-[var(--accent-dim)]'
                          : isSel
                            ? 'bg-[var(--bg-active)]'
                            : 'hover:bg-[var(--bg-hover)]'
                      }`}
                      style={{
                        borderColor: 'var(--border-default)',
                        backgroundColor: isDropTarget || isSel ? undefined : 'var(--bg-panel)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5 w-full">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-[18px] h-[18px] rounded-xs font-mono-num text-[11px] font-bold flex items-center justify-center text-[#0B0E13] shrink-0"
                            style={{ backgroundColor: actor.side === 'CT' ? 'var(--ct)' : 'var(--t)' }}
                          >
                            {actor.slot}
                          </span>
                          <span className="text-[12px] font-bold truncate">{actor.label}</span>
                        </span>
                        {(actor.loadout?.primary || actor.loadout?.secondary) && (
                          <Cs2Icon
                            name={resolveCs2WeaponIconKey(actor.loadout?.primary || actor.loadout?.secondary)}
                            className="h-3 text-[var(--text-secondary)] shrink-0"
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] w-full pl-[24px]">
                        <span>走位 / 道具</span>
                        <span className="flex items-center gap-1 shrink-0">
                          {actor.loadout?.hasC4 && <span className="w-2 h-2 rounded-xs bg-[#EF4444]" title="C4" />}
                          {actor.loadout?.hasKit && <span className="w-2 h-2 rounded-full bg-[#38BDF8]" title="拆弹器" />}
                          {actor.loadout?.utilities?.slice(0, 4).map((g, gi) => (
                            <span key={gi} className="w-2 h-2 rounded-full" style={{ backgroundColor: GRENADE_COLOR[g] }} />
                          ))}
                        </span>
                      </div>
                    </button>

                    <div
                      data-testid={`timeline-track-${actor.id}`}
                      data-track-actor={actor.id}
                      onPointerDown={(e) => handleTrackPointerDown(e, actor.id)}
                      onPointerMove={(e) => {
                        if (isEdit && timelineTool === 'razor') {
                          setRazorHover({ actorId: actor.id, t: clientToSec(e.clientX) });
                        }
                      }}
                      onPointerLeave={() => {
                        if (razorHover?.actorId === actor.id) setRazorHover(null);
                      }}
                      onDragOver={(e) => {
                        if (!isEdit || !e.dataTransfer.types.includes(BIN_DRAG_MIME)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        setDropTargetActorId(actor.id);
                      }}
                      onDragLeave={() => {
                        if (dropTargetActorId === actor.id) setDropTargetActorId(null);
                      }}
                      onDrop={(e) => handleBinDrop(e, actor.id)}
                      onContextMenu={(e) => {
                        if (!isEdit) return;
                        e.preventDefault();
                        setSelectedActorId(actor.id);
                        setCtxMenu({
                          x: Math.min(e.clientX, window.innerWidth - 210),
                          y: Math.max(16, e.clientY - 260),
                          t: clientToSec(e.clientX),
                          actorId: actor.id,
                        });
                      }}
                      className={`flex-1 min-w-0 relative flex flex-col ${
                        timelineTool === 'razor' ? 'cursor-crosshair' : ''
                      } ${
                        isDropTarget
                          ? 'bg-[var(--accent-dim)] ring-1 ring-inset ring-dashed ring-[var(--accent)]'
                          : isSel
                            ? 'bg-[var(--bg-active)]/55'
                            : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      {rulerTicks.map((tk) => (
                        <div
                          key={tk}
                          className="absolute top-0 bottom-0 w-px bg-white/[0.04] pointer-events-none"
                          style={{ left: `${(tk / duration) * 100}%` }}
                        />
                      ))}

                      {timelineTool === 'razor' && razorHover?.actorId === actor.id && (
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-[#EF4444] pointer-events-none z-40"
                          style={{ left: `${(razorHover.t / duration) * 100}%` }}
                        >
                          <span className="absolute -top-0.5 left-1 px-1 rounded-xs bg-[#EF4444] text-white font-mono-num text-[9.5px]">
                            {razorHover.t.toFixed(1)}s
                          </span>
                        </div>
                      )}

                      {/* Upper Sublane (54%): Movement Clips, Hold/Stance Bars & Keyframe Diamonds */}
                      <div className="h-[54%] relative border-b border-white/[0.05]">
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
                          const segKey = `seg:${actor.id}:${sIdx}`;
                          const segSel = multiSel.includes(segKey);
                          return (
                            <div
                              key={segKey}
                              data-clip-key={segKey}
                              onPointerDown={(e) => {
                                if (timelineTool === 'razor') return;
                                e.stopPropagation();
                                setSelectedActorId(actor.id, sIdx + 1);
                                setMultiSel(
                                  e.shiftKey
                                    ? segSel
                                      ? multiSel.filter((x) => x !== segKey)
                                      : [...multiSel, segKey]
                                    : [segKey]
                                );
                              }}
                              className={`absolute top-1/2 -translate-y-1/2 h-[18px] rounded-xs flex items-center pl-3 pr-1.5 overflow-hidden text-[10.5px] font-semibold select-none ${
                                segSel ? 'ring-1 ring-[var(--text-primary)] z-10' : ''
                              } ${isEdit && timelineTool === 'select' ? 'cursor-pointer hover:brightness-110' : ''}`}
                              style={{
                                left: `${left}%`,
                                width: `${width}%`,
                                minWidth: 12,
                                backgroundColor: spd.overspeed
                                  ? 'rgba(239,68,68,0.32)'
                                  : next.walk
                                    ? 'var(--ae-walk-dim)'
                                    : `${teamCol}33`,
                                border: spd.overspeed
                                  ? '1px solid #F87171'
                                  : next.walk
                                    ? '1px dotted var(--ae-walk)'
                                    : `1px solid ${teamCol}77`,
                                color: spd.overspeed
                                  ? '#FCA5A5'
                                  : next.walk
                                    ? 'var(--ae-walk)'
                                    : 'var(--text-primary)',
                              }}
                              title={
                                spd.overspeed
                                  ? `速度过快: ${Math.round(spd.unitsPerSec)} u/s (建议跑速校准)`
                                  : `${next.walk ? '静步' : '跑位'} ~${Math.round(spd.unitsPerSec)} u/s`
                              }
                            >
                              {width > 6 && (
                                <span className="truncate">{next.walk ? '静步' : '跑位'}</span>
                              )}
                            </div>
                          );
                        })}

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
                              data-clip-key={`kf:${actor.id}:${kIdx}`}
                              onPointerDown={(e) => beginHoldMoveOrResize(e, actor.id, kIdx, kf.t, 'move')}
                              onContextMenu={(e) => {
                                if (!isEdit) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setSelectedActorId(actor.id, kIdx);
                                setMultiSel([`kf:${actor.id}:${kIdx}`]);
                                setCtxMenu({
                                  x: Math.min(e.clientX, window.innerWidth - 210),
                                  y: Math.max(16, e.clientY - 260),
                                  t: kf.t,
                                  actorId: actor.id,
                                  kIdx,
                                });
                              }}
                              className="absolute top-1/2 -translate-y-1/2 h-[20px] rounded-xs border flex items-center pl-4 pr-2 text-[11px] font-mono-num font-bold overflow-hidden z-10 cursor-grab active:cursor-grabbing"
                              style={{
                                left: `${left}%`,
                                width: `${width}%`,
                                minWidth: 42,
                                borderColor: hColor,
                                backgroundColor: hBg,
                                color: hColor,
                              }}
                              title={`驻留 ${hold.toFixed(1)}s（拖中央移动/跨轨转交，Alt+拖复制，拖右边缘调时长）`}
                            >
                              <span className="truncate">{hTag}{hold.toFixed(1)}s</span>
                              {isEdit && (
                                <div
                                  onPointerDown={(e) => beginHoldMoveOrResize(e, actor.id, kIdx, kf.t, 'resize')}
                                  className="w-2.5 h-full absolute right-0 top-0 cursor-ew-resize hover:bg-white/40"
                                  title="拖拽调整停顿/架枪时长"
                                />
                              )}
                            </div>
                          );
                        })}

                        {actor.keyframes.map((kf, kIdx) => {
                          const isWpSel =
                            (isSel && selectedWaypointIdx === kIdx) ||
                            multiSel.includes(`kf:${actor.id}:${kIdx}`);
                          return (
                            <div
                              key={`kf-${kIdx}`}
                              data-testid={`timeline-kf-${actor.id}-${kIdx}`}
                              data-clip-key={`kf:${actor.id}:${kIdx}`}
                              onPointerDown={(e) => beginKfDrag(e, actor.id, kIdx, kf.t)}
                              onContextMenu={(e) => {
                                if (!isEdit) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setSelectedActorId(actor.id, kIdx);
                                setMultiSel([`kf:${actor.id}:${kIdx}`]);
                                setCtxMenu({
                                  x: Math.min(e.clientX, window.innerWidth - 210),
                                  y: Math.max(16, e.clientY - 260),
                                  t: kf.t,
                                  actorId: actor.id,
                                  kIdx,
                                });
                              }}
                              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[18px] h-[18px] flex items-center justify-center z-20 ${
                                isEdit ? 'cursor-ew-resize' : ''
                              }`}
                              style={{ left: `${(kf.t / duration) * 100}%` }}
                              title={`${actor.label} 点#${kIdx + 1} (${kf.t.toFixed(1)}s${kf.holdSec ? `，架枪${kf.holdSec.toFixed(1)}s` : ''}${kf.walk ? '，静步' : ''})`}
                            >
                              <span
                                className={`block rotate-45 transition-transform ${
                                  isWpSel ? 'w-3 h-3 ring-2 ring-[#F0B232]' : 'w-2.5 h-2.5 hover:scale-125'
                                }`}
                                style={{
                                  backgroundColor: isWpSel ? '#F0B232' : teamCol,
                                  border: '1px solid #0B0E13',
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Lower Sublane (46%): Bound 2-Stage Utility Clips */}
                      <div className="h-[46%] relative">
                        {actorUtils.map(renderUtilClip)}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Unbound Utilities Track */}
              {(unboundUtilities.length > 0 || dropTargetActorId === '__unbound__') && (
                <div className="flex h-9 border-b shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div
                    className={`sticky left-0 z-20 w-[132px] sm:w-[172px] shrink-0 px-2 border-r flex items-center justify-between text-[11px] font-medium ${
                      dropTargetActorId === '__unbound__'
                        ? 'bg-[var(--accent-dim)] text-[var(--work-ink)] font-semibold'
                        : 'text-[var(--text-muted)]'
                    }`}
                    style={{
                      borderColor: 'var(--border-default)',
                      backgroundColor: dropTargetActorId === '__unbound__' ? undefined : 'var(--bg-panel)',
                    }}
                  >
                    <span>独立道具轨</span>
                    <span className="font-mono-num">{unboundUtilities.length}</span>
                  </div>
                  <div
                    data-testid="timeline-track-__unbound__"
                    data-track-actor="__unbound__"
                    onPointerDown={(e) => handleTrackPointerDown(e, '__unbound__')}
                    onDragOver={(e) => {
                      if (!isEdit || !e.dataTransfer.types.includes(BIN_DRAG_MIME)) return;
                      e.preventDefault();
                      setDropTargetActorId('__unbound__');
                    }}
                    onDragLeave={() => {
                      if (dropTargetActorId === '__unbound__') setDropTargetActorId(null);
                    }}
                    onDrop={(e) => handleBinDrop(e, '__unbound__')}
                    className={`flex-1 min-w-0 relative ${
                      dropTargetActorId === '__unbound__'
                        ? 'bg-[var(--accent-dim)] ring-1 ring-inset ring-dashed ring-[var(--accent)]'
                        : ''
                    }`}
                  >
                    {unboundUtilities.map(renderUtilClip)}
                  </div>
                </div>
              )}

              {/* Marquee Selection Box */}
              {marqueeBox && (
                <div
                  className="absolute pointer-events-none z-50 border border-[#4DA6FF] bg-[#4DA6FF]/20 rounded-xs"
                  style={{
                    left: Math.min(marqueeBox.x1, marqueeBox.x2),
                    top: Math.min(marqueeBox.y1, marqueeBox.y2),
                    width: Math.abs(marqueeBox.x2 - marqueeBox.x1),
                    height: Math.abs(marqueeBox.y2 - marqueeBox.y1),
                  }}
                />
              )}
            </div>

            {/* Full-Height Snap Guide & Playhead aligned precisely to right lane */}
            <div className="pointer-events-none absolute top-0 bottom-0 left-[132px] sm:left-[172px] right-0 z-40">
              {snapGuideT !== null && (
                <div
                  className="absolute top-0 bottom-0 w-px bg-[#38BDF8]"
                  style={{ left: `${(snapGuideT / duration) * 100}%` }}
                />
              )}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#F0B232]"
                style={{ left: `${pct}%` }}
              >
                <div className="w-2.5 h-2.5 -ml-1 bg-[#F0B232] rotate-45 -mt-0.5 shadow-sm" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Cross-Track Drag Badge */}
      {dragBadge && (
        <div
          className="fixed z-50 px-2 py-0.5 rounded bg-black/90 text-white border border-[var(--accent)] font-mono-num text-[10px] pointer-events-none shadow-lg"
          style={{ left: dragBadge.x, top: dragBadge.y }}
        >
          {dragBadge.text}
        </div>
      )}

      {/* Right-Click NLE Context Menu */}
      {ctxMenu && (
        <div
          data-testid="timeline-context-menu"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: ctxMenu.x,
            top: ctxMenu.y,
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          }}
          className="fixed z-50 w-52 rounded-lg border shadow-2xl py-1 text-xs flex flex-col"
        >
          <div className="px-3 py-1 text-[10px] font-mono-num text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
            {ctxMenu.t.toFixed(1)}s · {ctxMenu.actorId === '__unbound__' ? '独立道具轨' : strat.actors.find((a) => a.id === ctxMenu.actorId)?.label || ''}
          </div>
          {ctxMenu.actorId !== '__unbound__' && (
            <>
              <button
                type="button"
                className="px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] flex items-center gap-2"
                onClick={() => {
                  const res = splitActorMovementAtTime(strat, ctxMenu.actorId, ctxMenu.t, {
                    map: mapMeta,
                    autoNav,
                    smoothPaths,
                  });
                  if (res.strat !== strat) updateActiveStrat(() => res.strat);
                  setCtxMenu(null);
                }}
              >
                <Scissors className="w-3.5 h-3.5 text-[#EF4444]" /> 在此处分割走位
              </button>
              <button
                type="button"
                className="px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] flex items-center gap-2"
                onClick={() => {
                  const res = splitActorMovementAtTime(strat, ctxMenu.actorId, ctxMenu.t, {
                    map: mapMeta,
                    autoNav,
                    smoothPaths,
                    insertHoldSec: 2,
                    action: 'hold',
                    ripple: rippleEdit,
                  });
                  updateActiveStrat(() => res.strat);
                  setCtxMenu(null);
                }}
              >
                <PauseCircle className="w-3.5 h-3.5 text-[#38BDF8]" /> 插入 2.0s 架枪驻留
              </button>
            </>
          )}
          {ctxMenu.kIdx !== undefined && ctxMenu.actorId !== '__unbound__' && (
            <button
              type="button"
              className="px-3 py-1.5 text-left hover:bg-[var(--bg-hover)]"
              onClick={() => {
                toggleActorWaypointWalk(ctxMenu.actorId, ctxMenu.kIdx!);
                setCtxMenu(null);
              }}
            >
              切换静步 / 跑动
            </button>
          )}
          {ctxMenu.utilId && (
            <>
              <button
                type="button"
                className="px-3 py-1.5 text-left hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  routeThrowerToUtility(ctxMenu.utilId!);
                  setCtxMenu(null);
                }}
              >
                自动跑位至此道具投掷点
              </button>
              <div className="px-3 py-1 text-[10px] text-[var(--text-muted)]">转交投掷人：</div>
              <div className="px-2 pb-1 flex flex-wrap gap-1">
                {strat.actors.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      assignUtilityThrower(ctxMenu.utilId!, a.id, false);
                      setCtxMenu(null);
                    }}
                    className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[10px] font-mono-num"
                  >
                    #{a.slot}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    assignUtilityThrower(ctxMenu.utilId!, '', false);
                    setCtxMenu(null);
                  }}
                  className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[10px]"
                >
                  独立
                </button>
              </div>
            </>
          )}
          <div className="my-1 h-px bg-[var(--border-subtle)]" />
          <button
            type="button"
            className="px-3 py-1.5 text-left hover:bg-[var(--bg-hover)]"
            onClick={() => {
              copySelectedTimelineClips();
              setCtxMenu(null);
            }}
          >
            复制片段 (Ctrl+C)
          </button>
          <button
            type="button"
            className="px-3 py-1.5 text-left hover:bg-[var(--bg-hover)]"
            onClick={() => {
              cutSelectedTimelineClips(rippleEdit);
              setCtxMenu(null);
            }}
          >
            剪切片段 (Ctrl+X)
          </button>
          <button
            type="button"
            disabled={!timelineClipboard}
            className="px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] disabled:opacity-40"
            onClick={() => {
              onSeekTime(ctxMenu.t);
              pasteTimelineClipsAtPlayhead(ctxMenu.actorId);
              setCtxMenu(null);
            }}
          >
            粘贴到此轨道 (Ctrl+V)
          </button>
          {ctxMenu.actorId !== '__unbound__' && strat.actors.length >= 2 && (
            <button
              type="button"
              className="px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-[#F0B232]"
              onClick={() => {
                const other = strat.actors.find((a) => a.id !== ctxMenu.actorId);
                if (other) applyBuddyTradeRoute(other.id, ctxMenu.actorId, 0.8);
                setCtxMenu(null);
              }}
            >
              套用 #{strat.actors.find((a) => a.id !== ctxMenu.actorId)?.slot} 的补枪路线 (+0.8s)
            </button>
          )}
          <div className="my-1 h-px bg-[var(--border-subtle)]" />
          <button
            type="button"
            className="px-3 py-1.5 text-left hover:bg-[var(--danger-dim)] text-[var(--danger)]"
            onClick={() => {
              rippleDeleteSelectedTimelineClips();
              setCtxMenu(null);
            }}
          >
            波纹删除 (Shift+Del)
          </button>
        </div>
      )}
    </footer>
  );
};
