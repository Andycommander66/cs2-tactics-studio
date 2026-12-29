import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Copy, Flame, Maximize, Minus, Plus, RotateCcw, Trash2, X } from 'lucide-react';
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
  renderStratFrame,
} from '../engine/StratAnimator';
import {
  computePolylineMetrics,
  estimateRealisticMoveSec,
  findCorridorPathWorld,
} from '../engine/mapPathfinder';
import { useStudioStore } from '../store/useStudioStore';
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
  onReplayTickUi: (tick: number) => void;
  onStratTimeUi: (t: number) => void;
  onDropFiles: (files: FileList) => void;
  onOpenLineupLightbox?: (url: string, title: string) => void;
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
    const selectedLineupId = useStudioStore((s) => s.selectedLineupId);
    const setSelectedLineupId = useStudioStore((s) => s.setSelectedLineupId);
    const selectedIds = useStudioStore((s) => s.selectedIds);
    const setSelectedIds = useStudioStore((s) => s.setSelectedIds);
    const toggleSelectId = useStudioStore((s) => s.toggleSelectId);
    const stratCurrentTime = useStudioStore((s) => s.stratCurrentTime);
    const autoNav = useStudioStore((s) => s.autoNav);
    const smoothPaths = useStudioStore((s) => s.smoothPaths);
    const updateActiveStrat = useStudioStore((s) => s.updateActiveStrat);
    const commitStratSnapshot = useStudioStore((s) => s.commitStratSnapshot);
    const batchDeleteSelected = useStudioStore((s) => s.batchDeleteSelected);
    const duplicateSelected = useStudioStore((s) => s.duplicateSelected);

    const [dragOver, setDragOver] = useState(false);
    const [spacePressed, setSpacePressed] = useState(false);
    const spacePressedRef = useRef(false);
    const [hoveredLineupId, setHoveredLineupId] = useState<string | null>(null);
    const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
    const [cameraTick, setCameraTick] = useState(0);
    const [contextMenu, setContextMenu] = useState<{
      x: number;
      y: number;
      world: { x: number; y: number; z: number; floor: 'upper' | 'lower' };
      hitActorId?: string;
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
    const interactionRef = useRef<{
      mode:
        | 'none'
        | 'pan'
        | 'pinch'
        | 'measure'
        | 'drag-actor'
        | 'rotate-actor'
        | 'drag-waypoint'
        | 'drag-util-handle'
        | 'drag-lineup-handle'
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
      handleEnd?: 'from' | 'to';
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
      activePointersRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });

      // Multi-touch Pinch-to-Zoom + Two-Finger Pan
      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.max(12, Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY));
        const rect = containerRef.current?.getBoundingClientRect();
        const cx = ((pts[0].clientX + pts[1].clientX) / 2) - (rect?.left ?? 0);
        const cy = ((pts[0].clientY + pts[1].clientY) / 2) - (rect?.top ?? 0);
        pinchPrevRef.current = { dist, cx, cy };
        // Abort any single-finger drag/preview without committing partial mutation
        marqueeRef.current = null;
        previewDrawRef.current = null;
        dragStartDocRef.current = null;
        rulerSegmentRef.current = null;
        interactionRef.current = { mode: 'pinch', lastX: cx, lastY: cy, points: [] };
        setIsDraggingCanvas(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        return;
      }

      const touchBoost = e.pointerType === 'touch' ? 1.45 : 1;
      const { screenX, screenY, sx, sy, world } = eventToCoords(e.clientX, e.clientY);

      // Middle / right mouse, Alt+click, or Space+drag -> pan (short right-click opens context menu)
      if (e.button === 1 || e.button === 2 || e.altKey || spacePressedRef.current) {
        let hitActorId: string | undefined;
        if (e.button === 2 && mode === 'strat' && activeStrat) {
          const evalOpts = { map: mapMeta, autoNav, smoothPaths };
          for (const a of activeStrat.actors) {
            const ev = evaluateActorAtTime(a, stratTimeRef.current, evalOpts);
            if (ev && hitTestRadarStage(sx, sy, mapMeta, floorMode, ev.x, ev.y, ev.z, 16 * touchBoost)) {
              hitActorId = a.id;
              break;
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

      // Present mode: inspect lineup pin popovers or pan only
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
        setSelectedLineupId(null);
        interactionRef.current = { mode: 'pan', lastX: screenX, lastY: screenY, points: [] };
        setIsDraggingCanvas(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // Edit Mode Tools
      const evalOpts = { map: mapMeta, autoNav, smoothPaths };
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
                points: [],
              };
              setIsDraggingCanvas(true);
              e.currentTarget.setPointerCapture(e.pointerId);
              return;
            }
          }

          // 2. Check primary actor waypoint nodes
          if (primary) {
            for (let kIdx = 0; kIdx < primary.keyframes.length; kIdx++) {
              const kf = primary.keyframes[kIdx];
              if (hitTestRadarStage(sx, sy, mapMeta, floorMode, kf.x, kf.y, kf.z, 10 * touchBoost)) {
                dragStartDocRef.current = activeStrat;
                interactionRef.current = {
                  mode: 'drag-waypoint',
                  lastX: screenX,
                  lastY: screenY,
                  actorId: primary.id,
                  waypointIdx: kIdx,
                  points: [],
                };
                setIsDraggingCanvas(true);
                e.currentTarget.setPointerCapture(e.pointerId);
                return;
              }
            }
          }
        }

        // 3. Check utility from/to handles (for visible or selected actor utilities)
        const selSet = new Set(selectedIds);
        if (selectedActorId) selSet.add(selectedActorId);
        for (const u of activeStrat.utilities) {
          const t = stratTimeRef.current;
          const visibleAtT = t >= u.tThrow && t <= u.tThrow + u.flightSec + u.durationSec;
          if (!visibleAtT && !selSet.has(u.id) && !selSet.has(u.actorId)) continue;
          const hitTo = hitTestRadarStage(sx, sy, mapMeta, floorMode, u.to[0], u.to[1], u.to[2], 10 * touchBoost);
          const hitFrom = hitTestRadarStage(sx, sy, mapMeta, floorMode, u.from[0], u.from[1], u.from[2], 10 * touchBoost);
          if (hitTo || hitFrom) {
            dragStartDocRef.current = activeStrat;
            interactionRef.current = {
              mode: 'drag-util-handle',
              lastX: screenX,
              lastY: screenY,
              utilId: u.id,
              handleEnd: hitTo ? 'to' : 'from',
              points: [],
            };
            setIsDraggingCanvas(true);
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }

        // 4. Check lineup pins & handles
        for (const l of activeStrat.lineups) {
          const hitTo = hitTestRadarStage(sx, sy, mapMeta, floorMode, l.to[0], l.to[1], l.to[2], 13 * touchBoost);
          const hitFrom = hitTestRadarStage(sx, sy, mapMeta, floorMode, l.from[0], l.from[1], l.from[2], 12 * touchBoost);
          if (hitTo || hitFrom) {
            if (e.shiftKey) {
              toggleSelectId(l.id);
              return;
            }
            setSelectedLineupId(l.id);
            dragStartDocRef.current = activeStrat;
            interactionRef.current = {
              mode: 'drag-lineup-handle',
              lastX: screenX,
              lastY: screenY,
              lineupId: l.id,
              handleEnd: hitTo ? 'to' : 'from',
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
            if (e.shiftKey) {
              toggleSelectId(actor.id);
              return;
            }
            if (!selectedIds.includes(actor.id)) {
              setSelectedActorId(actor.id);
            }
            setSelectedLineupId(null);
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

        // 6. Check drawings hit
        for (const d of activeStrat.drawings) {
          const hit =
            d.kind === 'text'
              ? hitTestRadarStage(sx, sy, mapMeta, floorMode, d.x, d.y, 0, 22)
              : d.points.some((pt) => hitTestRadarStage(sx, sy, mapMeta, floorMode, pt[0], pt[1], 0, 14));
          if (hit) {
            if (e.shiftKey) toggleSelectId(d.id);
            else setSelectedIds([d.id]);
            return;
          }
        }

        // 7. Empty space -> Marquee Box Select
        setSelectedLineupId(null);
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
      } else if (stratTool === 'text') {
        setTextPrompt({ x: world.x, y: world.y, floor: world.floor, sx: screenX, sy: screenY });
        setTextInput('');
      } else if (stratTool === 'eraser') {
        updateActiveStrat((prev) => {
          const drawings = prev.drawings.filter((d) => {
            if (d.kind === 'text') {
              return !hitTestRadarStage(sx, sy, mapMeta, floorMode, d.x, d.y, 0, 22);
            }
            return !d.points.some((pt) =>
              hitTestRadarStage(sx, sy, mapMeta, floorMode, pt[0], pt[1], 0, 18)
            );
          });
          const lineups = prev.lineups.filter(
            (l) => !hitTestRadarStage(sx, sy, mapMeta, floorMode, l.to[0], l.to[1], l.to[2], 16)
          );
          const utilities = prev.utilities.filter(
            (u) => !hitTestRadarStage(sx, sy, mapMeta, floorMode, u.to[0], u.to[1], u.to[2], 16)
          );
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

      if (inter.mode === 'none') {
        if (mode === 'strat' && activeStrat) {
          let hit: string | null = null;
          for (const l of activeStrat.lineups) {
            if (hitTestRadarStage(sx, sy, mapMeta, floorMode, l.to[0], l.to[1], l.to[2], 14)) {
              hit = l.id;
              break;
            }
          }
          if (hit !== hoveredLineupRef.current) {
            hoveredLineupRef.current = hit;
            setHoveredLineupId(hit);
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
        const pt: [number, number, number] = [world.x, world.y, world.z];
        updateActiveStrat(
          (prev) => ({
            ...prev,
            utilities: prev.utilities.map((u) => (u.id === uId ? { ...u, [endKey]: pt } : u)),
          }),
          'preview'
        );
      } else if (inter.mode === 'drag-lineup-handle' && inter.lineupId && inter.handleEnd) {
        const lId = inter.lineupId;
        const endKey = inter.handleEnd;
        const pt: [number, number, number] = [world.x, world.y, world.z];
        updateActiveStrat(
          (prev) => ({
            ...prev,
            lineups: prev.lineups.map((l) => (l.id === lId ? { ...l, [endKey]: pt } : l)),
          }),
          'preview'
        );
      } else if (inter.mode === 'drag-actor' && inter.actorId) {
        const curT = Math.round(stratTimeRef.current * 10) / 10;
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
      activePointersRef.current.delete(e.pointerId);
      const inter = interactionRef.current;
      if (inter.mode === 'pinch') {
        if (activePointersRef.current.size < 2) {
          pinchPrevRef.current = null;
          interactionRef.current = { mode: 'none', lastX: 0, lastY: 0, points: [] };
          setIsDraggingCanvas(false);
        }
        return;
      }
      const { screenX, screenY } = eventToCoords(e.clientX, e.clientY);
      setIsDraggingCanvas(false);
      if (inter.mode === 'zone-poly') return;

      if (inter.mode === 'pan' && inter.isRightClick && inter.rightWorld) {
        const moveDist = Math.hypot(screenX - (inter.downX ?? screenX), screenY - (inter.downY ?? screenY));
        if (moveDist < 5 && mode === 'strat' && stratViewMode === 'edit' && activeStrat) {
          if (inter.actorId) {
            setSelectedActorId(inter.actorId);
          }
          setContextMenu({
            x: Math.min(Math.max(12, screenX), Math.max(12, sizeRef.current.w - 175)),
            y: Math.min(Math.max(12, screenY), Math.max(12, sizeRef.current.h - 210)),
            world: inter.rightWorld,
            hitActorId: inter.actorId,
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
          inter.mode === 'drag-lineup-handle') &&
        dragStartDocRef.current
      ) {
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
            const dur =
              activeUtilityType === 'smoke'
                ? 18
                : activeUtilityType === 'molotov' || activeUtilityType === 'incendiary'
                  ? 7
                  : 0.65;
            updateActiveStrat((prev) => ({
              ...prev,
              utilities: [
                ...prev.utilities,
                {
                  id: `u-${Date.now()}`,
                  type: activeUtilityType,
                  actorId: selectedActorId || prev.actors[0]?.id || 't1',
                  tThrow: Math.round(stratTimeRef.current * 10) / 10,
                  flightSec: 1.8,
                  durationSec: dur,
                  from,
                  to,
                  label: `${activeUtilityType.toUpperCase()} @ ${stratTimeRef.current.toFixed(1)}s`,
                },
              ],
            }));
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
    const selectedActorEval = selectedActor
      ? evaluateActorAtTime(selectedActor, stratCurrentTime, { map: mapMeta, autoNav, smoothPaths })
      : null;
    let floatingToolbarPos: { x: number; y: number } | null = null;
    if (selectedActorEval) {
      const st = worldToStage(selectedActorEval.x, selectedActorEval.y, selectedActorEval.z, mapMeta, floorMode);
      const [sx, sy] = stageToScreenPos(st.sx, st.sy);
      floatingToolbarPos = {
        x: Math.min(Math.max(120, sx), Math.max(120, sizeRef.current.w - 120)),
        y: Math.min(Math.max(46, sy - 30), Math.max(46, sizeRef.current.h - 44)),
      };
    }

    // Hover/Click Lineup Detail Popover Card positioning (Edit & Present modes)
    const activeLineup =
      mode === 'strat' && activeStrat && !isDraggingCanvas
        ? activeStrat.lineups.find((l) => l.id === (selectedLineupId || hoveredLineupId))
        : null;
    let lineupPopoverPos: { x: number; y: number } | null = null;
    if (activeLineup) {
      const st = worldToStage(activeLineup.to[0], activeLineup.to[1], activeLineup.to[2], mapMeta, floorMode);
      const [sx, sy] = stageToScreenPos(st.sx, st.sy);
      lineupPopoverPos = {
        x: Math.min(Math.max(135, sx), Math.max(135, sizeRef.current.w - 135)),
        y: Math.min(Math.max(88, sy + 20), Math.max(88, sizeRef.current.h - 140)),
      };
    }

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
          if (e.dataTransfer.files?.length) onDropFiles(e.dataTransfer.files);
        }}
      >
        <canvas
          ref={canvasRef}
          className={`w-full h-full block touch-none overscroll-contain ${
            spacePressed
              ? 'cursor-grab'
              : mode === 'strat' && stratViewMode === 'edit' && stratTool === 'select'
                ? 'cursor-default'
                : 'cursor-crosshair'
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onDoubleClick={(e) => {
            if (interactionRef.current.mode === 'zone-poly') {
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

        {/* Floating Context Micro-Toolbar near selected actor */}
        {selectedActor && floatingToolbarPos && (
          <div
            data-testid="floating-context-toolbar"
            style={{
              left: floatingToolbarPos.x,
              top: floatingToolbarPos.y,
              backgroundColor: 'rgba(11, 14, 19, 0.92)',
              borderColor: 'var(--border-strong)',
            }}
            className="absolute -translate-x-1/2 -translate-y-full z-20 px-1.5 py-1 rounded border shadow-xl flex items-center gap-1 text-[11px]"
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
              title="复制所选 (Ctrl+D)"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              onClick={batchDeleteSelected}
              className="p-1 rounded hover:bg-[#E5484D]/25 text-[#F87171]"
              title="删除所选 (Del)"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Hover / Click Lineup Detail Popover Card */}
        {activeLineup && lineupPopoverPos && (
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
                  <span className="text-xs font-bold text-white truncate">{activeLineup.title}</span>
                </div>
                <span className="inline-block mt-1 px-1.5 py-0.5 rounded-xs bg-[#F0B232]/20 text-[#FCD34D] text-[10px] font-semibold">
                  {THROW_BADGES[activeLineup.throwType] || activeLineup.throwType}
                </span>
              </div>
              {selectedLineupId === activeLineup.id && (
                <button
                  onClick={() => setSelectedLineupId(null)}
                  className="p-0.5 rounded hover:bg-white/10 text-slate-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-300 leading-relaxed">{activeLineup.note}</p>
            {activeLineup.imageUrl && onOpenLineupLightbox && (
              <img
                src={activeLineup.imageUrl}
                alt={activeLineup.title}
                onClick={() => onOpenLineupLightbox(activeLineup.imageUrl!, activeLineup.title)}
                className="mt-2 w-full h-24 object-cover rounded border border-slate-700 cursor-zoom-in"
              />
            )}
          </div>
        )}

        {/* Bottom-left Tool Status Pill (Strat Edit) + Zoom Controls */}
        {mode === 'strat' && stratViewMode === 'edit' && (
          <div
            data-testid="active-tool-pill"
            className="absolute bottom-[calc(var(--zoom-btn)+22px)] left-3 z-10 px-2.5 py-1 rounded border shadow-lg pointer-events-none flex items-center gap-2 text-[11px]"
            style={{
              backgroundColor: 'rgba(11, 14, 19, 0.9)',
              borderColor: 'var(--border-default)',
            }}
          >
            <span className="font-bold text-[#F0B232]">
              {TOOL_STATUS_META[stratTool]?.name || stratTool}
            </span>
            <kbd className="px-1 py-0.5 rounded bg-white/10 border border-white/20 font-mono-num text-[10px] text-slate-100 leading-none">
              {TOOL_STATUS_META[stratTool]?.key}
            </kbd>
            <span className="hidden sm:inline text-slate-200">
              {TOOL_STATUS_META[stratTool]?.hint}
            </span>
          </div>
        )}

        {/* Bottom-left Zoom Controls */}
        <div
          className="absolute bottom-3 left-3 flex items-center gap-0.5 p-1 rounded-md border shadow-xl z-10 studio-sheen"
          style={{
            backgroundColor: 'rgba(10, 14, 21, 0.9)',
            borderColor: 'var(--border-strong)',
          }}
        >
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

        {/* Floating Strat Phase Breakdown Card */}
        {activePhase && !activeStrat?.review && (
          <div
            data-testid="phase-presentation-card"
            className={`absolute bottom-3 right-3 w-fit max-w-[min(265px,55%)] rounded-lg border px-3 py-2 shadow-lg pointer-events-none z-10 ${stratViewMode === "edit" ? "hidden lg:block" : ""}`}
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
            style={{ left: textPrompt.sx, top: textPrompt.sy }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex items-center gap-1 p-1 rounded border bg-[#11161F] border-[#F0B232]"
          >
            <input
              autoFocus
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onBlur={() => setTextPrompt(null)}
              placeholder="输入标注文字..."
              className="h-6 px-1.5 text-xs bg-transparent text-white outline-none w-36"
            />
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
            className="absolute z-40 w-44 rounded border py-1 shadow-2xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedActorId && (
              <button
                onClick={() => {
                  appendActorWaypoint(contextMenu.world, contextMenu.hitActorId || selectedActorId);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-slate-200"
              >
                在此处添加路径点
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
            {selectedActorId && (
              <>
                <button
                  onClick={() => {
                    duplicateSelected();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] text-slate-200"
                >
                  复制所选对象 (Ctrl+D)
                </button>
                <button
                  onClick={() => {
                    batchDeleteSelected();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#E5484D]/20 text-[#FCA5A5]"
                >
                  删除所选对象 (Del)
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
              {rulerActive ? '关闭 2D 测距尺' : '开启 2D 转点测距尺 (G)'}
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
              重置画布视角 (R)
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
