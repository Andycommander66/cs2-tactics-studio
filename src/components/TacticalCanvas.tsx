import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Check, Copy, Crosshair, Flame, Hand, Maximize, Minus, Plus, RotateCcw, Route, Trash2, Undo2, X } from 'lucide-react';
import { CS_MAPS } from '../data/maps';
import { CameraController } from '../engine/CameraController';
import {
  getStageLayout,
  stageToWorld,
  worldToStage,
} from '../engine/CoordMapper';
import { preloadMapAssets, registerAssetListener } from '../engine/MapAssetCache';
import {
  drawRulerOverlay,
  hitTestRadarStage,
  interpolateRoundPlayers,
  renderReplayFrame,
  type RenderOptions,
} from '../engine/ReplayRenderer';
import {
  evaluateActorAtTime,
  getActorAimHandleStagePos,
  getActorSegmentMidpoints,
  renderStratFrame,
} from '../engine/StratAnimator';
import {
  computePolylineMetrics,
  estimateRealisticMoveSec,
  findCorridorPathWorld,
} from '../engine/mapPathfinder';
import {
  assignAndRouteThrower,
  syncLinkedWaypointToUtilityHandle,
} from '../engine/stratChoreography';
import { recordDirectorActorMove } from '../engine/timelineClips';
import { useStudioStore } from '../store/useStudioStore';
import { DraggableHudWidget } from './WorkspaceChrome';
import { BIN_DRAG_MIME, type BinDragPayload } from './StratDirectorBin';
import type { GrenadeType, ReplayDemo, ReplayRound } from '../types/replay';
import type { StratDocument, StratTool, ThrowTechnique } from '../types/strat';

export interface TacticalCanvasHandle {
  resetCamera: () => void;
  getCanvasElement: () => HTMLCanvasElement | null;
  seekReplayTick: (tick: number) => void;
  seekStratTime: (t: number) => void;
}

interface TacticalCanvasProps {
  activeDemo?: ReplayDemo;
  activeRound?: ReplayRound;
  activeStrat?: StratDocument;
  activeUtilityType: GrenadeType;
  onUpdateUtilityType?: (g: GrenadeType) => void;
  onReplayTickUi: (tick: number) => void;
  onStratTimeUi: (t: number) => void;
  onDropFiles: (files: FileList) => void;
  onOpenLineupLightbox?: (url: string, title: string) => void;
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-4) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2));
  return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
}

function pointInPolygon(px: number, py: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const THROW_BADGES: Record<ThrowTechnique, string> = {
  stand: '站立直投',
  jumpthrow: '跳投',
  run_jumpthrow: '跑动跳投',
  w_jumpthrow: 'W+跳投',
  right_click: '右键近投',
  both_click: '双键投',
};

const TOOL_STATUS_META: Record<StratTool, { name: string; key: string; hint: string }> = {
  select: { name: '选择操控', key: 'V', hint: '点选/框选队员或道具，双击空地快速加走位点' },
  waypoint: { name: '走位路线', key: 'W', hint: '点击地图添加队员走位路线点' },
  utility: { name: '动画道具', key: '1-4', hint: '按住站位点拖向落点生成投掷效果' },
  lineup: { name: '瞄点说明卡', key: 'U', hint: '按住站位点拖向落点生成瞄点参考卡' },
  arrow: { name: '实线箭头', key: 'A', hint: '拖拽绘制主攻方向箭头' },
  dashed: { name: '虚线转点', key: 'D', hint: '拖拽绘制假打/转点虚线' },
  pen: { name: '自由画笔', key: 'P', hint: '按住自由绘制标注线条' },
  zone: { name: '控图区域', key: 'Z', hint: '逐点点击勾勒控图域，双击闭合' },
  text: { name: '文字标注', key: 'T', hint: '点击地图输入地名或战术要领' },
  eraser: { name: '橡皮擦除', key: 'E', hint: '点击已绘制线条、文字或道具删除' },
};

function isEditableEl(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(el.isContentEditable || el.closest('[contenteditable="true"]'));
}

export const TacticalCanvas = React.forwardRef<TacticalCanvasHandle, TacticalCanvasProps>(
  (
    {
      activeDemo,
      activeRound,
      activeStrat,
      activeUtilityType,
      onUpdateUtilityType,
      onReplayTickUi,
      onStratTimeUi,
      onDropFiles,
      onOpenLineupLightbox,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const cameraRef = useRef(new CameraController());

    const mode = useStudioStore((s) => s.mode);
    const mapId = useStudioStore((s) => s.mapId);
    const floorMode = useStudioStore((s) => s.floorMode);
    const followPlayerId = useStudioStore((s) => s.followPlayerId);
    const setFollowPlayerId = useStudioStore((s) => s.setFollowPlayerId);

    const setIsPlaying = useStudioStore((s) => s.setIsPlaying);
    const replayCurrentTick = useStudioStore((s) => s.replayCurrentTick);

    const stratViewMode = useStudioStore((s) => s.stratViewMode);
    const stratTool = useStudioStore((s) => s.stratTool);
    const drawColor = useStudioStore((s) => s.drawColor);
    const rulerActive = useStudioStore((s) => s.rulerActive);
    const setRulerActive = useStudioStore((s) => s.setRulerActive);
    const setStratTool = useStudioStore((s) => s.setStratTool);
    const selectedActorId = useStudioStore((s) => s.selectedActorId);
    const setSelectedActorId = useStudioStore((s) => s.setSelectedActorId);
    const selectedWaypointIdx = useStudioStore((s) => s.selectedWaypointIdx);
    const setSelectedWaypointIdx = useStudioStore((s) => s.setSelectedWaypointIdx);
    const selectedUtilityId = useStudioStore((s) => s.selectedUtilityId);
    const setSelectedUtilityId = useStudioStore((s) => s.setSelectedUtilityId);
    const selectedLineupId = useStudioStore((s) => s.selectedLineupId);
    const setSelectedLineupId = useStudioStore((s) => s.setSelectedLineupId);
    const selectedDrawingId = useStudioStore((s) => s.selectedDrawingId);
    const setSelectedDrawingId = useStudioStore((s) => s.setSelectedDrawingId);
    const selectedIds = useStudioStore((s) => s.selectedIds);
    const setSelectedIds = useStudioStore((s) => s.setSelectedIds);
    const toggleSelectId = useStudioStore((s) => s.toggleSelectId);
    const setRightPanelOpen = useStudioStore((s) => s.setRightPanelOpen);
    const deleteSelectedWaypoint = useStudioStore((s) => s.deleteSelectedWaypoint);
    const syncUtilityToLineup = useStudioStore((s) => s.syncUtilityToLineup);
    const convertLineupToUtility = useStudioStore((s) => s.convertLineupToUtility);
    const stratCurrentTime = useStudioStore((s) => s.stratCurrentTime);
    const autoNav = useStudioStore((s) => s.autoNav);
    const smoothPaths = useStudioStore((s) => s.smoothPaths);
    const updateActiveStrat = useStudioStore((s) => s.updateActiveStrat);
    const commitStratSnapshot = useStudioStore((s) => s.commitStratSnapshot);
    const batchDeleteSelected = useStudioStore((s) => s.batchDeleteSelected);
    const duplicateSelected = useStudioStore((s) => s.duplicateSelected);
    const utilityThrowerId = useStudioStore((s) => s.utilityThrowerId);
    const setUtilityThrowerId = useStudioStore((s) => s.setUtilityThrowerId);
    const autoRouteThrower = useStudioStore((s) => s.autoRouteThrower);
    const setAutoRouteThrower = useStudioStore((s) => s.setAutoRouteThrower);
    const assignUtilityThrower = useStudioStore((s) => s.assignUtilityThrower);
    const routeThrowerToUtility = useStudioStore((s) => s.routeThrowerToUtility);
    const setActorWaypointHold = useStudioStore((s) => s.setActorWaypointHold);
    const retimeActorWaypoint = useStudioStore((s) => s.retimeActorWaypoint);
    const toggleActorWaypointWalk = useStudioStore((s) => s.toggleActorWaypointWalk);
    const directorAutoKey = useStudioStore((s) => s.directorAutoKey);
    const setDirectorAutoKey = useStudioStore((s) => s.setDirectorAutoKey);

    const [dragOver, setDragOver] = useState(false);
    const [spacePressed, setSpacePressed] = useState(false);
    const [panMode, setPanMode] = useState(false);
    const [multiSelectMode, setMultiSelectMode] = useState(false);
    const [zoneDraftCount, setZoneDraftCount] = useState(0);
    const spacePressedRef = useRef(false);
    const [hoveredLineupId, setHoveredLineupId] = useState<string | null>(null);
    const [hoveredUtilityId, setHoveredUtilityId] = useState<string | null>(null);
    const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
    const [cameraTick, setCameraTick] = useState(0);
    const [contextMenu, setContextMenu] = useState<{
      x: number;
      y: number;
      world: { x: number; y: number; z: number; floor: 'upper' | 'lower' };
      hitActorId?: string;
      hitUtilityId?: string;
      hitWaypointIdx?: number;
      hitDrawingId?: string;
    } | null>(null);
    const rulerSegmentRef = useRef<{
      from: { x: number; y: number; z: number };
      to: { x: number; y: number; z: number };
    } | null>(null);
    const [textPrompt, setTextPrompt] = useState<{
      x: number;
      y: number;
      floor: 'upper' | 'lower';
      sx: number;
      sy: number;
    } | null>(null);
    const [textInput, setTextInput] = useState('');

    // Mutable high-frequency playback refs
    const replayTickRef = useRef(replayCurrentTick);
    const stratTimeRef = useRef(stratCurrentTime);
    const lastUiSyncRef = useRef(0);
    const hoveredLineupRef = useRef<string | null>(null);
    const hoveredUtilityRef = useRef<string | null>(null);
    const lastHoverStageRef = useRef<[number, number] | null>(null);
    const lastHoveredCalloutRef = useRef<string | null>(null);
    const dragStartDocRef = useRef<StratDocument | null>(null);
    const roundEndHoldRef = useRef<{ roundNumber: number; startedAt: number } | null>(null);
    const [roundTransition, setRoundTransition] = useState<{
      winner: 'CT' | 'T';
      curNum: number;
      nextNum: number;
    } | null>(null);
    const wakeCanvas = useRef<(() => void) | null>(null);
    const invalidate = React.useCallback(() => wakeCanvas.current?.(), []);
    const mapStyle = useStudioStore((s) => s.mapStyle);

    // Track Space key for Space+Drag canvas pan
    useEffect(() => {
      const onDown = (e: KeyboardEvent) => {
        if (e.code === 'Space' && !isEditableEl(e.target)) {
          spacePressedRef.current = true;
          setSpacePressed(true);
        }
      };
      const onUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          spacePressedRef.current = false;
          setSpacePressed(false);
        }
      };
      const onBlur = () => {
        spacePressedRef.current = false;
        setSpacePressed(false);
      };
      window.addEventListener('keydown', onDown);
      window.addEventListener('keyup', onUp);
      window.addEventListener('blur', onBlur);
      return () => {
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        window.removeEventListener('blur', onBlur);
      };
    }, []);

    // Cancel pending zone/text prompt when tool switches or Esc pressed
    useEffect(() => {
      if (stratTool !== 'zone' && interactionRef.current.mode === 'zone-poly') {
        interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
        previewDrawRef.current = null;
        setZoneDraftCount(0);
      }
      if (stratTool !== 'select' && multiSelectMode) {
        setMultiSelectMode(false);
      }
      if (stratTool !== 'text' && textPrompt) {
        setTextPrompt(null);
      }
      if (stratTool !== 'waypoint' || stratViewMode !== 'edit' || mode !== 'strat') {
        waypointPreviewRef.current = null;
      }
    }, [stratTool, stratViewMode, mode]);

    useEffect(() => {
      if (!rulerActive) {
        rulerSegmentRef.current = null;
      }
    }, [rulerActive, mapId]);

    // Sync external seeks into refs
    useEffect(() => {
      replayTickRef.current = replayCurrentTick;
      invalidate();
    }, [replayCurrentTick]);

    useEffect(() => {
      roundEndHoldRef.current = null;
      setRoundTransition(null);
    }, [activeRound?.number, activeDemo?.id]);

    useEffect(() => {
      stratTimeRef.current = stratCurrentTime;
      invalidate();
    }, [stratCurrentTime]);

    // Preload map images & subscribe SVG icon cache listener
    const mapMeta = CS_MAPS[mapId];
    useEffect(() => {
      preloadMapAssets(mapMeta, invalidate, mapStyle);
    }, [mapMeta, mapStyle, invalidate]);
    useEffect(() => {
      return registerAssetListener(invalidate);
    }, []);

    useEffect(() => {
      const layout = getStageLayout(mapMeta, floorMode);
      cameraRef.current.reset(layout.stageWidth, layout.stageHeight, true);
      setCameraTick((v) => v + 1);
    }, [mapId, floorMode, mapMeta]);

    useImperativeHandle(ref, () => ({
      resetCamera: () => {
        const layout = getStageLayout(mapMeta, floorMode);
        cameraRef.current.reset(layout.stageWidth, layout.stageHeight, false);
        invalidate();
        setCameraTick((v) => v + 1);
      },
      getCanvasElement: () => canvasRef.current,
      seekReplayTick: (t: number) => {
        replayTickRef.current = t;
        onReplayTickUi(t);
      },
      seekStratTime: (t: number) => {
        stratTimeRef.current = t;
        onStratTimeUi(t);
      },
    }));

    // Interaction & Multi-Touch Pinch Refs
    const activePointersRef = useRef<Map<number, { clientX: number; clientY: number }>>(new Map());
    const pinchPrevRef = useRef<{ dist: number; cx: number; cy: number } | null>(null);
    const longPressTimerRef = useRef<number | null>(null);
    const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
    const lastTapRef = useRef<{ ts: number; x: number; y: number } | null>(null);
    const lastPointerTypeRef = useRef<string>('mouse');
    const clearLongPress = () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      longPressOriginRef.current = null;
    };
    const interactionRef = useRef<{
      mode:
        | 'none'
        | 'pan'
        | 'pinch'
        | 'pinch-cooldown'
        | 'touch-idle'
        | 'measure'
        | 'drag-actor'
        | 'rotate-actor'
        | 'drag-waypoint'
        | 'drag-util-handle'
        | 'drag-lineup-handle'
        | 'drag-drawing'
        | 'marquee'
        | 'draw-pen'
        | 'draw-line'
        | 'draw-util'
        | 'zone-poly';
      lastX: number;
      lastY: number;
      downX?: number;
      downY?: number;
      isRightClick?: boolean;
      rightWorld?: { x: number; y: number; z: number; floor: 'upper' | 'lower' };
      lastWorldX?: number;
      lastWorldY?: number;
      actorId?: string;
      waypointIdx?: number;
      utilId?: string;
      lineupId?: string;
      drawingId?: string;
      handleEnd?: 'from' | 'to' | 'both';
      points: [number, number][];
      startWorld?: { x: number; y: number; z: number; floor: 'upper' | 'lower' };
      currentWorld?: { x: number; y: number; z: number; floor: 'upper' | 'lower' };
    }>({ mode: 'none', lastX: 0, lastY: 0, points: [] });

    const previewDrawRef = useRef<{
      kind: string;
      points: [number, number][];
      color: string;
      utilRadiusStage?: number;
    } | null>(null);

    const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
    const waypointPreviewRef = useRef<{
      from: [number, number, number];
      to: [number, number, number];
      color?: string;
    } | null>(null);

    // ResizeObserver for crisp HiDPI canvas
    const sizeRef = useRef({ w: 800, h: 600 });
    useEffect(() => {
      const el = containerRef.current;
      const canvas = canvasRef.current;
      if (!el || !canvas) return;

      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        sizeRef.current = { w: Math.max(100, rect.width), h: Math.max(100, rect.height) };
        canvas.width = Math.round(sizeRef.current.w * dpr);
        canvas.height = Math.round(sizeRef.current.h * dpr);
        invalidate();
        setCameraTick((v) => v + 1);
      };
      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    // Schedule one frame on invalidation. Only playback, recording and damping keep it awake.
    useEffect(() => {
      let raf = 0;
      let prevTs = performance.now();
      let visible = true;
      const canvas = canvasRef.current;
      const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        prevTs = performance.now();
        invalidate();
      });
      if (canvas) observer?.observe(canvas);
      function schedule() {
        if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tickFrame);
      }
      wakeCanvas.current = schedule;
      document.addEventListener('visibilitychange', schedule);
      const unsubscribe = useStudioStore.subscribe((state, previous) => {
        if (state.isPlaying !== previous.isPlaying) prevTs = performance.now();
        schedule();
      });
      // Drawing previews live in refs, so React renders alone cannot signal changes.
      const events = ['pointerdown', 'pointermove', 'pointerup', 'pointerleave', 'pointercancel', 'wheel', 'touchmove'];
      events.forEach(name => canvas?.addEventListener(name, invalidate, true));
      invalidate();

      function tickFrame(now: number) {
        raf = 0;
        const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
        prevTs = now;
        const state = useStudioStore.getState();
        if (!visible || document.hidden) return;
        const ctx = canvas?.getContext('2d');
        if (!ctx) return;

        const curMap = CS_MAPS[state.mapId];
        const layout = getStageLayout(curMap, state.floorMode);

        // Advance playback clocks
        if (state.isPlaying) {
          if (state.mode === 'replay' && activeDemo && activeRound) {
            const nextTick =
              replayTickRef.current + dt * activeDemo.meta.tickRate * state.playbackSpeed;
            if (nextTick >= activeRound.endTick) {
              replayTickRef.current = activeRound.endTick;
              const nextRound = activeDemo.rounds[state.selectedRoundIdx + 1];
              if (state.autoNextRound && nextRound) {
                if (!roundEndHoldRef.current || roundEndHoldRef.current.roundNumber !== activeRound.number) {
                  roundEndHoldRef.current = { roundNumber: activeRound.number, startedAt: now };
                  onReplayTickUi(activeRound.endTick);
                  setRoundTransition({
                    winner: activeRound.winner,
                    curNum: activeRound.number,
                    nextNum: nextRound.number,
                  });
                } else if (now - roundEndHoldRef.current.startedAt >= 650) {
                  roundEndHoldRef.current = null;
                  setRoundTransition(null);
                  replayTickRef.current = nextRound.freezeEndTick;
                  state.advanceToNextRound();
                }
              } else {
                setIsPlaying(false);
                onReplayTickUi(activeRound.endTick);
              }
            } else {
              roundEndHoldRef.current = null;
              replayTickRef.current = nextTick;
            }
          } else if (state.mode === 'strat' && activeStrat) {
            let nextT = stratTimeRef.current + dt * state.playbackSpeed;
            const loopPh = state.loopPhaseId
              ? activeStrat.phases.find((p) => p.id === state.loopPhaseId)
              : null;

            if (loopPh) {
              if (nextT > loopPh.end || nextT < loopPh.start) {
                nextT = loopPh.start;
              }
            } else if (nextT >= activeStrat.duration) {
              if (state.stratLoop) {
                nextT = 0;
              } else {
                nextT = activeStrat.duration;
                onStratTimeUi(nextT);
                setIsPlaying(false);
              }
            }
            stratTimeRef.current = nextT;
          }
        }

        // POV follow camera update
        if (state.mode === 'replay' && activeDemo && activeRound && state.followPlayerId !== null) {
          const players = interpolateRoundPlayers(activeDemo, activeRound, replayTickRef.current);
          const target = players.find((p) => p.id === state.followPlayerId);
          if (target && target.alive) {
            const st = worldToStage(target.x, target.y, target.z, curMap, state.floorMode);
            cameraRef.current.followPoint(st.sx, st.sy, 2.1);
          }
        }

        const camera = cameraRef.current;
        const { cx, cy, zoom } = camera;
        if (camera.step(dt) && (cx !== camera.cx || cy !== camera.cy || zoom !== camera.zoom)) invalidate();

        // Render stage
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const { w, h } = sizeRef.current;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#090C11';
        ctx.fillRect(0, 0, w, h);

        const { scale, tx, ty } = cameraRef.current.getTransform(
          w,
          h,
          layout.stageWidth,
          layout.stageHeight
        );
        ctx.save();
        ctx.translate(tx, ty);
        ctx.scale(scale, scale);

        const renderOpts: RenderOptions = {
          map: curMap,
          mapStyle: state.mapStyle,
          floorMode: state.floorMode,
          calloutLang: state.calloutLang,
          showFov: state.showFov,
          showTrails: state.showTrails,
          showHeatmap: state.showHeatmap,
          heatmapMode: state.heatmapMode,
          showUtilities: state.showUtilities,
          showNames: state.showNames,
          followPlayerId: state.followPlayerId,
          cameraZoom: cameraRef.current.zoom,
          screenScale: scale,
          hoverStagePos: lastHoverStageRef.current,
        };

        if (state.mode === 'replay' && activeDemo && activeRound) {
          renderReplayFrame(
            ctx,
            activeDemo,
            activeRound,
            replayTickRef.current,
            renderOpts
          );
          if (now - lastUiSyncRef.current > 85) {
            lastUiSyncRef.current = now;
            if (state.isPlaying) onReplayTickUi(Math.round(replayTickRef.current));
          }
        } else if (state.mode === 'strat' && activeStrat) {
          renderStratFrame(
            ctx,
            activeStrat,
            stratTimeRef.current,
            renderOpts,
            state.selectedActorId,
            state.selectedLineupId,
            previewDrawRef.current,
            {
              stratViewMode: state.stratViewMode,
              reviewSide: state.reviewSide,
              selectedIds: state.selectedIds,
              selectedWaypointIdx: state.selectedWaypointIdx,
              selectedUtilityId: state.selectedUtilityId,
              hoveredUtilityId: hoveredUtilityRef.current,
              hoveredLineupId: hoveredLineupRef.current,
              marqueeRect: marqueeRef.current,
              smoothPaths: state.smoothPaths,
              autoNav: state.autoNav,
              waypointPreview: waypointPreviewRef.current,
            }
          );
          if (state.isPlaying && now - lastUiSyncRef.current > 70) {
            lastUiSyncRef.current = now;
            onStratTimeUi(stratTimeRef.current);
          }
        }

        if (rulerSegmentRef.current) {
          drawRulerOverlay(
            ctx,
            rulerSegmentRef.current.from,
            rulerSegmentRef.current.to,
            curMap,
            state.floorMode
          );
        }

        ctx.restore();
        if (state.isPlaying || state.isRecordingVideo) schedule();
      }

      return () => {
        wakeCanvas.current = null;
        document.removeEventListener('visibilitychange', schedule);
        cancelAnimationFrame(raf);
        unsubscribe();
        observer?.disconnect();
        events.forEach(name => canvas?.removeEventListener(name, invalidate, true));
      };
    }, [activeDemo, activeRound, activeStrat, onReplayTickUi, onStratTimeUi, setIsPlaying]);

    // Convert mouse event to stage & world coordinates
    const eventToCoords = (clientX: number, clientY: number) => {
      const rect = containerRef.current!.getBoundingClientRect();
      const screenX = clientX - rect.left;
      const screenY = clientY - rect.top;
      const layout = getStageLayout(mapMeta, floorMode);
      const [sx, sy] = cameraRef.current.screenToStage(
        screenX,
        screenY,
        sizeRef.current.w,
        sizeRef.current.h,
        layout.stageWidth,
        layout.stageHeight
      );
      const world = stageToWorld(sx, sy, mapMeta, floorMode);
      return { screenX, screenY, sx, sy, world };
    };

    const stageToScreenPos = (sx: number, sy: number): [number, number] => {
      const layout = getStageLayout(mapMeta, floorMode);
      const { scale, tx, ty } = cameraRef.current.getTransform(
        sizeRef.current.w,
        sizeRef.current.h,
        layout.stageWidth,
        layout.stageHeight
      );
      return [tx + sx * scale, ty + sy * scale];
    };

    const appendActorWaypoint = (world: { x: number; y: number; z: number }, targetId?: string) => {
      if (!activeStrat) return;
      const tid = targetId || selectedActorId || activeStrat.actors[0]?.id;
      if (!tid) return;
      const useAuto = useStudioStore.getState().autoNav;
      const useSmooth = useStudioStore.getState().smoothPaths;
      updateActiveStrat((prev) => {
        const actors = prev.actors.map((a) => {
          if (a.id !== tid) return a;
          const prevKf = a.keyframes[a.keyframes.length - 1];
          const lastT = prevKf?.t ?? 0;
          let dt = 2.5;
          if (prevKf) {
            const path = useAuto
              ? findCorridorPathWorld(mapMeta, [prevKf.x, prevKf.y, prevKf.z], [world.x, world.y, world.z], {
                  smoothCorners: useSmooth,
                })
              : ([[prevKf.x, prevKf.y, prevKf.z], [world.x, world.y, world.z]] as [number, number, number][]);
            const metrics = computePolylineMetrics(path);
            dt = estimateRealisticMoveSec(metrics.totalLen, 235);
          }
          const newT =
            stratTimeRef.current > lastT + 0.5
              ? Math.round(stratTimeRef.current * 10) / 10
              : Math.round((lastT + dt) * 10) / 10;
          const kfs = [...a.keyframes, { t: newT, x: world.x, y: world.y, z: world.z }].sort(
            (k1, k2) => k1.t - k2.t
          );
          return { ...a, keyframes: kfs };
        });
        const maxT = Math.max(
          prev.duration,
          ...actors.flatMap((a) => a.keyframes.map((k) => k.t))
        );
        return { ...prev, duration: maxT, actors };
      });
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (textPrompt) return;
      setContextMenu(null);
      lastPointerTypeRef.current = e.pointerType || 'mouse';
      activePointersRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });

      // Multi-touch Pinch-to-Zoom + Two-Finger Pan (immediately rollback any partial Finger-1 edit!)
      if (activePointersRef.current.size >= 2) {
        clearLongPress();
        if (dragStartDocRef.current) {
          const rollback = dragStartDocRef.current;
          updateActiveStrat(() => rollback, 'preview');
          dragStartDocRef.current = null;
        }
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.max(12, Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY));
        const rect = containerRef.current?.getBoundingClientRect();
        const cx = ((pts[0].clientX + pts[1].clientX) / 2) - (rect?.left ?? 0);
        const cy = ((pts[0].clientY + pts[1].clientY) / 2) - (rect?.top ?? 0);
        pinchPrevRef.current = { dist, cx, cy };
        marqueeRef.current = null;
        previewDrawRef.current = null;
        waypointPreviewRef.current = null;
        rulerSegmentRef.current = null;
        interactionRef.current = { mode: 'pinch', lastX: cx, lastY: cy, points: [] };
        setIsDraggingCanvas(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        return;
      }

      if (interactionRef.current.mode === 'pinch-cooldown') return;

      const touchBoost = e.pointerType === 'touch' ? 1.7 : 1;
      const { screenX, screenY, sx, sy, world } = eventToCoords(e.clientX, e.clientY);

      // Start touch long-press (420ms stationary) to open context menu without right-click
      if (e.pointerType === 'touch' && mode === 'strat' && stratViewMode === 'edit' && activeStrat) {
        clearLongPress();
        longPressOriginRef.current = { x: screenX, y: screenY };
        const lpScreenX = screenX;
        const lpScreenY = screenY;
        const lpWorld = world;
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          if (activePointersRef.current.size !== 1) return;
          if (dragStartDocRef.current) {
            const rollback = dragStartDocRef.current;
            updateActiveStrat(() => rollback, 'preview');
            dragStartDocRef.current = null;
          }
          interactionRef.current = { mode: 'touch-idle', lastX: lpScreenX, lastY: lpScreenY, points: [] };
          setIsDraggingCanvas(false);
          setContextMenu({
            x: Math.min(Math.max(12, lpScreenX), Math.max(12, sizeRef.current.w - 196)),
            y: Math.min(Math.max(12, lpScreenY), Math.max(12, sizeRef.current.h - 240)),
            world: lpWorld,
            hitActorId: selectedActorId || undefined,
            hitUtilityId: selectedUtilityId || undefined,
            hitWaypointIdx: selectedWaypointIdx ?? undefined,
            hitDrawingId: selectedDrawingId || undefined,
          });
        }, 420);
      }

      // Middle / right mouse, Alt+click, Space+drag, or Hand pan toggle -> pan
      if (e.button === 1 || e.button === 2 || e.altKey || spacePressedRef.current || (panMode && e.button === 0)) {
        let hitActorId: string | undefined;
        let hitUtilityId: string | undefined;
        let hitWaypointIdx: number | undefined;
        let hitDrawingId: string | undefined;
        if (e.button === 2 && mode === 'strat' && activeStrat) {
          const evalOpts = { map: mapMeta, autoNav, smoothPaths };
          if (selectedActorId) {
            const prim = activeStrat.actors.find((a) => a.id === selectedActorId);
            if (prim) {
              for (let k = 0; k < prim.keyframes.length; k++) {
                const kf = prim.keyframes[k];
                if (hitTestRadarStage(sx, sy, mapMeta, floorMode, kf.x, kf.y, kf.z, 12 * touchBoost)) {
                  hitActorId = prim.id;
                  hitWaypointIdx = k;
                  break;
                }
              }
            }
          }
          if (!hitUtilityId) {
            for (const u of activeStrat.utilities) {
              const fS = worldToStage(u.from[0], u.from[1], u.from[2], mapMeta, floorMode);
              const tS = worldToStage(u.to[0], u.to[1], u.to[2], mapMeta, floorMode);
              if (
                Math.hypot(tS.sx - sx, tS.sy - sy) <= 13 * touchBoost ||
                Math.hypot(fS.sx - sx, fS.sy - sy) <= 11 * touchBoost ||
                distToSegment(sx, sy, fS.sx, fS.sy, tS.sx, tS.sy) <= 8 * touchBoost
              ) {
                hitUtilityId = u.id;
                break;
              }
            }
          }
          if (!hitActorId) {
            for (const a of activeStrat.actors) {
              const ev = evaluateActorAtTime(a, stratTimeRef.current, evalOpts);
              if (ev && hitTestRadarStage(sx, sy, mapMeta, floorMode, ev.x, ev.y, ev.z, 16 * touchBoost)) {
                hitActorId = a.id;
                break;
              }
            }
          }
          if (!hitActorId && !hitUtilityId) {
            for (const d of activeStrat.drawings) {
              const zRef = d.floor === 'lower' && mapMeta.lowerMaxZ !== undefined ? mapMeta.lowerMaxZ - 140 : 0;
              if (d.kind === 'text' && hitTestRadarStage(sx, sy, mapMeta, floorMode, d.x, d.y, zRef, 22)) {
                hitDrawingId = d.id;
                break;
              }
              if (d.kind !== 'text' && d.points.length >= 2) {
                const stPts = d.points.map(([px, py]) => worldToStage(px, py, zRef, mapMeta, floorMode));
                const hitEdge = stPts.some((pt, i) => i > 0 && distToSegment(sx, sy, stPts[i - 1].sx, stPts[i - 1].sy, pt.sx, pt.sy) <= 10);
                if (hitEdge) {
                  hitDrawingId = d.id;
                  break;
                }
              }
            }
          }
        }
        interactionRef.current = {
          mode: 'pan',
          lastX: screenX,
          lastY: screenY,
          downX: screenX,
          downY: screenY,
          isRightClick: e.button === 2,
          rightWorld: world,
          actorId: hitActorId,
          utilId: hitUtilityId,
          waypointIdx: hitWaypointIdx,
          drawingId: hitDrawingId,
          points: [],
        };
        setIsDraggingCanvas(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // 2D Tactical Rotation Ruler measurement
      if (rulerActive && e.button === 0) {
        rulerSegmentRef.current = {
          from: { x: world.x, y: world.y, z: world.z },
          to: { x: world.x, y: world.y, z: world.z },
        };
        interactionRef.current = { mode: 'measure', lastX: screenX, lastY: screenY, points: [] };
        setIsDraggingCanvas(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      if (mode === 'replay') {
        if (activeDemo && activeRound) {
          const players = interpolateRoundPlayers(activeDemo, activeRound, replayTickRef.current);
          for (const p of players) {
            if (p.alive && hitTestRadarStage(sx, sy, mapMeta, floorMode, p.x, p.y, p.z, 15 * touchBoost)) {
              setFollowPlayerId(followPlayerId === p.id ? null : p.id);
              return;
            }
          }
        }
        interactionRef.current = { mode: 'pan', lastX: screenX, lastY: screenY, points: [] };
        setIsDraggingCanvas(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      if (!activeStrat) return;

      // Present mode: inspect lineup or utility aim-point pin popovers, or pan
      if (stratViewMode === 'present') {
        for (const l of activeStrat.lineups) {
          if (
            hitTestRadarStage(sx, sy, mapMeta, floorMode, l.to[0], l.to[1], l.to[2], 14 * touchBoost) ||
            hitTestRadarStage(sx, sy, mapMeta, floorMode, l.from[0], l.from[1], l.from[2], 12 * touchBoost)
          ) {
            setSelectedLineupId(selectedLineupId === l.id ? null : l.id);
            return;
          }
        }
        for (const u of activeStrat.utilities) {
          if (
            (u.note || u.imageUrl || u.throwType) &&
            hitTestRadarStage(sx, sy, mapMeta, floorMode, u.to[0], u.to[1], u.to[2], 13 * touchBoost)
          ) {
            setSelectedUtilityId(selectedUtilityId === u.id ? null : u.id);
            return;
          }
        }
        setSelectedLineupId(null);
        setSelectedUtilityId(null);
        interactionRef.current = { mode: 'pan', lastX: screenX, lastY: screenY, points: [] };
        setIsDraggingCanvas(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // Edit Mode Tools
      const evalOpts = { map: mapMeta, autoNav, smoothPaths };
      const isAdditive = e.shiftKey || multiSelectMode;
      if (stratTool === 'select') {
        // 1. Check primary actor aim rotation knob
        if (selectedActorId) {
          const primary = activeStrat.actors.find((a) => a.id === selectedActorId);
          const ev = primary ? evaluateActorAtTime(primary, stratTimeRef.current, evalOpts) : null;
          if (primary && ev) {
            const { hx, hy } = getActorAimHandleStagePos(ev, mapMeta, floorMode);
            if (Math.hypot(hx - sx, hy - sy) <= 12 * touchBoost) {
              dragStartDocRef.current = activeStrat;
              interactionRef.current = {
                mode: 'rotate-actor',
                lastX: screenX,
                lastY: screenY,
                actorId: primary.id,
                waypointIdx: selectedWaypointIdx ?? undefined,
                points: [],
              };
              setIsDraggingCanvas(true);
              e.currentTarget.setPointerCapture(e.pointerId);
              return;
            }
          }

          // 2. Check primary actor waypoint nodes (select individually + drag + seek on click)
          if (primary) {
            for (let kIdx = 0; kIdx < primary.keyframes.length; kIdx++) {
              const kf = primary.keyframes[kIdx];
              if (hitTestRadarStage(sx, sy, mapMeta, floorMode, kf.x, kf.y, kf.z, 12 * touchBoost)) {
                setSelectedActorId(primary.id, kIdx);
                dragStartDocRef.current = activeStrat;
                interactionRef.current = {
                  mode: 'drag-waypoint',
                  lastX: screenX,
                  lastY: screenY,
                  downX: screenX,
                  downY: screenY,
                  actorId: primary.id,
                  waypointIdx: kIdx,
                  points: [],
                };
                setIsDraggingCanvas(true);
                e.currentTarget.setPointerCapture(e.pointerId);
                return;
              }
            }

            // 2b. Check segment midpoint '+' handles to insert a new waypoint directly on route
            const mids = getActorSegmentMidpoints(primary, mapMeta, floorMode, evalOpts);
            for (const m of mids) {
              if (Math.hypot(m.sx - sx, m.sy - sy) <= 10 * touchBoost) {
                const aKf = primary.keyframes[m.segIdx];
                const bKf = primary.keyframes[m.segIdx + 1];
                const newT = Math.round(((aKf.t + bKf.t) / 2) * 10) / 10;
                const insertIdx = m.segIdx + 1;
                dragStartDocRef.current = activeStrat;
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    actors: prev.actors.map((a) => {
                      if (a.id !== primary.id) return a;
                      const nextKfs = [...a.keyframes];
                      nextKfs.splice(insertIdx, 0, { t: newT, x: world.x, y: world.y, z: world.z });
                      return { ...a, keyframes: nextKfs };
                    }),
                  }),
                  'preview'
                );
                setSelectedActorId(primary.id, insertIdx);
                interactionRef.current = {
                  mode: 'drag-waypoint',
                  lastX: screenX,
                  lastY: screenY,
                  downX: screenX,
                  downY: screenY,
                  actorId: primary.id,
                  waypointIdx: insertIdx,
                  points: [],
                };
                setIsDraggingCanvas(true);
                e.currentTarget.setPointerCapture(e.pointerId);
                return;
              }
            }
          }
        }

        // 3. Check ALL utilities (no longer gated by visibleAtT — always selectable & editable!)
        for (const u of activeStrat.utilities) {
          const fS = worldToStage(u.from[0], u.from[1], u.from[2], mapMeta, floorMode);
          const tS = worldToStage(u.to[0], u.to[1], u.to[2], mapMeta, floorMode);
          const hitTo = Math.hypot(tS.sx - sx, tS.sy - sy) <= 14 * touchBoost;
          const hitFrom = Math.hypot(fS.sx - sx, fS.sy - sy) <= 12 * touchBoost;
          const hitSeg = distToSegment(sx, sy, fS.sx, fS.sy, tS.sx, tS.sy) <= 8 * touchBoost;
          if (hitTo || hitFrom || hitSeg) {
            if (isAdditive) {
              toggleSelectId(u.id);
              return;
            }
            setSelectedUtilityId(u.id);
            dragStartDocRef.current = activeStrat;
            interactionRef.current = {
              mode: 'drag-util-handle',
              lastX: screenX,
              lastY: screenY,
              lastWorldX: world.x,
              lastWorldY: world.y,
              utilId: u.id,
              handleEnd: hitTo ? 'to' : hitFrom ? 'from' : 'both',
              points: [],
            };
            setIsDraggingCanvas(true);
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }

        // 4. Check lineup pins, handles & trajectory segment
        for (const l of activeStrat.lineups) {
          const fS = worldToStage(l.from[0], l.from[1], l.from[2], mapMeta, floorMode);
          const tS = worldToStage(l.to[0], l.to[1], l.to[2], mapMeta, floorMode);
          const hitTo = Math.hypot(tS.sx - sx, tS.sy - sy) <= 14 * touchBoost;
          const hitFrom = Math.hypot(fS.sx - sx, fS.sy - sy) <= 12 * touchBoost;
          const hitSeg = distToSegment(sx, sy, fS.sx, fS.sy, tS.sx, tS.sy) <= 8 * touchBoost;
          if (hitTo || hitFrom || hitSeg) {
            if (isAdditive) {
              toggleSelectId(l.id);
              return;
            }
            setSelectedLineupId(l.id);
            dragStartDocRef.current = activeStrat;
            interactionRef.current = {
              mode: 'drag-lineup-handle',
              lastX: screenX,
              lastY: screenY,
              lastWorldX: world.x,
              lastWorldY: world.y,
              lineupId: l.id,
              handleEnd: hitTo ? 'to' : hitFrom ? 'from' : 'both',
              points: [],
            };
            setIsDraggingCanvas(true);
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }

        // 5. Check actor hit (multi-select or drag)
        for (const actor of activeStrat.actors) {
          const ev = evaluateActorAtTime(actor, stratTimeRef.current, evalOpts);
          if (ev && hitTestRadarStage(sx, sy, mapMeta, floorMode, ev.x, ev.y, ev.z, 16 * touchBoost)) {
            if (isAdditive) {
              toggleSelectId(actor.id);
              return;
            }
            if (!selectedIds.includes(actor.id) || selectedWaypointIdx !== null) {
              setSelectedActorId(actor.id, null);
            }
            dragStartDocRef.current = activeStrat;
            interactionRef.current = {
              mode: 'drag-actor',
              lastX: screenX,
              lastY: screenY,
              lastWorldX: world.x,
              lastWorldY: world.y,
              actorId: actor.id,
              points: [],
            };
            setIsDraggingCanvas(true);
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }

        // 6. Check drawings hit (accurate segment/polygon/text hit-testing + drag move)
        for (const d of activeStrat.drawings) {
          const zRef = d.floor === 'lower' && mapMeta.lowerMaxZ !== undefined ? mapMeta.lowerMaxZ - 140 : 0;
          let hit = false;
          if (d.kind === 'text') {
            hit = hitTestRadarStage(sx, sy, mapMeta, floorMode, d.x, d.y, zRef, 24);
          } else if (d.points.length >= 2) {
            const stPts = d.points.map(([px, py]) => worldToStage(px, py, zRef, mapMeta, floorMode));
            for (let i = 1; i < stPts.length; i++) {
              if (distToSegment(sx, sy, stPts[i - 1].sx, stPts[i - 1].sy, stPts[i].sx, stPts[i].sy) <= 10 * touchBoost) {
                hit = true;
                break;
              }
            }
            if (!hit && d.kind === 'zone' && stPts.length >= 3) {
              const lastP = stPts[stPts.length - 1];
              if (
                distToSegment(sx, sy, lastP.sx, lastP.sy, stPts[0].sx, stPts[0].sy) <= 10 * touchBoost ||
                pointInPolygon(sx, sy, stPts.map((pt) => [pt.sx, pt.sy]))
              ) {
                hit = true;
              }
            }
          }
          if (hit) {
            if (isAdditive) {
              toggleSelectId(d.id);
              return;
            }
            setSelectedDrawingId(d.id);
            dragStartDocRef.current = activeStrat;
            interactionRef.current = {
              mode: 'drag-drawing',
              lastX: screenX,
              lastY: screenY,
              lastWorldX: world.x,
              lastWorldY: world.y,
              drawingId: d.id,
              points: [],
            };
            setIsDraggingCanvas(true);
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }

        // 7. Empty space: Mouse drags Marquee box; single-finger Touch reserves empty brush (2 fingers pan/zoom map!)
        setSelectedLineupId(null);
        if (e.pointerType === 'touch' && !multiSelectMode) {
          interactionRef.current = {
            mode: 'touch-idle',
            lastX: screenX,
            lastY: screenY,
            downX: screenX,
            downY: screenY,
            rightWorld: world,
            points: [],
          };
          return;
        }
        marqueeRef.current = { x1: sx, y1: sy, x2: sx, y2: sy };
        interactionRef.current = { mode: 'marquee', lastX: screenX, lastY: screenY, points: [] };
        setIsDraggingCanvas(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (stratTool === 'waypoint') {
        appendActorWaypoint(world);
      } else if (stratTool === 'pen') {
        interactionRef.current = {
          mode: 'draw-pen',
          lastX: screenX,
          lastY: screenY,
          points: [[world.x, world.y]],
          startWorld: world,
        };
        previewDrawRef.current = { kind: 'pen', points: [[world.x, world.y]], color: drawColor };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (stratTool === 'arrow' || stratTool === 'dashed') {
        interactionRef.current = {
          mode: 'draw-line',
          lastX: screenX,
          lastY: screenY,
          points: [
            [world.x, world.y],
            [world.x, world.y],
          ],
          startWorld: world,
        };
        previewDrawRef.current = {
          kind: stratTool,
          points: [
            [world.x, world.y],
            [world.x, world.y],
          ],
          color: drawColor,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (stratTool === 'utility' || stratTool === 'lineup') {
        const radiusStage =
          activeUtilityType === 'smoke' ? 29 : activeUtilityType === 'molotov' ? 23 : 16;
        interactionRef.current = {
          mode: 'draw-util',
          lastX: screenX,
          lastY: screenY,
          points: [
            [world.x, world.y],
            [world.x, world.y],
          ],
          startWorld: world,
          currentWorld: world,
        };
        previewDrawRef.current = {
          kind: 'dashed',
          points: [
            [world.x, world.y],
            [world.x, world.y],
          ],
          color: '#FACC15',
          utilRadiusStage: radiusStage,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (stratTool === 'zone') {
        const curPts = interactionRef.current.mode === 'zone-poly' ? interactionRef.current.points : [];
        if (curPts.length >= 3) {
          const p0 = worldToStage(curPts[0][0], curPts[0][1], world.z, mapMeta, floorMode);
          if (Math.hypot(p0.sx - sx, p0.sy - sy) < 16) {
            updateActiveStrat((prev) => ({
              ...prev,
              drawings: [
                ...prev.drawings,
                {
                  id: `zone-${Date.now()}`,
                  kind: 'zone',
                  color: drawColor,
                  points: curPts,
                  floor: world.floor,
                },
              ],
            }));
            interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
            previewDrawRef.current = null;
            setZoneDraftCount(0);
            return;
          }
        }
        const nextPts: [number, number][] = [...curPts, [world.x, world.y]];
        interactionRef.current = {
          mode: 'zone-poly',
          lastX: screenX,
          lastY: screenY,
          points: nextPts,
          startWorld: world,
        };
        previewDrawRef.current = { kind: 'zone', points: nextPts, color: drawColor };
        setZoneDraftCount(nextPts.length);
      } else if (stratTool === 'text') {
        setTextPrompt({ x: world.x, y: world.y, floor: world.floor, sx: screenX, sy: screenY });
        setTextInput('');
      } else if (stratTool === 'eraser') {
        updateActiveStrat((prev) => {
          const drawings = prev.drawings.filter((d) => {
            const zRef = d.floor === 'lower' && mapMeta.lowerMaxZ !== undefined ? mapMeta.lowerMaxZ - 140 : 0;
            if (d.kind === 'text') {
              return !hitTestRadarStage(sx, sy, mapMeta, floorMode, d.x, d.y, zRef, 24);
            }
            if (d.points.length < 2) return true;
            const stPts = d.points.map(([px, py]) => worldToStage(px, py, zRef, mapMeta, floorMode));
            return !stPts.some(
              (pt, i) => i > 0 && distToSegment(sx, sy, stPts[i - 1].sx, stPts[i - 1].sy, pt.sx, pt.sy) <= 12
            );
          });
          const lineups = prev.lineups.filter((l) => {
            const fS = worldToStage(l.from[0], l.from[1], l.from[2], mapMeta, floorMode);
            const tS = worldToStage(l.to[0], l.to[1], l.to[2], mapMeta, floorMode);
            return !(
              Math.hypot(tS.sx - sx, tS.sy - sy) <= 16 ||
              Math.hypot(fS.sx - sx, fS.sy - sy) <= 14 ||
              distToSegment(sx, sy, fS.sx, fS.sy, tS.sx, tS.sy) <= 10
            );
          });
          const utilities = prev.utilities.filter((u) => {
            const fS = worldToStage(u.from[0], u.from[1], u.from[2], mapMeta, floorMode);
            const tS = worldToStage(u.to[0], u.to[1], u.to[2], mapMeta, floorMode);
            return !(
              Math.hypot(tS.sx - sx, tS.sy - sy) <= 16 ||
              Math.hypot(fS.sx - sx, fS.sy - sy) <= 14 ||
              distToSegment(sx, sy, fS.sx, fS.sy, tS.sx, tS.sy) <= 10
            );
          });
          return { ...prev, drawings, lineups, utilities };
        });
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
      }
      const inter = interactionRef.current;
      if (inter.mode === 'pinch' && activePointersRef.current.size >= 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.max(12, Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY));
        const rect = containerRef.current?.getBoundingClientRect();
        const cx = ((pts[0].clientX + pts[1].clientX) / 2) - (rect?.left ?? 0);
        const cy = ((pts[0].clientY + pts[1].clientY) / 2) - (rect?.top ?? 0);
        const prev = pinchPrevRef.current;
        if (prev) {
          const layout = getStageLayout(mapMeta, floorMode);
          cameraRef.current.panByScreenDelta(
            cx - prev.cx,
            cy - prev.cy,
            sizeRef.current.w,
            sizeRef.current.h,
            layout.stageWidth,
            layout.stageHeight
          );
          const factor = Math.max(0.75, Math.min(1.35, dist / Math.max(12, prev.dist)));
          cameraRef.current.zoomAtScreenPoint(
            factor,
            cx,
            cy,
            sizeRef.current.w,
            sizeRef.current.h,
            layout.stageWidth,
            layout.stageHeight
          );
          invalidate();
          setCameraTick((v) => v + 1);
        }
        pinchPrevRef.current = { dist, cx, cy };
        return;
      }
      const { screenX, screenY, sx, sy, world } = eventToCoords(e.clientX, e.clientY);
      if (longPressOriginRef.current && Math.hypot(screenX - longPressOriginRef.current.x, screenY - longPressOriginRef.current.y) > 8) {
        clearLongPress();
      }
      if (inter.mode === 'pinch-cooldown' || inter.mode === 'touch-idle') return;
      lastHoverStageRef.current = [sx, sy];

      // Wake canvas only when hovered micro-callout changes (avoids constant idle redraws)
      if (useStudioStore.getState().calloutLang !== 'off') {
        const hoverLayout = getStageLayout(mapMeta, floorMode);
        let hitCalloutId: string | null = null;
        for (const panel of hoverLayout.panels) {
          const lx = sx - panel.offsetX;
          const ly = sy - panel.offsetY;
          if (lx < 0 || lx > panel.size || ly < 0 || ly > panel.size) continue;
          let bestDist = 38;
          for (const c of mapMeta.callouts) {
            if (c.kind !== 'minor') continue;
            if (mapMeta.hasLower && floorMode !== 'overlay' && c.floor && c.floor !== panel.floor) continue;
            if (mapMeta.hasLower && floorMode === 'overlay' && c.floor === 'lower') continue;
            const d = Math.hypot(c.rx - lx, c.ry - ly);
            if (d <= bestDist) {
              bestDist = d;
              hitCalloutId = `${panel.floor}:${c.id}`;
            }
          }
        }
        if (hitCalloutId !== lastHoveredCalloutRef.current) {
          lastHoveredCalloutRef.current = hitCalloutId;
          invalidate();
        }
      }

      if (inter.mode === 'none') {
        if (mode === 'strat' && activeStrat) {
          let hitLineup: string | null = null;
          for (const l of activeStrat.lineups) {
            if (hitTestRadarStage(sx, sy, mapMeta, floorMode, l.to[0], l.to[1], l.to[2], 14)) {
              hitLineup = l.id;
              break;
            }
          }
          if (hitLineup !== hoveredLineupRef.current) {
            hoveredLineupRef.current = hitLineup;
            setHoveredLineupId(hitLineup);
          }

          let hitUtil: string | null = null;
          for (const u of activeStrat.utilities) {
            if (stratViewMode === 'present' && !(u.note || u.imageUrl || u.throwType)) continue;
            const fS = worldToStage(u.from[0], u.from[1], u.from[2], mapMeta, floorMode);
            const tS = worldToStage(u.to[0], u.to[1], u.to[2], mapMeta, floorMode);
            if (
              Math.hypot(tS.sx - sx, tS.sy - sy) <= 14 ||
              (stratViewMode === 'edit' &&
                (Math.hypot(fS.sx - sx, fS.sy - sy) <= 11 || distToSegment(sx, sy, fS.sx, fS.sy, tS.sx, tS.sy) <= 8))
            ) {
              hitUtil = u.id;
              break;
            }
          }
          if (hitUtil !== hoveredUtilityRef.current) {
            hoveredUtilityRef.current = hitUtil;
            setHoveredUtilityId(hitUtil);
          }

          if (stratViewMode === 'edit' && stratTool === 'waypoint') {
            const targetId = selectedActorId || activeStrat.actors[0]?.id;
            const actor = activeStrat.actors.find((a) => a.id === targetId);
            const lastKf = actor?.keyframes[actor.keyframes.length - 1];
            if (actor && lastKf) {
              waypointPreviewRef.current = {
                from: [lastKf.x, lastKf.y, lastKf.z],
                to: [world.x, world.y, world.z],
                color: actor.side === 'CT' ? '#4DA6FF' : '#F0B232',
              };
            } else {
              waypointPreviewRef.current = null;
            }
          } else {
            waypointPreviewRef.current = null;
          }
        }
        return;
      }

      const layout = getStageLayout(mapMeta, floorMode);

      if (inter.mode === 'measure' && rulerSegmentRef.current) {
        rulerSegmentRef.current = {
          ...rulerSegmentRef.current,
          to: { x: world.x, y: world.y, z: world.z },
        };
        return;
      } else if (inter.mode === 'pan') {
        cameraRef.current.panByScreenDelta(
          screenX - inter.lastX,
          screenY - inter.lastY,
          sizeRef.current.w,
          sizeRef.current.h,
          layout.stageWidth,
          layout.stageHeight
        );
        inter.lastX = screenX;
        inter.lastY = screenY;
        invalidate();
        setCameraTick((v) => v + 1);
      } else if (inter.mode === 'marquee' && marqueeRef.current) {
        marqueeRef.current = { ...marqueeRef.current, x2: sx, y2: sy };
      } else if (inter.mode === 'rotate-actor' && inter.actorId) {
        const curT = Math.round(stratTimeRef.current * 10) / 10;
        const primary = activeStrat?.actors.find((a) => a.id === inter.actorId);
        const ev = primary ? evaluateActorAtTime(primary, stratTimeRef.current, { map: mapMeta, autoNav, smoothPaths }) : null;
        if (ev) {
          const ast = worldToStage(ev.x, ev.y, ev.z, mapMeta, floorMode);
          const rad = Math.atan2(sy - ast.sy, sx - ast.sx);
          const yaw = Math.round(((-rad * 180) / Math.PI) * 10) / 10;
          updateActiveStrat(
            (prev) => ({
              ...prev,
              actors: prev.actors.map((a) => {
                if (a.id !== inter.actorId) return a;
                if (inter.waypointIdx !== undefined && a.keyframes[inter.waypointIdx]) {
                  const kfs = [...a.keyframes];
                  kfs[inter.waypointIdx] = { ...kfs[inter.waypointIdx], yaw };
                  return { ...a, keyframes: kfs };
                }
                const nearIdx = a.keyframes.findIndex((k) => Math.abs(k.t - curT) < 0.35);
                if (nearIdx >= 0) {
                  const kfs = [...a.keyframes];
                  kfs[nearIdx] = { ...kfs[nearIdx], yaw };
                  return { ...a, keyframes: kfs };
                }
                const kfs = [...a.keyframes, { t: curT, x: ev.x, y: ev.y, z: ev.z, yaw }].sort(
                  (k1, k2) => k1.t - k2.t
                );
                return { ...a, keyframes: kfs };
              }),
            }),
            'preview'
          );
        }
      } else if (inter.mode === 'drag-waypoint' && inter.actorId && inter.waypointIdx !== undefined) {
        const wIdx = inter.waypointIdx;
        updateActiveStrat(
          (prev) => ({
            ...prev,
            actors: prev.actors.map((a) => {
              if (a.id !== inter.actorId) return a;
              const kfs = a.keyframes.map((k, idx) =>
                idx === wIdx ? { ...k, x: world.x, y: world.y, z: world.z } : k
              );
              return { ...a, keyframes: kfs };
            }),
          }),
          'preview'
        );
      } else if (inter.mode === 'drag-util-handle' && inter.utilId && inter.handleEnd) {
        const uId = inter.utilId;
        const endKey = inter.handleEnd;
        const dx = world.x - (inter.lastWorldX ?? world.x);
        const dy = world.y - (inter.lastWorldY ?? world.y);
        inter.lastWorldX = world.x;
        inter.lastWorldY = world.y;
        const pt: [number, number, number] = [world.x, world.y, world.z];
        updateActiveStrat((prev) => {
          const target = prev.utilities.find((u) => u.id === uId);
          if (!target) return prev;
          const nextFrom: [number, number, number] =
            endKey === 'both'
              ? [target.from[0] + dx, target.from[1] + dy, target.from[2]]
              : endKey === 'from'
                ? pt
                : target.from;
          const nextTo: [number, number, number] =
            endKey === 'both'
              ? [target.to[0] + dx, target.to[1] + dy, target.to[2]]
              : endKey === 'to'
                ? pt
                : target.to;
          const moved: StratDocument = {
            ...prev,
            utilities: prev.utilities.map((u) =>
              u.id === uId ? { ...u, from: nextFrom, to: nextTo } : u
            ),
          };
          return syncLinkedWaypointToUtilityHandle(moved, uId, nextFrom, nextTo);
        }, 'preview');
      } else if (inter.mode === 'drag-lineup-handle' && inter.lineupId && inter.handleEnd) {
        const lId = inter.lineupId;
        const endKey = inter.handleEnd;
        const dx = world.x - (inter.lastWorldX ?? world.x);
        const dy = world.y - (inter.lastWorldY ?? world.y);
        inter.lastWorldX = world.x;
        inter.lastWorldY = world.y;
        const pt: [number, number, number] = [world.x, world.y, world.z];
        updateActiveStrat(
          (prev) => ({
            ...prev,
            lineups: prev.lineups.map((l) => {
              if (l.id !== lId) return l;
              if (endKey === 'both') {
                return {
                  ...l,
                  from: [l.from[0] + dx, l.from[1] + dy, l.from[2]],
                  to: [l.to[0] + dx, l.to[1] + dy, l.to[2]],
                };
              }
              return { ...l, [endKey]: pt };
            }),
          }),
          'preview'
        );
      } else if (inter.mode === 'drag-drawing' && inter.drawingId) {
        const dx = world.x - (inter.lastWorldX ?? world.x);
        const dy = world.y - (inter.lastWorldY ?? world.y);
        inter.lastWorldX = world.x;
        inter.lastWorldY = world.y;
        const dId = inter.drawingId;
        updateActiveStrat(
          (prev) => ({
            ...prev,
            drawings: prev.drawings.map((d) => {
              if (d.id !== dId) return d;
              if (d.kind === 'text') return { ...d, x: d.x + dx, y: d.y + dy };
              return { ...d, points: d.points.map(([px, py]) => [px + dx, py + dy] as [number, number]) };
            }),
          }),
          'preview'
        );
      } else if (inter.mode === 'drag-actor' && inter.actorId) {
        const curT = Math.round(stratTimeRef.current * 10) / 10;
        const autoKeyActive = useStudioStore.getState().directorAutoKey || e.altKey;
        if (autoKeyActive) {
          const targetActor = activeStrat?.actors.find((a) => a.id === inter.actorId);
          const ev = targetActor
            ? evaluateActorAtTime(targetActor, curT, { map: mapMeta, autoNav, smoothPaths })
            : null;
          inter.currentWorld = world;
          if (targetActor && ev) {
            waypointPreviewRef.current = {
              from: [ev.x, ev.y, ev.z],
              to: [world.x, world.y, world.z],
              color: targetActor.side === 'CT' ? '#4DA6FF' : '#F0B232',
            };
          }
          return;
        }
        const dx = world.x - (inter.lastWorldX ?? world.x);
        const dy = world.y - (inter.lastWorldY ?? world.y);
        inter.lastWorldX = world.x;
        inter.lastWorldY = world.y;
        const moveGroup = selectedIds.length > 1 && selectedIds.includes(inter.actorId) ? new Set(selectedIds) : new Set([inter.actorId]);

        updateActiveStrat((prev) => ({
          ...prev,
          actors: prev.actors.map((a) => {
            if (!moveGroup.has(a.id)) return a;
            if (moveGroup.size === 1) {
              const nearIdx = a.keyframes.findIndex((k) => Math.abs(k.t - curT) < 0.35);
              if (nearIdx >= 0) {
                const kfs = [...a.keyframes];
                kfs[nearIdx] = { ...kfs[nearIdx], x: world.x, y: world.y, z: world.z };
                return { ...a, keyframes: kfs };
              }
              const kfs = [...a.keyframes, { t: curT, x: world.x, y: world.y, z: world.z }].sort(
                (k1, k2) => k1.t - k2.t
              );
              return { ...a, keyframes: kfs };
            }
            const ev = evaluateActorAtTime(a, curT, { map: mapMeta, autoNav, smoothPaths });
            const nearIdx = a.keyframes.findIndex((k) => Math.abs(k.t - curT) < 0.35);
            if (nearIdx >= 0) {
              const kfs = [...a.keyframes];
              kfs[nearIdx] = { ...kfs[nearIdx], x: kfs[nearIdx].x + dx, y: kfs[nearIdx].y + dy };
              return { ...a, keyframes: kfs };
            }
            const kfs = [
              ...a.keyframes,
              { t: curT, x: (ev?.x ?? world.x) + dx, y: (ev?.y ?? world.y) + dy, z: world.z },
            ].sort((k1, k2) => k1.t - k2.t);
            return { ...a, keyframes: kfs };
          }),
        }), 'preview');
      } else if (inter.mode === 'draw-pen') {
        inter.points.push([world.x, world.y]);
        previewDrawRef.current = { kind: 'pen', points: [...inter.points], color: drawColor };
      } else if (inter.mode === 'draw-line') {
        inter.points[1] = [world.x, world.y];
        previewDrawRef.current = { kind: stratTool, points: [...inter.points], color: drawColor };
      } else if (inter.mode === 'draw-util') {
        inter.points[1] = [world.x, world.y];
        inter.currentWorld = world;
        previewDrawRef.current = {
          kind: 'dashed',
          points: [...inter.points],
          color: '#FACC15',
          utilRadiusStage: previewDrawRef.current?.utilRadiusStage,
        };
      }
    };

    const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
      clearLongPress();
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) {
        pinchPrevRef.current = null;
      }
      if (activePointersRef.current.size === 0) {
        marqueeRef.current = null;
        previewDrawRef.current = null;
        dragStartDocRef.current = null;
        interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
        setIsDraggingCanvas(false);
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      clearLongPress();
      activePointersRef.current.delete(e.pointerId);
      const inter = interactionRef.current;
      if (inter.mode === 'pinch') {
        if (activePointersRef.current.size < 2) {
          pinchPrevRef.current = null;
          interactionRef.current = {
            mode: activePointersRef.current.size > 0 ? 'pinch-cooldown' : 'none',
            lastX: 0,
            lastY: 0,
            points: [],
          };
          setIsDraggingCanvas(false);
        }
        return;
      }
      if (inter.mode === 'pinch-cooldown') {
        if (activePointersRef.current.size === 0) {
          interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
        }
        return;
      }
      const { screenX, screenY } = eventToCoords(e.clientX, e.clientY);
      if (inter.mode === 'touch-idle') {
        const moved = Math.hypot(screenX - (inter.downX ?? screenX), screenY - (inter.downY ?? screenY));
        if (moved < 9) {
          const now = Date.now();
          const prevTap = lastTapRef.current;
          if (
            prevTap &&
            now - prevTap.ts < 320 &&
            Math.hypot(screenX - prevTap.x, screenY - prevTap.y) < 26 &&
            mode === 'strat' &&
            stratViewMode === 'edit' &&
            selectedActorId &&
            inter.rightWorld
          ) {
            appendActorWaypoint(inter.rightWorld, selectedActorId);
            lastTapRef.current = null;
          } else {
            lastTapRef.current = { ts: now, x: screenX, y: screenY };
            setSelectedActorId(null);
          }
        }
        interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
        return;
      }
      setIsDraggingCanvas(false);
      if (inter.mode === 'zone-poly') return;

      if (inter.mode === 'pan' && inter.isRightClick && inter.rightWorld) {
        const moveDist = Math.hypot(screenX - (inter.downX ?? screenX), screenY - (inter.downY ?? screenY));
        if (moveDist < 5 && mode === 'strat' && stratViewMode === 'edit' && activeStrat) {
          if (inter.utilId) {
            setSelectedUtilityId(inter.utilId);
          } else if (inter.actorId) {
            setSelectedActorId(inter.actorId, inter.waypointIdx ?? null);
          } else if (inter.drawingId) {
            setSelectedDrawingId(inter.drawingId);
          }
          setContextMenu({
            x: Math.min(Math.max(12, screenX), Math.max(12, sizeRef.current.w - 190)),
            y: Math.min(Math.max(12, screenY), Math.max(12, sizeRef.current.h - 240)),
            world: inter.rightWorld,
            hitActorId: inter.actorId,
            hitUtilityId: inter.utilId,
            hitWaypointIdx: inter.waypointIdx,
            hitDrawingId: inter.drawingId,
          });
        }
      } else if (inter.mode === 'measure') {
        interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
        invalidate();
        setCameraTick((v) => v + 1);
        return;
      } else if (inter.mode === 'marquee' && marqueeRef.current && activeStrat) {
        const { x1, y1, x2, y2 } = marqueeRef.current;
        marqueeRef.current = null;
        if (Math.hypot(x2 - x1, y2 - y1) > 8) {
          const minX = Math.min(x1, x2);
          const maxX = Math.max(x1, x2);
          const minY = Math.min(y1, y2);
          const maxY = Math.max(y1, y2);
          const inBox = (px: number, py: number, pz = 0) => {
            const st = worldToStage(px, py, pz, mapMeta, floorMode);
            return st.sx >= minX && st.sx <= maxX && st.sy >= minY && st.sy <= maxY;
          };
          const hits: string[] = [];
          for (const a of activeStrat.actors) {
            const ev = evaluateActorAtTime(a, stratTimeRef.current, { map: mapMeta, autoNav, smoothPaths });
            if (ev && inBox(ev.x, ev.y, ev.z)) hits.push(a.id);
          }
          for (const u of activeStrat.utilities) {
            if (inBox(u.to[0], u.to[1], u.to[2])) hits.push(u.id);
          }
          for (const l of activeStrat.lineups) {
            if (inBox(l.to[0], l.to[1], l.to[2])) hits.push(l.id);
          }
          for (const d of activeStrat.drawings) {
            if (d.kind === 'text' ? inBox(d.x, d.y) : d.points.some((p) => inBox(p[0], p[1]))) {
              hits.push(d.id);
            }
          }
          setSelectedIds(hits);
        } else {
          setSelectedActorId(null);
        }
      } else if (
        (inter.mode === 'drag-actor' ||
          inter.mode === 'rotate-actor' ||
          inter.mode === 'drag-waypoint' ||
          inter.mode === 'drag-util-handle' ||
          inter.mode === 'drag-lineup-handle' ||
          inter.mode === 'drag-drawing') &&
        dragStartDocRef.current
      ) {
        if (inter.mode === 'drag-actor' && inter.actorId && inter.currentWorld && (useStudioStore.getState().directorAutoKey || e.altKey)) {
          waypointPreviewRef.current = null;
          const res = recordDirectorActorMove(
            dragStartDocRef.current,
            inter.actorId,
            stratTimeRef.current,
            [inter.currentWorld.x, inter.currentWorld.y, inter.currentWorld.z],
            { map: mapMeta, autoNav, smoothPaths }
          );
          if (res.strat !== dragStartDocRef.current) {
            updateActiveStrat(() => res.strat);
            setSelectedActorId(inter.actorId, res.kIdx);
          }
          dragStartDocRef.current = null;
          marqueeRef.current = null;
          previewDrawRef.current = null;
          interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
          invalidate();
          setCameraTick((v) => v + 1);
          return;
        }
        if (inter.mode === 'drag-waypoint' && inter.actorId && inter.waypointIdx !== undefined) {
          const moveDist = Math.hypot(screenX - (inter.downX ?? screenX), screenY - (inter.downY ?? screenY));
          if (moveDist < 4) {
            const actor = useStudioStore.getState().strats.find((st) => st.id === activeStrat?.id)?.actors.find((a) => a.id === inter.actorId);
            const kf = actor?.keyframes[inter.waypointIdx];
            if (kf) {
              stratTimeRef.current = kf.t;
              onStratTimeUi(kf.t);
            }
          }
        }
        commitStratSnapshot(dragStartDocRef.current);
        dragStartDocRef.current = null;
      } else if (inter.mode === 'draw-pen' || inter.mode === 'draw-line') {
        if (inter.points.length >= 2) {
          const kind = inter.mode === 'draw-pen' ? 'pen' : stratTool === 'dashed' ? 'dashed' : 'arrow';
          const pts = [...inter.points];
          const floor = inter.startWorld?.floor;
          updateActiveStrat((prev) => ({
            ...prev,
            drawings: [
              ...prev.drawings,
              {
                id: `dr-${Date.now()}`,
                kind,
                color: drawColor,
                width: 2.5,
                points: pts,
                floor,
              },
            ],
          }));
        }
      } else if (inter.mode === 'draw-util' && inter.startWorld && inter.currentWorld) {
        const from: [number, number, number] = [inter.startWorld.x, inter.startWorld.y, inter.startWorld.z];
        const to: [number, number, number] = [inter.currentWorld.x, inter.currentWorld.y, inter.currentWorld.z];
        if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 15) {
          if (stratTool === 'utility') {
            const newUtilId = `u-${Date.now()}`;
            const dur =
              activeUtilityType === 'smoke'
                ? 18
                : activeUtilityType === 'molotov' || activeUtilityType === 'incendiary'
                  ? 7
                  : 0.65;
            updateActiveStrat((prev) => {
              const throwerId =
                utilityThrowerId === ''
                  ? ''
                  : utilityThrowerId && prev.actors.some((a) => a.id === utilityThrowerId)
                    ? utilityThrowerId
                    : selectedActorId && prev.actors.some((a) => a.id === selectedActorId)
                      ? selectedActorId
                      : prev.actors[0]?.id || '';
              const baseDoc: StratDocument = {
                ...prev,
                utilities: [
                  ...prev.utilities,
                  {
                    id: newUtilId,
                    type: activeUtilityType,
                    actorId: throwerId,
                    tThrow: Math.round(stratTimeRef.current * 10) / 10,
                    flightSec: 1.8,
                    durationSec: dur,
                    from,
                    to,
                    label: `${activeUtilityType.toUpperCase()} @ ${stratTimeRef.current.toFixed(1)}s`,
                    throwType: 'jumpthrow',
                  },
                ],
              };
              if (throwerId && autoRouteThrower) {
                const routed = assignAndRouteThrower(baseDoc, newUtilId, throwerId, {
                  map: mapMeta,
                  autoNav,
                  smoothPaths,
                  autoRoute: true,
                });
                const addedUtil = routed.utilities.find((u) => u.id === newUtilId);
                if (addedUtil) {
                  stratTimeRef.current = addedUtil.tThrow;
                  onStratTimeUi(addedUtil.tThrow);
                }
                return routed;
              }
              return baseDoc;
            });
            setSelectedUtilityId(newUtilId);
          } else if (stratTool === 'lineup') {
            const newId = `l-${Date.now()}`;
            updateActiveStrat((prev) => ({
              ...prev,
              lineups: [
                ...prev.lineups,
                {
                  id: newId,
                  type: activeUtilityType,
                  title: `新${activeUtilityType === 'smoke' ? '烟雾' : activeUtilityType === 'flash' ? '闪光' : activeUtilityType === 'he' ? '手雷' : '燃烧瓶'}点位`,
                  throwType: 'jumpthrow',
                  from,
                  to,
                  note: '点击右侧面板编辑站位与瞄点描述，可上传参考截图。',
                },
              ],
            }));
            setSelectedLineupId(newId);
          }
        }
      }

      marqueeRef.current = null;
      previewDrawRef.current = null;
      dragStartDocRef.current = null;
      interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
      invalidate();
      setCameraTick((v) => v + 1);
    };

    // Native non-passive wheel listener isolates map zoom from scrolling outer MkDocs articles
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const rect = container.getBoundingClientRect();
        const st = useStudioStore.getState();
        const layout = getStageLayout(CS_MAPS[st.mapId], st.floorMode);
        const rawDy =
          e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 120 : e.deltaY;
        const factor = Math.max(0.76, Math.min(1.3, Math.exp(-rawDy * 0.0018)));
        cameraRef.current.zoomAtScreenPoint(
          factor,
          e.clientX - rect.left,
          e.clientY - rect.top,
          rect.width,
          rect.height,
          layout.stageWidth,
          layout.stageHeight
        );
        invalidate();
        setCameraTick((v) => v + 1);
      };

      container.addEventListener('wheel', onWheel, { passive: false });
      return () => container.removeEventListener('wheel', onWheel);
    }, []);

    const activePhase =
      mode === 'strat' && activeStrat
        ? activeStrat.phases.find(
            (p) => stratCurrentTime >= p.start && stratCurrentTime <= p.end
          )
        : null;

    // Floating Context Micro-Toolbar positioning for selected actor (Edit mode)
    const selectedActor =
      mode === 'strat' && stratViewMode === 'edit' && activeStrat && selectedActorId && !isDraggingCanvas
        ? activeStrat.actors.find((a) => a.id === selectedActorId)
        : null;
    const selectedWaypoint =
      selectedActor &&
      selectedWaypointIdx !== null &&
      selectedWaypointIdx >= 0 &&
      selectedWaypointIdx < selectedActor.keyframes.length
        ? selectedActor.keyframes[selectedWaypointIdx]
        : null;
    const selectedActorEval = selectedActor
      ? evaluateActorAtTime(selectedActor, stratCurrentTime, { map: mapMeta, autoNav, smoothPaths })
      : null;
    const isCompactViewport = sizeRef.current.w < 500;
    let floatingToolbarPos: { x: number; y: number } | null = null;
    const tbYOffset = lastPointerTypeRef.current === 'touch' ? 16 : 0;
    if (selectedActorEval && !selectedWaypoint) {
      const st = worldToStage(selectedActorEval.x, selectedActorEval.y, selectedActorEval.z, mapMeta, floorMode);
      const [sx, sy] = stageToScreenPos(st.sx, st.sy);
      const clearBottom = sx < 410 ? 112 : 48;
      const maxY = Math.max(48, sizeRef.current.h - clearBottom);
      floatingToolbarPos = {
        x: Math.min(Math.max(135, sx), Math.max(135, sizeRef.current.w - 135)),
        y: Math.min(Math.max(48, sy - 30 - tbYOffset), maxY),
      };
    }

    let wpToolbarPos: { x: number; y: number } | null = null;
    if (selectedWaypoint) {
      const st = worldToStage(selectedWaypoint.x, selectedWaypoint.y, selectedWaypoint.z, mapMeta, floorMode);
      const [sx, sy] = stageToScreenPos(st.sx, st.sy);
      const clearBottom = sx < 410 ? 112 : 48;
      const maxY = Math.max(50, sizeRef.current.h - clearBottom);
      wpToolbarPos = {
        x: Math.min(Math.max(150, sx), Math.max(150, sizeRef.current.w - 150)),
        y: Math.min(Math.max(50, sy - 34 - tbYOffset), maxY),
      };
    }

    const selectedUtility =
      mode === 'strat' && stratViewMode === 'edit' && activeStrat && selectedUtilityId && !isDraggingCanvas
        ? activeStrat.utilities.find((u) => u.id === selectedUtilityId)
        : null;
    let utilToolbarPos: { x: number; y: number } | null = null;
    if (selectedUtility) {
      const st = worldToStage(selectedUtility.to[0], selectedUtility.to[1], selectedUtility.to[2], mapMeta, floorMode);
      const [sx, sy] = stageToScreenPos(st.sx, st.sy);
      const clearBottom = sx < 410 ? 112 : 48;
      const maxY = Math.max(50, sizeRef.current.h - clearBottom);
      utilToolbarPos = {
        x: Math.min(Math.max(155, sx), Math.max(155, sizeRef.current.w - 155)),
        y: Math.min(Math.max(50, sy - 26), maxY),
      };
    }

    const selectedDrawing =
      mode === 'strat' && stratViewMode === 'edit' && activeStrat && selectedDrawingId && !isDraggingCanvas
        ? activeStrat.drawings.find((d) => d.id === selectedDrawingId)
        : null;
    let drawingToolbarPos: { x: number; y: number } | null = null;
    if (selectedDrawing) {
      const zRef = selectedDrawing.floor === 'lower' && mapMeta.lowerMaxZ !== undefined ? mapMeta.lowerMaxZ - 140 : 0;
      const anchor =
        selectedDrawing.kind === 'text'
          ? [selectedDrawing.x, selectedDrawing.y]
          : selectedDrawing.points[0] || [0, 0];
      const st = worldToStage(anchor[0], anchor[1], zRef, mapMeta, floorMode);
      const [sx, sy] = stageToScreenPos(st.sx, st.sy);
      const clearBottom = sx < 410 ? 112 : 48;
      const maxY = Math.max(46, sizeRef.current.h - clearBottom);
      drawingToolbarPos = {
        x: Math.min(Math.max(125, sx), Math.max(125, sizeRef.current.w - 125)),
        y: Math.min(Math.max(46, sy - 24), maxY),
      };
    }

    // Hover/Click Lineup or Utility Aim-Point Detail Popover Card positioning
    const activeLineup =
      mode === 'strat' && activeStrat && !isDraggingCanvas
        ? activeStrat.lineups.find((l) => l.id === (selectedLineupId || hoveredLineupId))
        : null;
    const popoverUtility =
      !activeLineup && mode === 'strat' && activeStrat && !isDraggingCanvas
        ? activeStrat.utilities.find(
            (u) =>
              (u.note || u.imageUrl || (stratViewMode === 'present' && u.throwType)) &&
              u.id === (stratViewMode === 'present' ? selectedUtilityId || hoveredUtilityId : hoveredUtilityId)
          )
        : null;
    let lineupPopoverPos: { x: number; y: number } | null = null;
    const popTarget = activeLineup ? activeLineup.to : popoverUtility ? popoverUtility.to : null;
    if (popTarget) {
      const st = worldToStage(popTarget[0], popTarget[1], popTarget[2], mapMeta, floorMode);
      const [sx, sy] = stageToScreenPos(st.sx, st.sy);
      lineupPopoverPos = {
        x: Math.min(Math.max(135, sx), Math.max(135, sizeRef.current.w - 135)),
        y: Math.min(Math.max(88, sy + 20), Math.max(88, sizeRef.current.h - 150)),
      };
    }

    const focusUtilityAimEditor = () => {
      setRightPanelOpen(true);
      window.setTimeout(() => {
        const el = document.querySelector<HTMLTextAreaElement>('[data-testid="utility-note-input"]');
        if (el) {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' });
          el.focus();
        }
      }, 90);
    };

    const finishZonePolygon = () => {
      const pts = interactionRef.current.points;
      if (pts.length >= 3) {
        updateActiveStrat((prev) => ({
          ...prev,
          drawings: [
            ...prev.drawings,
            {
              id: `zone-${Date.now()}`,
              kind: 'zone',
              color: drawColor,
              points: pts,
              floor: interactionRef.current.startWorld?.floor,
            },
          ],
        }));
      }
      interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
      previewDrawRef.current = null;
      setZoneDraftCount(0);
    };

    // Read cameraTick cleanly so overlays reposition smoothly after pan/zoom
    void cameraTick;

    return (
      <div
        ref={containerRef}
        className="relative flex-1 overflow-hidden overscroll-contain touch-none"
        style={{ backgroundColor: 'var(--bg-stage)', overscrollBehavior: 'contain' }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const rawBin = e.dataTransfer.getData(BIN_DRAG_MIME);
          if (rawBin && mode === 'strat' && stratViewMode === 'edit' && activeStrat) {
            try {
              const payload = JSON.parse(rawBin) as BinDragPayload;
              if (payload.kind === 'lineup') {
                const { world } = eventToCoords(e.clientX, e.clientY);
                const l = payload.lineup;
                const actorId = selectedActorId || activeStrat.actors[0]?.id || '';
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
                        tThrow: Math.round(stratTimeRef.current * 10) / 10,
                        flightSec: 1.8,
                        durationSec: dur,
                        from: [...l.from] as [number, number, number],
                        to: [world.x, world.y, world.z],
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
                return;
              }
            } catch {
              // fall through
            }
          }
          if (e.dataTransfer.files?.length) onDropFiles(e.dataTransfer.files);
        }}
      >
        <canvas
          ref={canvasRef}
          className={`w-full h-full block touch-none overscroll-contain ${
            spacePressed || panMode
              ? isDraggingCanvas ? 'cursor-grabbing' : 'cursor-grab'
              : mode === 'strat' && stratViewMode === 'edit' && stratTool === 'select'
                ? 'cursor-default'
                : 'cursor-crosshair'
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => {
            lastHoverStageRef.current = null;
            if (lastHoveredCalloutRef.current !== null) {
              lastHoveredCalloutRef.current = null;
              invalidate();
            }
          }}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onDoubleClick={(e) => {
            if (interactionRef.current.mode === 'zone-poly') {
              finishZonePolygon();
              return;
            }
            // In Strat Edit mode, double-clicking empty map lays a new waypoint cleanly
            if (
              mode === 'strat' &&
              stratViewMode === 'edit' &&
              (stratTool === 'select' || stratTool === 'waypoint') &&
              selectedActorId
            ) {
              const { world } = eventToCoords(e.clientX, e.clientY);
              appendActorWaypoint(world, selectedActorId);
              return;
            }
            const layout = getStageLayout(mapMeta, floorMode);
            cameraRef.current.reset(layout.stageWidth, layout.stageHeight, false);
            invalidate();
            setCameraTick((v) => v + 1);
          }}
          onContextMenu={(e) => e.preventDefault()}
        />

        {/* Round Auto-Advance Broadcast Banner */}
        {roundTransition && (
          <div
            className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded border shadow-xl font-mono-num text-xs flex items-center gap-3 pointer-events-none"
            style={{
              backgroundColor: 'rgba(11, 14, 19, 0.92)',
              borderColor:
                roundTransition.winner === 'CT'
                  ? 'rgba(77, 166, 255, 0.65)'
                  : 'rgba(240, 178, 50, 0.65)',
            }}
          >
            <span
              className="font-bold"
              style={{ color: roundTransition.winner === 'CT' ? '#4DA6FF' : '#F0B232' }}
            >
              ROUND {roundTransition.curNum} · {roundTransition.winner} WIN
            </span>
            <span className="text-slate-400">→</span>
            <span className="text-slate-100 font-semibold">
              即将连播 R{roundTransition.nextNum}
            </span>
          </div>
        )}

        {/* Active 2D Ruler Exit Banner (Mouse-only) */}
        {rulerActive && (
          <div
            data-testid="ruler-exit-bar"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded border shadow-xl flex items-center gap-2 text-xs"
            style={{ backgroundColor: 'rgba(11, 14, 19, 0.94)', borderColor: '#38BDF8' }}
          >
            <span className="text-[#7DD3FC] font-semibold">测距模式 · 拖拽测量距离与跑动耗时</span>
            <button
              type="button"
              onClick={() => setRulerActive(false)}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white text-[11px]"
            >
              × 退出测距
            </button>
          </div>
        )}

        {/* Director Stage Bar (Auto-Key Blocking + Quick #1-#5 Actor Pills + Scene Beats — Draggable & Mobile Ready!) */}
        {mode === 'strat' && stratViewMode === 'edit' && stratTool !== 'utility' && activeStrat && !activeStrat.review && (
          <DraggableHudWidget
            id="directorBar"
            gripPosition="left"
            className="block absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-15 max-w-[calc(100%-16px)] pointer-events-none"
          >
            <div
              data-testid="director-stage-bar"
              className="px-2 py-1 rounded-md border shadow-xl flex items-center gap-1.5 text-[11px] whitespace-nowrap overflow-x-auto tactical-scroll"
              style={{
                backgroundColor: 'rgba(11, 14, 19, 0.90)',
                borderColor: directorAutoKey ? 'var(--accent)' : 'var(--border-default)',
              }}
            >
              <button
                type="button"
                data-testid="director-autokey-toggle"
                aria-pressed={directorAutoKey}
                onClick={() => setDirectorAutoKey(!directorAutoKey)}
                className={`px-1.5 sm:px-2 py-0.5 rounded-xs font-semibold flex items-center gap-1 transition-colors border shrink-0 ${
                  directorAutoKey
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                }`}
                title="开启后直接拖队员即自动从当前时刻生成走廊跑位路线（不覆盖 0.0s 出生点）；也可按住 Alt 临时触发"
              >
                <span className="sm:hidden">{directorAutoKey ? '●' : '🎬'}</span>
                <span className="hidden sm:inline">{directorAutoKey ? '● 录走位中' : '🎬 拖人即走位'}</span>
              </button>
              <div className="flex sm:hidden items-center gap-0.5 pl-1 border-l border-white/15 shrink-0">
                {activeStrat.actors.slice(0, 5).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedActorId(a.id)}
                    className={`w-6 h-5 rounded-xs font-mono-num text-[10px] font-bold ${
                      selectedActorId === a.id
                        ? a.side === 'CT'
                          ? 'bg-[#4DA6FF] text-[#0B0E13]'
                          : 'bg-[#F0B232] text-[#0B0E13]'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {a.slot}
                  </button>
                ))}
              </div>
              <span className="w-px h-3.5 bg-white/15 shrink-0" />
              <div className="flex items-center gap-0.5 max-w-[300px] overflow-x-auto tactical-scroll shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    stratTimeRef.current = 0;
                    onStratTimeUi(0);
                  }}
                  className={`px-1.5 py-0.5 rounded-xs font-mono-num text-[10px] ${
                    stratCurrentTime < 0.2
                      ? 'bg-[#F0B232] text-[#0B0E13] font-bold'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  0s
                </button>
                {activeStrat.phases.map((ph, idx) => {
                  const active = stratCurrentTime >= ph.start - 0.05 && stratCurrentTime <= ph.end + 0.05;
                  return (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => {
                        stratTimeRef.current = ph.start;
                        onStratTimeUi(ph.start);
                      }}
                      className={`px-1.5 py-0.5 rounded-xs text-[10px] max-w-[78px] truncate ${
                        active
                          ? 'bg-[#F0B232]/25 text-[#FCD34D] border border-[#F0B232]/50 font-semibold'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                      title={`${ph.title} (${ph.start}s–${ph.end}s)`}
                    >
                      幕{idx + 1}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                data-testid="director-next-beat-btn"
                onClick={() => {
                  const lastEnd = activeStrat.phases.length
                    ? Math.max(...activeStrat.phases.map((p) => p.end))
                    : Math.round(stratCurrentTime);
                  const start = lastEnd;
                  const end = start + 6;
                  updateActiveStrat((prev) => ({
                    ...prev,
                    duration: Math.max(prev.duration, end),
                    phases: [
                      ...prev.phases,
                      {
                        id: `ph-${Date.now()}`,
                        title: `幕 ${prev.phases.length + 1}`,
                        start,
                        end,
                        note: '在这一幕拖动队员或拖入道具安排配合。',
                      },
                    ],
                  }));
                  stratTimeRef.current = start;
                  onStratTimeUi(start);
                }}
                className="px-1.5 py-0.5 rounded-xs bg-white/10 hover:bg-white/20 text-[#FCD34D] text-[10px] font-semibold shrink-0"
                title="追加下一幕并跳转播放头"
              >
                +下一幕
              </button>
            </div>
          </DraggableHudWidget>
        )}

        {/* Top-Center Utility Thrower Authoring Bar */}
        {mode === 'strat' && stratViewMode === 'edit' && stratTool === 'utility' && activeStrat && (
          <DraggableHudWidget
            id="throwerBar"
            gripPosition="left"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[94%] pointer-events-none"
          >
          <div
            data-testid="utility-thrower-bar"
            className="px-2.5 py-1.5 rounded border shadow-xl flex flex-wrap items-center justify-center gap-1.5 text-[11px]"
            style={{ backgroundColor: 'rgba(11, 14, 19, 0.94)', borderColor: '#F0B232' }}
          >
            <span className="text-[#FCD34D] font-bold shrink-0">投掷人:</span>
            <button
              type="button"
              onClick={() => setUtilityThrowerId('')}
              className={`px-1.5 py-0.5 rounded-xs border font-medium ${
                utilityThrowerId === ''
                  ? 'bg-white/20 border-white text-white'
                  : 'border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              独立
            </button>
            {activeStrat.actors.map((a) => {
              const effectiveId =
                utilityThrowerId === ''
                  ? ''
                  : utilityThrowerId || selectedActorId || activeStrat.actors[0]?.id || '';
              const active = effectiveId === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  data-testid={`thrower-pill-${a.slot}`}
                  onClick={() => setUtilityThrowerId(a.id)}
                  className={`px-1.5 py-0.5 rounded-xs border font-mono-num font-bold ${
                    active
                      ? a.side === 'CT'
                        ? 'bg-[#4DA6FF] border-[#93C5FD] text-[#0B0E13]'
                        : 'bg-[#F0B232] border-[#FDE047] text-[#0B0E13]'
                      : 'border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                  title={a.label}
                >
                  #{a.slot}
                </button>
              );
            })}
            <label className="ml-1 pl-2 border-l border-white/15 flex items-center gap-1 text-slate-200 cursor-pointer select-none whitespace-nowrap">
              <input
                data-testid="toggle-autoroute-thrower"
                type="checkbox"
                checked={autoRouteThrower}
                onChange={(e) => setAutoRouteThrower(e.target.checked)}
                className="accent-[#F0B232]"
              />
              <span>自动跑位+驻留投掷</span>
            </label>
          </div>
          </DraggableHudWidget>
        )}

        {/* Active Polygon Zone Finish Bar (Mouse-only) */}
        {mode === 'strat' && stratViewMode === 'edit' && stratTool === 'zone' && zoneDraftCount > 0 && (
          <div
            data-testid="zone-finish-bar"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1.5 rounded border shadow-xl flex items-center gap-1.5 text-xs"
            style={{ backgroundColor: 'rgba(11, 14, 19, 0.94)', borderColor: '#F0B232' }}
          >
            <span className="text-[#FCD34D] font-semibold">区域描点 ({zoneDraftCount})</span>
            <button
              type="button"
              disabled={zoneDraftCount < 3}
              onClick={finishZonePolygon}
              className="px-2 py-0.5 rounded bg-[#F0B232] text-[#0B0E13] font-bold disabled:opacity-40 flex items-center gap-1"
            >
              <Check className="w-3 h-3" /> 完成区域
            </button>
            <button
              type="button"
              onClick={() => {
                const pts = interactionRef.current.points.slice(0, -1);
                interactionRef.current.points = pts;
                if (pts.length) {
                  previewDrawRef.current = { kind: 'zone', points: pts, color: drawColor };
                } else {
                  interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
                  previewDrawRef.current = null;
                }
                setZoneDraftCount(pts.length);
                invalidate();
              }}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 flex items-center gap-1"
            >
              <Undo2 className="w-3 h-3" /> 撤回一点
            </button>
            <button
              type="button"
              onClick={() => {
                interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
                previewDrawRef.current = null;
                setZoneDraftCount(0);
                invalidate();
              }}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-[#E5484D]/30 text-slate-200"
            >
              × 取消
            </button>
          </div>
        )}

        {/* Floating Waypoint Micro-Toolbar */}
        {selectedActor && selectedWaypoint && selectedWaypointIdx !== null && wpToolbarPos && (
          <div
            data-testid="waypoint-floating-toolbar"
            style={{
              left: wpToolbarPos.x,
              top: wpToolbarPos.y,
              backgroundColor: 'rgba(11, 14, 19, 0.94)',
              borderColor: '#F0B232',
            }}
            className="absolute -translate-x-1/2 -translate-y-full z-20 px-1.5 py-1 rounded border shadow-xl flex items-center gap-1 text-[11px] whitespace-nowrap"
          >
            <span className="px-1 font-mono-num font-bold text-[#F0B232]">
              点#{selectedWaypointIdx + 1} · {selectedWaypoint.t.toFixed(1)}s
              {(selectedWaypoint.holdSec || 0) > 0 && (
                <span className="ml-1 text-[#38BDF8]">驻{(selectedWaypoint.holdSec || 0).toFixed(1)}s</span>
              )}
            </span>
            <button
              type="button"
              onClick={() => {
                const nextT = Math.max(0, Math.round((selectedWaypoint.t - 0.5) * 10) / 10);
                retimeActorWaypoint(selectedActor.id, selectedWaypointIdx, nextT, true);
                onStratTimeUi(nextT);
              }}
              className="px-1.5 py-0.5 rounded hover:bg-white/10 text-slate-200 font-mono-num"
              title="到达时间提前 0.5s"
            >
              -0.5s
            </button>
            <button
              type="button"
              onClick={() => {
                const nextT = Math.round((selectedWaypoint.t + 0.5) * 10) / 10;
                retimeActorWaypoint(selectedActor.id, selectedWaypointIdx, nextT, true);
                onStratTimeUi(nextT);
              }}
              className="px-1.5 py-0.5 rounded hover:bg-white/10 text-slate-200 font-mono-num"
              title="到达时间延后 0.5s"
            >
              +0.5s
            </button>
            <button
              type="button"
              data-testid="waypoint-add-hold-btn"
              onClick={() =>
                setActorWaypointHold(
                  selectedActor.id,
                  selectedWaypointIdx,
                  (selectedWaypoint.holdSec || 0) + 1.5,
                  true,
                  selectedWaypoint.action || 'hold'
                )
              }
              className="px-1.5 py-0.5 rounded bg-[#38BDF8]/20 hover:bg-[#38BDF8]/35 text-[#7DD3FC] font-semibold"
              title="在此走位点追加 1.5s 停顿架枪"
            >
              +1.5s架枪
            </button>
            <button
              type="button"
              data-testid="waypoint-walk-btn"
              onClick={() => toggleActorWaypointWalk(selectedActor.id, selectedWaypointIdx)}
              className={`px-1.5 py-0.5 rounded font-medium ${
                selectedWaypoint.walk
                  ? 'bg-[#A78BFA]/30 text-[#DDD6FE]'
                  : 'hover:bg-white/10 text-slate-300'
              }`}
              title="切换到达该点路段为静步 (130u/s)"
            >
              静步
            </button>
            <button
              type="button"
              onClick={() =>
                updateActiveStrat((prev) => ({
                  ...prev,
                  actors: prev.actors.map((a) =>
                    a.id === selectedActor.id
                      ? {
                          ...a,
                          keyframes: a.keyframes.map((k, i) =>
                            i === selectedWaypointIdx ? { ...k, yaw: undefined } : k
                          ),
                        }
                      : a
                  ),
                }))
              }
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="重置该点朝向为自动沿路线"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <button
              type="button"
              data-testid="waypoint-delete-btn"
              disabled={selectedActor.keyframes.length <= 1}
              onClick={deleteSelectedWaypoint}
              className="px-1.5 py-0.5 rounded hover:bg-[#E5484D]/25 text-[#F87171] disabled:opacity-35 flex items-center gap-0.5"
              title="只删除该走位点（保留队员）"
            >
              <Trash2 className="w-3 h-3" /> 删点
            </button>
            <button
              type="button"
              onClick={() => setSelectedWaypointIdx(null)}
              className="p-0.5 rounded hover:bg-white/10 text-slate-400"
              title="退出单点选中"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Floating Context Micro-Toolbar near selected actor (docked neatly bottom-right on compact phones so radar stays clear) */}
        {selectedActor && !selectedWaypoint && floatingToolbarPos && (
          <div
            data-testid="floating-context-toolbar"
            style={
              isCompactViewport
                ? {
                    right: 10,
                    bottom: 10,
                    backgroundColor: 'rgba(11, 14, 19, 0.94)',
                    borderColor: 'var(--border-strong)',
                  }
                : {
                    left: floatingToolbarPos.x,
                    top: floatingToolbarPos.y,
                    backgroundColor: 'rgba(11, 14, 19, 0.92)',
                    borderColor: 'var(--border-strong)',
                  }
            }
            className={`absolute z-20 px-1.5 py-1 rounded border shadow-xl flex items-center gap-1 text-[11px] whitespace-nowrap ${
              isCompactViewport ? '' : '-translate-x-1/2 -translate-y-full'
            }`}
          >
            <button
              onClick={() =>
                updateActiveStrat((prev) => ({
                  ...prev,
                  actors: prev.actors.map((a) =>
                    a.id === selectedActor.id ? { ...a, side: a.side === 'CT' ? 'T' : 'CT' } : a
                  ),
                }))
              }
              className={`px-1.5 py-0.5 rounded-xs font-mono-num font-bold ${
                selectedActor.side === 'CT' ? 'bg-[#4DA6FF]/20 text-[#4DA6FF]' : 'bg-[#F0B232]/20 text-[#F0B232]'
              }`}
              title="切换阵营 CT/T"
            >
              {selectedActor.side}
            </button>
            <button
              onClick={() =>
                updateActiveStrat((prev) => ({
                  ...prev,
                  actors: prev.actors.map((a) =>
                    a.id === selectedActor.id ? { ...a, slot: (a.slot % 5) + 1 } : a
                  ),
                }))
              }
              className="px-1.5 py-0.5 rounded-xs font-mono-num text-slate-200 hover:bg-white/10"
              title="切换站位编号 1-5"
            >
              #{selectedActor.slot}
            </button>
            <button
              type="button"
              onClick={() => setStratTool('waypoint')}
              className="px-1.5 py-0.5 rounded-xs hover:bg-white/10 text-[#FCD34D] flex items-center gap-0.5"
              title="点击地图继续给此队员添加走位点"
            >
              <Route className="w-3 h-3" /> 走位
            </button>
            <button
              type="button"
              onClick={() => {
                const idx =
                  selectedActorEval?.activeKeyframeIdx ??
                  Math.max(0, selectedActor.keyframes.length - 1);
                const curHold = selectedActor.keyframes[idx]?.holdSec || 0;
                setActorWaypointHold(selectedActor.id, idx, curHold + 2, true, 'hold');
              }}
              className="px-1.5 py-0.5 rounded-xs bg-[#38BDF8]/15 hover:bg-[#38BDF8]/30 text-[#7DD3FC] font-medium"
              title="在当前走位点追加 2 秒停顿架枪"
            >
              架枪+2s
            </button>
            <button
              onClick={() =>
                updateActiveStrat((prev) => ({
                  ...prev,
                  actors: prev.actors.map((a) => {
                    if (a.id !== selectedActor.id) return a;
                    const curT = Math.round(stratCurrentTime * 10) / 10;
                    return {
                      ...a,
                      keyframes: a.keyframes.map((k) =>
                        Math.abs(k.t - curT) < 0.35 ? { ...k, yaw: undefined } : k
                      ),
                    };
                  }),
                }))
              }
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="重置朝向为沿走位自动朝前"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <button
              onClick={duplicateSelected}
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="复制所选对象"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              onClick={batchDeleteSelected}
              className="p-1 rounded hover:bg-[#E5484D]/25 text-[#F87171]"
              title="删除此队员"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Floating Context Micro-Toolbar for selected utility (Aim-point edit, timing, copy, delete) */}
        {selectedUtility && utilToolbarPos && (
          <div
            data-testid="utility-floating-toolbar"
            style={{
              left: utilToolbarPos.x,
              top: utilToolbarPos.y,
              backgroundColor: 'rgba(11, 14, 19, 0.94)',
              borderColor: '#F0B232',
            }}
            className="absolute -translate-x-1/2 -translate-y-full z-20 px-1.5 py-1 rounded border shadow-xl flex items-center gap-1 text-[11px] whitespace-nowrap"
          >
            <span className="px-1 font-mono-num font-bold text-[#FCD34D]">
              {selectedUtility.tThrow.toFixed(1)}s
            </span>
            <button
              type="button"
              onClick={() => {
                const nextT = Math.max(0, Math.round((selectedUtility.tThrow - 0.5) * 10) / 10);
                updateActiveStrat((prev) => ({
                  ...prev,
                  utilities: prev.utilities.map((u) =>
                    u.id === selectedUtility.id ? { ...u, tThrow: nextT } : u
                  ),
                }));
              }}
              className="px-1 py-0.5 rounded hover:bg-white/10 text-slate-200 font-mono-num"
              title="出手提前 0.5s"
            >
              -0.5
            </button>
            <button
              type="button"
              onClick={() => {
                const nextT = Math.round((selectedUtility.tThrow + 0.5) * 10) / 10;
                updateActiveStrat((prev) => ({
                  ...prev,
                  utilities: prev.utilities.map((u) =>
                    u.id === selectedUtility.id ? { ...u, tThrow: nextT } : u
                  ),
                }));
              }}
              className="px-1 py-0.5 rounded hover:bg-white/10 text-slate-200 font-mono-num"
              title="出手延后 0.5s"
            >
              +0.5
            </button>
            <select
              value={selectedUtility.actorId}
              onChange={(e) => assignUtilityThrower(selectedUtility.id, e.target.value, false)}
              className="h-5 px-1 rounded bg-white/10 text-slate-100 text-[10px] outline-none"
              title="指定投掷队员"
            >
              <option value="" className="bg-[#0B0E13]">独立</option>
              {activeStrat?.actors.map((a) => (
                <option key={a.id} value={a.id} className="bg-[#0B0E13]">
                  #{a.slot}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="utility-autoroute-btn"
              disabled={!selectedUtility.actorId}
              onClick={() => routeThrowerToUtility(selectedUtility.id)}
              className="px-1.5 py-0.5 rounded bg-[#38BDF8]/20 hover:bg-[#38BDF8]/35 text-[#7DD3FC] font-semibold disabled:opacity-35"
              title="让指定队员自动沿走廊跑至投掷点并驻留投掷"
            >
              跑位投掷
            </button>
            <button
              type="button"
              data-testid="utility-edit-aim-btn"
              onClick={focusUtilityAimEditor}
              className="px-1.5 py-0.5 rounded bg-[#F0B232]/20 hover:bg-[#F0B232]/35 text-[#FCD34D] font-semibold flex items-center gap-0.5"
              title="打开右侧面板添加瞄点说明与截图"
            >
              <Crosshair className="w-3 h-3" /> 瞄点
            </button>
            <button
              type="button"
              onClick={duplicateSelected}
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="复制道具"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={batchDeleteSelected}
              className="p-1 rounded hover:bg-[#E5484D]/25 text-[#F87171]"
              title="删除道具"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Floating Context Micro-Toolbar for selected drawing */}
        {selectedDrawing && drawingToolbarPos && (
          <div
            data-testid="drawing-floating-toolbar"
            style={{
              left: drawingToolbarPos.x,
              top: drawingToolbarPos.y,
              backgroundColor: 'rgba(11, 14, 19, 0.94)',
              borderColor: 'var(--border-strong)',
            }}
            className="absolute -translate-x-1/2 -translate-y-full z-20 px-1.5 py-1 rounded border shadow-xl flex items-center gap-1 text-[11px]"
          >
            {['#F0B232', '#4DA6FF', '#E5484D', '#30A46C', '#E2E8F0'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() =>
                  updateActiveStrat((prev) => ({
                    ...prev,
                    drawings: prev.drawings.map((d) =>
                      d.id === selectedDrawing.id ? { ...d, color: c } : d
                    ),
                  }))
                }
                className={`w-4 h-4 rounded-full border ${
                  selectedDrawing.color === c ? 'border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
                title="切换颜色"
              />
            ))}
            <button
              type="button"
              onClick={duplicateSelected}
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="复制标注"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={batchDeleteSelected}
              className="p-1 rounded hover:bg-[#E5484D]/25 text-[#F87171]"
              title="删除标注"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Hover / Click Lineup or Utility Aim-Point Detail Popover Card */}
        {(activeLineup || popoverUtility) && lineupPopoverPos && (() => {
          const isLineup = Boolean(activeLineup);
          const title = activeLineup ? activeLineup.title : popoverUtility!.label;
          const throwType = activeLineup ? activeLineup.throwType : popoverUtility!.throwType;
          const note = activeLineup ? activeLineup.note : popoverUtility!.note;
          const imageUrl = activeLineup ? activeLineup.imageUrl : popoverUtility!.imageUrl;
          return (
          <div
            data-testid="lineup-popover"
            style={{
              left: lineupPopoverPos.x,
              top: lineupPopoverPos.y,
              backgroundColor: 'rgba(11, 14, 19, 0.94)',
              borderColor: 'rgba(240, 178, 50, 0.55)',
            }}
            className="absolute -translate-x-1/2 z-25 w-64 rounded border p-2.5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#F0B232] shrink-0" />
                  <span className="text-xs font-bold text-white truncate">{title}</span>
                </div>
                {throwType && (
                  <span className="inline-block mt-1 px-1.5 py-0.5 rounded-xs bg-[#F0B232]/20 text-[#FCD34D] text-[10px] font-semibold">
                    {THROW_BADGES[throwType] || throwType}
                  </span>
                )}
              </div>
              {(selectedLineupId === activeLineup?.id || selectedUtilityId === popoverUtility?.id) && (
                <button
                  onClick={() => {
                    setSelectedLineupId(null);
                    setSelectedUtilityId(null);
                  }}
                  className="p-0.5 rounded hover:bg-white/10 text-slate-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {note && <p className="mt-1.5 text-[11px] text-slate-300 leading-relaxed">{note}</p>}
            {imageUrl && onOpenLineupLightbox && (
              <img
                src={imageUrl}
                alt={title}
                onClick={() => onOpenLineupLightbox(imageUrl, title)}
                className="mt-2 w-full h-24 object-cover rounded border border-slate-700 cursor-zoom-in"
              />
            )}
            {stratViewMode === 'edit' && isLineup && activeLineup && (
              <div className="mt-2 pt-2 border-t border-slate-700/70 flex items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLineupId(activeLineup.id);
                    setRightPanelOpen(true);
                  }}
                  className="flex-1 px-2 py-1 rounded bg-[#F0B232]/20 hover:bg-[#F0B232]/30 text-[#FCD34D] font-semibold"
                >
                  编辑瞄点
                </button>
                <button
                  type="button"
                  onClick={() => convertLineupToUtility(activeLineup.id)}
                  className="px-2 py-1 rounded bg-[#38BDF8]/20 hover:bg-[#38BDF8]/30 text-[#7DD3FC]"
                >
                  + 动画
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateActiveStrat((prev) => ({
                      ...prev,
                      lineups: prev.lineups.filter((l) => l.id !== activeLineup.id),
                    }));
                    setSelectedLineupId(null);
                  }}
                  className="p-1 rounded hover:bg-[#E5484D]/25 text-[#F87171]"
                  title="删除瞄点"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
          );
        })()}

        {/* Bottom-left Tool Status Pill (Strat Edit — clickable mouse controls, Draggable!) */}
        {mode === 'strat' && stratViewMode === 'edit' && (
          <DraggableHudWidget
            id="toolBar"
            gripPosition="left"
            className="absolute bottom-[calc(var(--zoom-btn)+22px)] left-3 z-10 pointer-events-none"
          >
          <div
            data-testid="active-tool-pill"
            className="px-2.5 py-1 rounded border shadow-lg pointer-events-auto flex flex-wrap items-center gap-2 text-[11px]"
            style={{
              backgroundColor: 'rgba(11, 14, 19, 0.92)',
              borderColor: 'var(--border-default)',
            }}
          >
            <span className="font-bold text-[#F0B232]">
              {panMode ? '抓手平移' : TOOL_STATUS_META[stratTool]?.name || stratTool}
            </span>
            {!panMode && (
              <kbd className="hidden md:inline-block px-1 py-0.5 rounded bg-white/10 border border-white/20 font-mono-num text-[10px] text-slate-100 leading-none">
                {TOOL_STATUS_META[stratTool]?.key}
              </kbd>
            )}
            {stratTool === 'select' && !panMode && (
              <button
                type="button"
                data-testid="multiselect-toggle"
                aria-pressed={multiSelectMode}
                onClick={() => setMultiSelectMode((v) => !v)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                  multiSelectMode
                    ? 'bg-[#4DA6FF]/25 border-[#4DA6FF] text-[#93C5FD]'
                    : 'border-white/20 text-slate-200 hover:bg-white/10'
                }`}
                title="点击连续加选多个对象（无需按住 Shift）"
              >
                {multiSelectMode ? '多选中 ✓' : '多选加选'}
              </button>
            )}
            {(stratTool === 'utility' || stratTool === 'lineup') && onUpdateUtilityType && (
              <div className="flex items-center gap-1">
                {([
                  ['smoke', '烟'],
                  ['molotov', '火'],
                  ['flash', '闪'],
                  ['he', '雷'],
                ] as const).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateUtilityType(id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      activeUtilityType === id
                        ? 'bg-[#F0B232] text-[#0B0E13]'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
            {(stratTool !== 'select' || panMode) && (
              <button
                type="button"
                data-testid="tool-back-select"
                onClick={() => {
                  setPanMode(false);
                  setStratTool('select');
                }}
                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-100 text-[10px]"
              >
                返回选择
              </button>
            )}
            <span className="hidden xl:inline text-slate-300">
              {panMode ? '拖拽平移地图画布，点击返回选择' : TOOL_STATUS_META[stratTool]?.hint}
            </span>
          </div>
          </DraggableHudWidget>
        )}

        {/* Bottom-left Zoom & Hand Pan Controls (Draggable!) */}
        <DraggableHudWidget
          id="zoomControls"
          gripPosition="left"
          className="absolute bottom-3 left-3 z-10 pointer-events-none"
        >
        <div
          className="flex items-center gap-0.5 p-1 rounded-md border shadow-xl studio-sheen"
          style={{
            backgroundColor: 'rgba(10, 14, 21, 0.9)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <button
            type="button"
            data-testid="canvas-pan-toggle"
            aria-pressed={panMode}
            onClick={() => setPanMode((v) => !v)}
            className={`w-[var(--zoom-btn)] h-[var(--zoom-btn)] flex items-center justify-center rounded transition-colors ${
              panMode
                ? 'bg-[#F0B232] text-[#0B0E13]'
                : 'hover:bg-[#1E2736] text-slate-200'
            }`}
            title="抓手平移画布（无需按住空格）"
          >
            <Hand className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          </button>
          <button
            onClick={() => {
              const layout = getStageLayout(mapMeta, floorMode);
              cameraRef.current.zoomAtScreenPoint(
                1.25,
                sizeRef.current.w / 2,
                sizeRef.current.h / 2,
                sizeRef.current.w,
                sizeRef.current.h,
                layout.stageWidth,
                layout.stageHeight
              );
              invalidate();
              setCameraTick((v) => v + 1);
            }}
            className="w-[var(--zoom-btn)] h-[var(--zoom-btn)] flex items-center justify-center rounded hover:bg-[#1E2736] text-slate-200"
            title="放大"
          >
            <Plus className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          </button>
          <button
            onClick={() => {
              const layout = getStageLayout(mapMeta, floorMode);
              cameraRef.current.zoomAtScreenPoint(
                0.8,
                sizeRef.current.w / 2,
                sizeRef.current.h / 2,
                sizeRef.current.w,
                sizeRef.current.h,
                layout.stageWidth,
                layout.stageHeight
              );
              invalidate();
              setCameraTick((v) => v + 1);
            }}
            className="w-[var(--zoom-btn)] h-[var(--zoom-btn)] flex items-center justify-center rounded hover:bg-[#1E2736] text-slate-200"
            title="缩小"
          >
            <Minus className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          </button>
          <button
            onClick={() => {
              const layout = getStageLayout(mapMeta, floorMode);
              cameraRef.current.reset(layout.stageWidth, layout.stageHeight, false);
              invalidate();
              setCameraTick((v) => v + 1);
            }}
            className="w-[var(--zoom-btn)] h-[var(--zoom-btn)] flex items-center justify-center rounded hover:bg-[#1E2736] text-slate-200"
            title="重置视角 (0 / R)"
          >
            <Maximize className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          </button>
        </div>
        </DraggableHudWidget>

        {/* Floating Strat Phase Breakdown Card (Draggable & Width-Resizable!) */}
        {activePhase && !activeStrat?.review && (
          <DraggableHudWidget
            id="phaseCard"
            gripPosition="top"
            resizableWidth
            className={`absolute bottom-3 right-3 z-10 w-[260px] max-w-[55vw] pointer-events-none ${stratViewMode === "edit" ? "hidden lg:block" : ""}`}
          >
          <div
            data-testid="phase-presentation-card"
            className="w-full rounded-lg border px-3 py-2 shadow-lg"
            style={{
              backgroundColor: 'rgba(11, 14, 19, 0.84)',
              borderColor: 'rgba(240, 178, 50, 0.42)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#F0B232]">{activePhase.title}</span>
              <span className="font-mono-num text-[10px] text-slate-400">
                {activePhase.start.toFixed(1)}s–{activePhase.end.toFixed(1)}s
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-300 leading-relaxed">
              {activePhase.note}
            </p>
          </div>
          </DraggableHudWidget>
        )}

        {/* Inline Text Input Popover */}
        {textPrompt && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (textInput.trim()) {
                updateActiveStrat((prev) => ({
                  ...prev,
                  drawings: [
                    ...prev.drawings,
                    {
                      id: `txt-${Date.now()}`,
                      kind: 'text',
                      color: drawColor,
                      x: textPrompt.x,
                      y: textPrompt.y,
                      text: textInput.trim(),
                      floor: textPrompt.floor,
                    },
                  ],
                }));
              }
              setTextPrompt(null);
            }}
            style={{ left: Math.min(Math.max(100, textPrompt.sx), Math.max(100, sizeRef.current.w - 130)), top: Math.min(Math.max(36, textPrompt.sy), Math.max(36, sizeRef.current.h - 36)) }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex items-center gap-1 p-1 rounded border bg-[#11161F] border-[#F0B232] shadow-xl"
          >
            <input
              autoFocus
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="输入标注文字..."
              className="h-6 px-1.5 text-xs bg-transparent text-white outline-none w-36"
            />
            <button
              type="submit"
              data-testid="text-prompt-confirm"
              className="px-1.5 h-6 rounded bg-[#F0B232] text-[#0B0E13] text-[10px] font-bold"
              title="确定添加"
            >
              ✓
            </button>
            <button
              type="button"
              onClick={() => setTextPrompt(null)}
              className="px-1 h-6 rounded hover:bg-white/10 text-slate-300 text-[10px]"
              title="取消"
            >
              ×
            </button>
          </form>
        )}

        {/* Right-Click Context Menu (Strat Edit Mode) */}
        {contextMenu && (
          <div
            data-testid="canvas-context-menu"
            style={{
              left: contextMenu.x,
              top: contextMenu.y,
              backgroundColor: 'rgba(11, 14, 19, 0.96)',
              borderColor: 'var(--border-strong)',
            }}
            className="absolute z-40 w-48 rounded border py-1 shadow-2xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {contextMenu.hitUtilityId && (
              <>
                <button
                  onClick={() => {
                    setSelectedUtilityId(contextMenu.hitUtilityId!);
                    focusUtilityAimEditor();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-[#FCD34D] font-semibold"
                >
                  🎯 编辑道具瞄点与截图
                </button>
                <button
                  onClick={() => {
                    syncUtilityToLineup(contextMenu.hitUtilityId!);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-slate-200"
                >
                  同步至永久瞄点点位库
                </button>
                <button
                  onClick={() => {
                    setSelectedUtilityId(contextMenu.hitUtilityId!);
                    batchDeleteSelected();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#E5484D]/20 text-[#FCA5A5]"
                >
                  删除此动画道具
                </button>
                <div className="my-1 h-px bg-[var(--border-subtle)]" />
              </>
            )}
            {contextMenu.hitActorId && contextMenu.hitWaypointIdx !== undefined && (
              <>
                <button
                  onClick={() => {
                    setSelectedActorId(contextMenu.hitActorId!, contextMenu.hitWaypointIdx!);
                    deleteSelectedWaypoint();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#E5484D]/20 text-[#FCA5A5]"
                >
                  删除走位点 #{contextMenu.hitWaypointIdx + 1}
                </button>
                <div className="my-1 h-px bg-[var(--border-subtle)]" />
              </>
            )}
            {selectedActorId && !contextMenu.hitUtilityId && (
              <button
                onClick={() => {
                  appendActorWaypoint(contextMenu.world, contextMenu.hitActorId || selectedActorId);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-slate-200"
              >
                在此处添加走位点
              </button>
            )}
            <button
              onClick={() => {
                setTextPrompt({
                  x: contextMenu.world.x,
                  y: contextMenu.world.y,
                  floor: contextMenu.world.floor,
                  sx: contextMenu.x,
                  sy: contextMenu.y,
                });
                setTextInput('');
                setStratTool('text');
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-slate-200"
            >
              在此添加文字标注
            </button>
            {(selectedActorId || contextMenu.hitDrawingId) && !contextMenu.hitUtilityId && (
              <>
                <button
                  onClick={() => {
                    duplicateSelected();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-slate-200"
                >
                  复制所选对象
                </button>
                <button
                  onClick={() => {
                    batchDeleteSelected();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#E5484D]/20 text-[#FCA5A5]"
                >
                  删除所选对象
                </button>
              </>
            )}
            <div className="my-1 h-px bg-[var(--border-subtle)]" />
            <button
              onClick={() => {
                setRulerActive(!rulerActive);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-[#38BDF8]"
            >
              {rulerActive ? '关闭 2D 测距尺' : '开启 2D 转点测距尺'}
            </button>
            <button
              onClick={() => {
                const layout = getStageLayout(mapMeta, floorMode);
                cameraRef.current.reset(layout.stageWidth, layout.stageHeight, false);
                invalidate();
                setCameraTick((v) => v + 1);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-slate-300"
            >
              重置画布视角
            </button>
          </div>
        )}

        {/* Drag-and-Drop Overlay */}
        {dragOver && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 border-2 border-dashed border-[#4DA6FF] pointer-events-none">
            <div className="text-center">
              <div className="text-base font-bold text-white">松开以载入 CS2 复盘或战术文件</div>
              <div className="mt-1 text-xs text-slate-300">
                支持直接打开 .dem 录像或 .cstec.json(.gz) / .strat.json
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
