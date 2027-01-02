import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { initMkDocsBridge } from './bridge/mkdocsBridge';
import { useViewport } from './hooks/useViewport';
import { Killfeed } from './components/Killfeed';
import { ReplayBroadcastHud } from './components/ReplayBroadcastHud';
import { ReplayTimeline } from './components/ReplayTimeline';
import { StratInspector } from './components/StratInspector';
import { StratDirectorBin } from './components/StratDirectorBin';
import { StratTimeline } from './components/StratTimeline';
import { StratToolbar } from './components/StratToolbar';
import { TouchStratDock } from './components/TouchStratDock';
import { TacticalCanvas, type TacticalCanvasHandle } from './components/TacticalCanvas';
import { TeamHud } from './components/TeamHud';
import { BoardActions, ReviewDesk } from './components/ReviewDesk';
import { isLegacyRound } from './engine/reviewTracks';
import { TopBar } from './components/TopBar';
import {
  AdobePanelHeader,
  DraggableHudWidget,
  FloatingPanelWindow,
  PanelResizeHandle,
  WorkspaceDropZoneOverlay,
} from './components/WorkspaceChrome';
import { CanvasRecorder, downloadBlob } from './engine/Recorder';
import { interpolateRoundPlayers } from './engine/ReplayRenderer';
import { useStudioStore } from './store/useStudioStore';
import { useWorkspaceLayoutStore, type WorkspacePanelId } from './store/useWorkspaceLayoutStore';
import type { GrenadeType, ReplayDemo } from './types/replay';

import {
  parseDemWithWorker,
  readGzipJson, validateReplay, validateStratDocument,
} from './utils/demoLoader';

const BoardBuilder = lazy(() => import('./components/BoardBuilder'));
const NotesStudio = lazy(() =>
  import('./components/NotesStudio').then((m) => ({ default: m.NotesStudio }))
);
const MatchStatsDrawer = lazy(() =>
  import('./components/MatchStatsDrawer').then((m) => ({ default: m.MatchStatsDrawer }))
);
const ExportModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ExportModal }))
);
const ShortcutsModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ShortcutsModal }))
);

export function App() {
  const canvasHandleRef = useRef<TacticalCanvasHandle>(null);
  const recorderRef = useRef(new CanvasRecorder());
  const workspaceBoundsRef = useRef<HTMLDivElement>(null);

  const panels = useWorkspaceLayoutStore((s) => s.panels);
  const activePresetId = useWorkspaceLayoutStore((s) => s.activePresetId);
  const binOpen = useWorkspaceLayoutStore((s) => s.binOpen);
  const setBinOpen = useWorkspaceLayoutStore((s) => s.setBinOpen);
  const timelineExpanded = useWorkspaceLayoutStore((s) => s.timelineExpanded);
  const maximizedPanel = useWorkspaceLayoutStore((s) => s.maximizedPanel);
  const setPanelSize = useWorkspaceLayoutStore((s) => s.setPanelSize);
  const resetPanelSize = useWorkspaceLayoutStore((s) => s.resetPanelSize);

  const mode = useStudioStore((s) => s.mode);
  const [notesVisited, setNotesVisited] = useState(false);
  const [dirtyNote, setDirtyNote] = useState(false);
  useEffect(() => { if (mode === 'notes') setNotesVisited(true); }, [mode]);
  useEffect(() => {
    if (!dirtyNote) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirtyNote]);
  const demos = useStudioStore((s) => s.demos);
  const statsOpen = useStudioStore((s) => s.statsDrawerOpen);
  const activeDemoId = useStudioStore((s) => s.activeDemoId);
  const selectedRoundIdx = useStudioStore((s) => s.selectedRoundIdx);
  const replayCurrentTick = useStudioStore((s) => s.replayCurrentTick);
  const setReplayCurrentTick = useStudioStore((s) => s.setReplayCurrentTick);
  const importCustomDemo = useStudioStore((s) => s.importCustomDemo);
  const setParseProgress = useStudioStore((s) => s.setParseProgress);
  const parseProgress = useStudioStore((s) => s.parseProgress);

  const strats = useStudioStore((s) => s.strats);
  const activeStratId = useStudioStore((s) => s.activeStratId);
  const stratCurrentTime = useStudioStore((s) => s.stratCurrentTime);
  const setStratCurrentTime = useStudioStore((s) => s.setStratCurrentTime);
  const addOrActivateStrat = useStudioStore((s) => s.addOrActivateStrat);
  const theme = useStudioStore((s) => s.theme);
  const prevThemeRef = useRef(theme);

  const leftPanelOpen = useStudioStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useStudioStore((s) => s.rightPanelOpen);
  const seekStrat = useCallback((t: number) => canvasHandleRef.current?.seekStratTime(t), []);
  const setLeftPanelOpen = useStudioStore((s) => s.setLeftPanelOpen);
  const setRightPanelOpen = useStudioStore((s) => s.setRightPanelOpen);
  const stratViewMode = useStudioStore((s) => s.stratViewMode);
  const followPlayerId = useStudioStore((s) => s.followPlayerId);
  const setFollowPlayerId = useStudioStore((s) => s.setFollowPlayerId);
  const setIsRecordingVideo = useStudioStore((s) => s.setIsRecordingVideo);
  const { isPhone, isCompact, isTabletOrSmaller, isCoarsePointer } = useViewport();

  const toggleCtHudDrawer = useCallback(() => {
    const next = !leftPanelOpen;
    setLeftPanelOpen(next);
    if (next && isCompact) setRightPanelOpen(false);
  }, [leftPanelOpen, isCompact, setLeftPanelOpen, setRightPanelOpen]);

  const toggleTHudDrawer = useCallback(() => {
    const next = !rightPanelOpen;
    setRightPanelOpen(next);
    if (next && isCompact) setLeftPanelOpen(false);
  }, [rightPanelOpen, isCompact, setLeftPanelOpen, setRightPanelOpen]);


  const [unsaved, setUnsaved] = useState(false);
  useEffect(() => {
    const warn = () => setUnsaved(true);
    window.addEventListener('studio-board-unsaved', warn);
    return () => window.removeEventListener('studio-board-unsaved', warn);
  }, []);
  const [builder, setBuilder] = useState<'demo' | 'manual' | null>(() => {
    const start = new URLSearchParams(window.location.search).get('builder');
    return start === 'demo' || start === 'manual' ? start : null;
  });
  const [activeUtilityType, setActiveUtilityType] = useState<GrenadeType>('smoke');
  const [lightboxImg, setLightboxImg] = useState<{ url: string; title: string } | null>(null);

  const activeDemo = demos.find((d) => d.id === activeDemoId);
  const activeRound = activeDemo?.rounds[selectedRoundIdx];
  const activeStrat = strats.find((s) => s.id === activeStratId);

  // Initialize MkDocs Bridge & hydrate persisted uploaded demos from IndexedDB
  useEffect(() => {
    void useStudioStore.getState().hydrateCustomDemos();
    return initMkDocsBridge();
  }, []);

  // Smooth Studio theme transition when light <-> dark flips (without touching <canvas>)
  useEffect(() => {
    if (prevThemeRef.current === theme) return;
    prevThemeRef.current = theme;
    const root = document.documentElement;
    root.classList.add('cs2-studio-theme-anim');
    const timer = window.setTimeout(() => {
      root.classList.remove('cs2-studio-theme-anim');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [theme]);

  const hudPlayers = useMemo(
    () => mode === 'replay' && activeDemo && activeRound
      ? interpolateRoundPlayers(activeDemo, activeRound, replayCurrentTick) : [],
    [mode, activeDemo, activeRound, replayCurrentTick]
  );

  // Compute K/A/D up to currentTick for OB TeamHud
  const { killsByPlayer, deathsByPlayer, assistsByPlayer } = useMemo(() => {
    const kMap = new Map<number, number>();
    const dMap = new Map<number, number>();
    const aMap = new Map<number, number>();
    if (!activeRound) return { killsByPlayer: kMap, deathsByPlayer: dMap, assistsByPlayer: aMap };
    for (const ev of activeRound.events) {
      if (ev.type === 'kill' && ev.tick <= replayCurrentTick) {
        if (ev.attackerId) kMap.set(ev.attackerId, (kMap.get(ev.attackerId) || 0) + 1);
        if (ev.victimId) dMap.set(ev.victimId, (dMap.get(ev.victimId) || 0) + 1);
        if (ev.assisterId) aMap.set(ev.assisterId, (aMap.get(ev.assisterId) || 0) + 1);
      }
    }
    return { killsByPlayer: kMap, deathsByPlayer: dMap, assistsByPlayer: aMap };
  }, [activeRound, replayCurrentTick]);

  // File importer (.dem via WASM Worker, .cstec.json(.gz), .strat.json)
  const handleImportFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const file = fileList[0];
      if (!file) return;
      const lower = file.name.toLowerCase();

      try {
        if (file.size > 600 * 1024 * 1024) {
          throw new Error('文件体积超过 600 MB 浏览器安全上限，建议使用 tools/convert-demo.mjs 离线转为 .cstec.json.gz');
        }
        if (lower.endsWith('.dem')) {
          setParseProgress({ active: true, percent: 1, stage: '读取 .dem 文件...' });
          const demo = await parseDemWithWorker(file, file.name, (percent, stage) => {
            setParseProgress({ active: true, percent, stage });
          });
          importCustomDemo(demo, file.name);
          setParseProgress({ active: false, percent: 100, stage: '' });
        } else if (lower.endsWith('.gz')) {
          setParseProgress({ active: true, percent: 50, stage: '解压轻量复盘...' });
          const buf = await file.arrayBuffer();
          const parsed = await readGzipJson<ReplayDemo>(buf);
          if (!parsed || !Array.isArray(parsed.rounds)) {
            throw new Error('压缩 JSON 结构无效，缺少 rounds 字段');
          }
          importCustomDemo(validateReplay(parsed), file.name);
          setParseProgress({ active: false, percent: 100, stage: '' });
        } else if (lower.endsWith('.json')) {
          const text = await file.text();
          const parsed = JSON.parse(text);
          if (parsed && Array.isArray(parsed.rounds)) {
            importCustomDemo(validateReplay(parsed), file.name);
          } else if (parsed && Array.isArray(parsed.actors)) {
            addOrActivateStrat(validateStratDocument(parsed));
          } else {
            throw new Error('无法识别的 JSON 格式（需 .cstec.json 或 .strat.json）');
          }
        } else {
          throw new Error(`不支持的文件扩展名 (${file.name})，请上传 .dem、.cstec.json(.gz) 或 .strat.json`);
        }
      } catch (err) {
        setParseProgress({
          active: true,
          percent: 0,
          stage: '解析失败',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [importCustomDemo, addOrActivateStrat, setParseProgress]
  );

  // Global keyboard shortcuts (silenced cleanly inside editable controls)
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      return Boolean(el.isContentEditable || el.closest('[contenteditable="true"]'));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || document.querySelector('dialog[open]')) return;
      if ((e.target as HTMLElement)?.closest('button') && e.code === 'Space') return;

      const s = useStudioStore.getState();
      const key = e.key.toLowerCase();

      if (s.mode === 'notes') {
        if (e.key === 'Escape' && s.shortcutsOpen) s.setShortcutsOpen(false);
        if (e.key === '?') s.setShortcutsOpen(!s.shortcutsOpen);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) s.setIsPlaying(!s.isPlaying);
        return;
      }

      if (e.key === 'Escape') {
        if (s.statsDrawerOpen) {
          s.setStatsDrawerOpen(false);
          return;
        }
        if (s.rulerActive) {
          s.setRulerActive(false);
          return;
        }
        if (s.shortcutsOpen) {
          s.setShortcutsOpen(false);
          return;
        }
        if (s.exportModalOpen) {
          s.setExportModalOpen(false);
          return;
        }
        if (s.mode === 'strat') {
          s.setStratTool('select');
          s.setSelectedLineupId(null);
          s.setSelectedIds([]);
        }
        return;
      }

      if (e.key === 'Tab' && s.mode === 'replay' && !(e.target as HTMLElement)?.closest('button,a,[tabindex]')) {
        e.preventDefault();
        s.setStatsDrawerOpen(!s.statsDrawerOpen);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && s.mode === 'strat') {
        if (key === 'z' || e.code === 'KeyZ') {
          e.preventDefault();
          if (e.shiftKey) s.redoStrat();
          else s.undoStrat();
          return;
        }
        if (key === 'y' || e.code === 'KeyY') {
          e.preventDefault();
          s.redoStrat();
          return;
        }
        if ((key === 'd' || e.code === 'KeyD') && s.stratViewMode === 'edit') {
          e.preventDefault();
          s.duplicateSelected();
          return;
        }
        if ((key === 'c' || e.code === 'KeyC') && s.stratViewMode === 'edit') {
          if (s.copySelectedTimelineClips()) e.preventDefault();
          return;
        }
        if ((key === 'x' || e.code === 'KeyX') && s.stratViewMode === 'edit') {
          if (s.cutSelectedTimelineClips(true)) e.preventDefault();
          return;
        }
        if ((key === 'v' || e.code === 'KeyV') && s.stratViewMode === 'edit') {
          if (s.pasteTimelineClipsAtPlayhead(s.selectedActorId)) e.preventDefault();
          return;
        }
        if ((key === 'b' || e.code === 'KeyB') && s.stratViewMode === 'edit') {
          e.preventDefault();
          s.splitAtPlayhead();
          return;
        }
      }

      if (e.key === '`' || e.code === 'Backquote') {
        e.preventDefault();
        useWorkspaceLayoutStore.getState().toggleMaximizePanel('canvas');
        return;
      }

      if (e.shiftKey && (e.key === 'Delete' || e.key === 'Backspace') && s.mode === 'strat' && s.stratViewMode === 'edit') {
        e.preventDefault();
        s.rippleDeleteSelectedTimelineClips();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.mode === 'strat' && s.stratViewMode === 'edit') {
        e.preventDefault();
        s.batchDeleteSelected();
        return;
      }

      if (key === 'r' || (e.key === '0' && s.mode === 'strat')) {
        canvasHandleRef.current?.resetCamera();
      } else if (key === 'm') {
        s.setMapStyle(s.mapStyle === 'official' ? 'vector' : 'official');
      } else if (key === 'g') {
        s.setRulerActive(!s.rulerActive);
      } else if (key === 'l') {
        s.cycleFloorMode();
      } else if (key === 'c') {
        s.cycleCalloutLang();
      } else if (key === 'f') {
        s.toggleLayer('showFov');
      } else if (key === 'h') {
        s.cycleHeatmapMode();
      } else if (e.key === '?') {
        s.setShortcutsOpen(!s.shortcutsOpen);
      } else if (e.key === '[' && s.mode === 'replay') {
        s.selectRound(Math.max(0, s.selectedRoundIdx - 1));
      } else if (e.key === ']' && s.mode === 'replay' && activeDemo) {
        s.selectRound(Math.min(activeDemo.rounds.length - 1, s.selectedRoundIdx + 1));
      } else if ((e.key === '[' || e.key === ']') && s.mode === 'strat' && activeStrat?.phases.length) {
        const curIdx = activeStrat.phases.findIndex(
          (ph) => s.stratCurrentTime >= ph.start - 0.05 && s.stratCurrentTime <= ph.end + 0.05
        );
        const targetIdx =
          e.key === '['
            ? Math.max(0, (curIdx > 0 ? curIdx : 1) - 1)
            : Math.min(activeStrat.phases.length - 1, (curIdx >= 0 ? curIdx : 0) + 1);
        canvasHandleRef.current?.seekStratTime(activeStrat.phases[targetIdx].start);
      } else if ((e.key === ',' || e.key === '.') && s.mode === 'strat' && activeStrat) {
        const dir = e.key === '.' ? 1 : -1;
        const next = Math.min(activeStrat.duration, Math.max(0, s.stratCurrentTime + dir * 0.5));
        canvasHandleRef.current?.seekStratTime(Math.round(next * 10) / 10);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        if (s.mode === 'replay' && activeDemo && activeRound) {
          const delta = Math.round(activeDemo.meta.tickRate * (e.shiftKey ? 0.25 : 3)) * dir;
          const next = Math.min(
            activeRound.endTick,
            Math.max(activeRound.startTick, s.replayCurrentTick + delta)
          );
          canvasHandleRef.current?.seekReplayTick(next);
        } else if (s.mode === 'strat' && activeStrat) {
          const delta = (e.shiftKey ? 0.2 : 1) * dir;
          const next = Math.min(activeStrat.duration, Math.max(0, s.stratCurrentTime + delta));
          canvasHandleRef.current?.seekStratTime(Math.round(next * 10) / 10);
        }
      } else if (s.mode === 'replay') {
        if (key === 'v') s.setMapStyle(s.mapStyle === 'official' ? 'vector' : 'official');
        else if (key === 't') s.toggleLayer('showTrails');
        else if (key === 'u') s.toggleLayer('showUtilities');
        else if (/^[0-9]$/.test(e.key)) {
          const num = Number(e.key);
          const pid = num === 0 ? 10 : num;
          s.setFollowPlayerId(s.followPlayerId === pid ? null : pid);
        }
      } else if (s.mode === 'strat' && s.stratViewMode === 'edit') {
        if (key === 'v') s.setStratTool('select');
        else if (key === 'w') s.setStratTool('waypoint');
        else if (key === 'u') s.setStratTool('lineup');
        else if (key === 'a') s.setStratTool('arrow');
        else if (key === 'd') s.setStratTool('dashed');
        else if (key === 'p') s.setStratTool('pen');
        else if (key === 'z') s.setStratTool('zone');
        else if (key === 't') s.setStratTool('text');
        else if (key === 'e') s.setStratTool('eraser');
        else if (key === 'b') s.setTimelineTool(s.timelineTool === 'razor' ? 'select' : 'razor');
        else if (key === 's') s.splitAtPlayhead();
        else if (e.key === '1') {
          setActiveUtilityType('smoke');
          s.setStratTool('utility');
        } else if (e.key === '2') {
          setActiveUtilityType('molotov');
          s.setStratTool('utility');
        } else if (e.key === '3') {
          setActiveUtilityType('flash');
          s.setStratTool('utility');
        } else if (e.key === '4') {
          setActiveUtilityType('he');
          s.setStratTool('utility');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDemo, activeRound, activeStrat]);

  const handleSnapshotPng = () => {
    const el = canvasHandleRef.current?.getCanvasElement();
    if (el) recorderRef.current.snapshotPng(el, `${activeStrat?.id || 'cs2-tactics'}.png`);
  };

  const handleToggleRecordWebm = () => {
    const rec = recorderRef.current;
    if (rec.isRecording) {
      rec.stop();
      setIsRecordingVideo(false);
      return;
    }
    const el = canvasHandleRef.current?.getCanvasElement();
    if (!el) return;
    const started = rec.startWebm(el, (blob) => {
      setIsRecordingVideo(false);
      downloadBlob(blob, `${activeStrat?.id || 'cs2-strat'}.webm`);
    });
    if (started) {
      setIsRecordingVideo(true);
      if (mode === 'strat') {
        canvasHandleRef.current?.seekStratTime(0);
        useStudioStore.getState().setIsPlaying(true);
      }
    }
  };

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col">
      <TopBar onImportFiles={handleImportFiles} onNewBoard={setBuilder} />
      {builder && <Suspense fallback={null}>
        <BoardBuilder initial={builder} onClose={() => setBuilder(null)} />
      </Suspense>}

      {unsaved && <div role="alert" className="flex items-center justify-center text-xs gap-3 text-black bg-amber-300 px-3 py-2">
        {useStudioStore.getState().lang === 'en' ? 'Board storage full or unavailable. Export JSON before leaving.' :
          '浏览器空间不足或禁止保存。请在离开前导出战术板 JSON。'}
        <button type="button" aria-label="Close" onClick={() => setUnsaved(false)}><X size={15}/></button>
      </div>}
      {/* Main Workspace */}
      {/* Tiptap tears down its editor when effects disconnect. Keep the same document,
          selection and undo stack alive across workspace switches after the first visit. */}
      {(notesVisited || mode === 'notes') && <div className="flex-1 min-h-0 min-w-0" style={{ display: mode === 'notes' ? 'flex' : 'none' }}>
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]">
              Loading Notes Studio...
            </div>
          }
        >
          <NotesStudio onDirty={setDirtyNote} />
        </Suspense>
      </div>}
      {mode !== 'notes' && (() => {
        const isReviewBoard = mode === 'strat' && Boolean(activeStrat?.review);
        const touchLayout =
          mode === 'strat' &&
          stratViewMode === 'edit' &&
          !isReviewBoard &&
          (isCompact || activePresetId === 'touch_tablet' || (isCoarsePointer && isTabletOrSmaller));
        const desktopDock = !isTabletOrSmaller && activePresetId !== 'touch_tablet';
        const showTouchInspectorSheet = touchLayout && rightPanelOpen && Boolean(activeStrat);
        const showTouchBinSheet = touchLayout && binOpen && !showTouchInspectorSheet;
        const canShowTools = leftPanelOpen && ((mode === 'replay' && Boolean(activeDemo)) || (mode === 'strat' && stratViewMode === 'edit'));
        const canShowBin = binOpen && mode === 'strat' && stratViewMode === 'edit';
        const canShowInspector =
          rightPanelOpen &&
          ((mode === 'replay' && Boolean(activeDemo)) ||
            (mode === 'strat' && (Boolean(activeStrat?.review) || (stratViewMode === 'edit' && Boolean(activeStrat)))));
        const canShowTimeline =
          (mode === 'replay' && Boolean(activeDemo && activeRound)) ||
          (mode === 'strat' && Boolean(activeStrat));

        const panelTitle = (pid: WorkspacePanelId) => {
          if (pid === 'tools') return mode === 'replay' ? 'CT' : '工具';
          if (pid === 'bin') return '素材箱';
          if (pid === 'inspector') return mode === 'replay' ? 'T' : activeStrat?.review ? '讲解' : '属性';
          return '时间轴';
        };

        const closePanel = (pid: WorkspacePanelId) => {
          if (pid === 'tools') setLeftPanelOpen(false);
          else if (pid === 'bin') setBinOpen(false);
          else if (pid === 'inspector') setRightPanelOpen(false);
          else useWorkspaceLayoutStore.getState().setTimelineExpanded(false);
        };

        const renderPanelContent = (pid: WorkspacePanelId, widthOverride?: number) => {
          if (pid === 'tools') {
            if (mode === 'replay' && activeDemo) {
              return (
                <TeamHud
                  side="CT"
                  players={hudPlayers}
                  teamName={activeDemo.meta.teams.ct}
                  killsByPlayer={killsByPlayer}
                  deathsByPlayer={deathsByPlayer}
                  assistsByPlayer={assistsByPlayer}
                />
              );
            }
            if (mode === 'strat' && stratViewMode === 'edit') {
              return (
                <StratToolbar
                  activeUtilityType={activeUtilityType}
                  setActiveUtilityType={setActiveUtilityType}
                  onSnapshotPng={handleSnapshotPng}
                  onToggleRecordWebm={handleToggleRecordWebm}
                  panelWidth={widthOverride}
                />
              );
            }
            return null;
          }
          if (pid === 'bin') {
            return <StratDirectorBin />;
          }
          if (pid === 'inspector') {
            if (mode === 'replay' && activeDemo) {
              return (
                <TeamHud
                  side="T"
                  players={hudPlayers}
                  teamName={activeDemo.meta.teams.t}
                  killsByPlayer={killsByPlayer}
                  deathsByPlayer={deathsByPlayer}
                  assistsByPlayer={assistsByPlayer}
                />
              );
            }
            if (mode === 'strat' && activeStrat?.review) {
              return <ReviewDesk key={activeStrat.id} doc={activeStrat} time={stratCurrentTime} seek={seekStrat} />;
            }
            if (mode === 'strat' && stratViewMode === 'edit' && activeStrat) {
              return (
                <StratInspector
                  strat={activeStrat}
                  onZoomImage={(url, title) => setLightboxImg({ url, title })}
                />
              );
            }
            return null;
          }
          if (mode === 'replay' && activeDemo && activeRound) {
            return (
              <ReplayTimeline
                onMakeReview={() => setBuilder('demo')}
                demo={activeDemo}
                round={activeRound}
                currentTick={replayCurrentTick}
                onSeekTick={(tick) => canvasHandleRef.current?.seekReplayTick(tick)}
              />
            );
          }
          if (mode === 'strat' && activeStrat) {
            return (
              <StratTimeline
                strat={activeStrat}
                currentTime={stratCurrentTime}
                onSeekTime={seekStrat}
                panelHeight={
                  maximizedPanel === 'timeline'
                    ? typeof window !== 'undefined'
                      ? window.innerHeight - 120
                      : 500
                    : panels.timeline.size
                }
              />
            );
          }
          return null;
        };

        const timelineIsAutoHeight =
          mode === 'replay' ||
          !timelineExpanded ||
          stratViewMode === 'present' ||
          Boolean(activeStrat?.review);

        const renderDockedTimeline = (edge: 'top' | 'bottom') => {
          if (!canShowTimeline || maximizedPanel === 'canvas') return null;
          const isMax = maximizedPanel === 'timeline';
          return (
            <>
              {edge === 'bottom' && !timelineIsAutoHeight && !isMax && (
                <PanelResizeHandle
                  axis="horizontal"
                  invert
                  testId="resize-handle-timeline"
                  onDelta={(dy) => setPanelSize('timeline', useWorkspaceLayoutStore.getState().panels.timeline.size + dy)}
                  onReset={() => resetPanelSize('timeline')}
                  className="border-t border-[var(--border-default)]"
                />
              )}
              <div
                data-testid="dock-panel-timeline"
                className={`shrink-0 flex flex-col min-h-0 overflow-hidden ${
                  edge === 'top' ? 'border-b' : timelineIsAutoHeight ? 'border-t' : ''
                } ${isMax ? 'flex-1 h-full' : ''}`}
                style={{
                  borderColor: 'var(--border-default)',
                  backgroundColor: 'var(--bg-panel)',
                  ...(!isMax && !timelineIsAutoHeight
                    ? { height: panels.timeline.size, maxHeight: '62dvh' }
                    : {}),
                }}
              >
                {desktopDock && !activeStrat?.review && stratViewMode !== 'present' && (
                  <AdobePanelHeader
                    panelId="timeline"
                    title={panelTitle('timeline')}
                    testId="panel-header-timeline"
                  />
                )}
                <div className="flex-1 min-h-0 flex">{renderPanelContent('timeline')}</div>
              </div>
              {edge === 'top' && !timelineIsAutoHeight && !isMax && (
                <PanelResizeHandle
                  axis="horizontal"
                  testId="resize-handle-timeline"
                  onDelta={(dy) => setPanelSize('timeline', useWorkspaceLayoutStore.getState().panels.timeline.size + dy)}
                  onReset={() => resetPanelSize('timeline')}
                  className="border-b border-[var(--border-default)]"
                />
              )}
            </>
          );
        };

        const activeSidePanels: WorkspacePanelId[] = [];
        if (canShowTools) activeSidePanels.push('tools');
        if (canShowBin) activeSidePanels.push('bin');
        if (canShowInspector) activeSidePanels.push('inspector');

        const leftPanels = desktopDock && maximizedPanel === null ? activeSidePanels.filter((id) => panels[id].dock === 'left') : [];
        const rightPanels = desktopDock && maximizedPanel === null ? activeSidePanels.filter((id) => panels[id].dock === 'right') : [];
        const floatingPanels = desktopDock && maximizedPanel === null
          ? ([...activeSidePanels, ...(canShowTimeline ? (['timeline'] as WorkspacePanelId[]) : [])]).filter((id) => panels[id].dock === 'float')
          : [];

        const renderSideDock = (pid: WorkspacePanelId, edge: 'left' | 'right') => {
          const w = panels[pid].size;
          return (
            <div key={pid} className="flex shrink-0 min-h-0">
              {edge === 'right' && (
                <PanelResizeHandle
                  axis="vertical"
                  invert
                  testId={`resize-handle-${pid}`}
                  onDelta={(dx) => setPanelSize(pid, useWorkspaceLayoutStore.getState().panels[pid].size + dx)}
                  onReset={() => resetPanelSize(pid)}
                  className="border-l border-[var(--border-default)]"
                />
              )}
              <div
                data-testid={`dock-panel-${pid}`}
                className={`shrink-0 flex flex-col min-h-0 overflow-hidden ${
                  edge === 'left' ? 'border-r' : ''
                }`}
                style={{
                  width: w,
                  borderColor: 'var(--border-default)',
                  backgroundColor: 'var(--bg-panel)',
                }}
              >
                <AdobePanelHeader
                  panelId={pid}
                  title={panelTitle(pid)}
                  compact={w < 92}
                  onClose={() => closePanel(pid)}
                />
                <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
                  {renderPanelContent(pid, w)}
                </div>
              </div>
              {edge === 'left' && (
                <PanelResizeHandle
                  axis="vertical"
                  testId={`resize-handle-${pid}`}
                  onDelta={(dx) => setPanelSize(pid, useWorkspaceLayoutStore.getState().panels[pid].size + dx)}
                  onReset={() => resetPanelSize(pid)}
                />
              )}
            </div>
          );
        };

        // Maximized single-panel override on desktop
        if (desktopDock && maximizedPanel && maximizedPanel !== 'canvas') {
          return (
            <div ref={workspaceBoundsRef} className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
              <AdobePanelHeader
                panelId={maximizedPanel}
                title={panelTitle(maximizedPanel)}
                onClose={() => useWorkspaceLayoutStore.getState().setMaximizedPanel(null)}
              />
              <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
                {renderPanelContent(maximizedPanel)}
              </div>
            </div>
          );
        }

        return (
          <div ref={workspaceBoundsRef} className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
            {desktopDock && panels.timeline.dock === 'top' && renderDockedTimeline('top')}

            <div className={'flex-1 min-h-0 flex overflow-hidden relative' + (mode === 'strat' && activeStrat?.review ? ' review-layout' : '')}>
              {/* Drawer Backdrop on Compact / Tablet (skip in touchLayout so top radar stays interactive above half-screen sheets) */}
              {isTabletOrSmaller &&
                !touchLayout &&
                ((leftPanelOpen && mode === 'replay') ||
                  (rightPanelOpen && (mode === 'replay' || (mode === 'strat' && stratViewMode === 'edit')))) && (
                  <div
                    className="absolute inset-0 z-30 bg-black/45"
                    onClick={() => {
                      setLeftPanelOpen(false);
                      setRightPanelOpen(false);
                    }}
                  />
                )}

              {/* Desktop Left Docked Panels */}
              {desktopDock && leftPanels.map((pid) => renderSideDock(pid, 'left'))}

              {/* Mobile / Tablet Left Drawers */}
              {!desktopDock && leftPanelOpen && mode === 'replay' && activeDemo && (
                <TeamHud
                  side="CT"
                  players={hudPlayers}
                  teamName={activeDemo.meta.teams.ct}
                  killsByPlayer={killsByPlayer}
                  deathsByPlayer={deathsByPlayer}
                  assistsByPlayer={assistsByPlayer}
                  isOverlay
                  onClose={() => setLeftPanelOpen(false)}
                />
              )}
              {!desktopDock && !touchLayout && leftPanelOpen && mode === 'strat' && stratViewMode === 'edit' && (
                <div className={isPhone ? '' : 'w-[var(--rail-w)] shrink-0 flex border-r border-[var(--border-default)]'}>
                  <StratToolbar
                    activeUtilityType={activeUtilityType}
                    setActiveUtilityType={setActiveUtilityType}
                    onSnapshotPng={handleSnapshotPng}
                    onToggleRecordWebm={handleToggleRecordWebm}
                    isOverlay={isPhone}
                    onClose={() => setLeftPanelOpen(false)}
                  />
                </div>
              )}

              {/* Center Tactical Viewport */}
              <div className="flex-1 min-w-0 min-h-0 flex relative overflow-hidden">
                <TacticalCanvas
                  ref={canvasHandleRef}
                  activeDemo={activeDemo}
                  activeRound={activeRound}
                  activeStrat={activeStrat}
                  activeUtilityType={activeUtilityType}
                  onUpdateUtilityType={setActiveUtilityType}
                  onReplayTickUi={setReplayCurrentTick}
                  onStratTimeUi={setStratCurrentTime}
                  onDropFiles={handleImportFiles}
                  onOpenLineupLightbox={(url, title) => setLightboxImg({ url, title })}
                />

                {/* Top-Center Broadcast OB HUD (Replay Mode — Draggable!) */}
                {mode === 'replay' && activeDemo && activeRound && (
                  <DraggableHudWidget
                    id="broadcastHud"
                    gripPosition="left"
                    className="absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none"
                  >
                    <ReplayBroadcastHud
                      demo={activeDemo}
                      round={activeRound}
                      currentTick={replayCurrentTick}
                      players={hudPlayers}
                      followPlayerId={followPlayerId}
                      onClearFollow={() => setFollowPlayerId(null)}
                      onToggleCtHud={toggleCtHudDrawer}
                      onToggleTHud={toggleTHudDrawer}
                    />
                  </DraggableHudWidget>
                )}

                {/* Top-Right Killfeed Overlay (Replay Mode — Draggable!) */}
                {mode === 'replay' && activeDemo && activeRound && (
                  <DraggableHudWidget
                    id="killfeed"
                    gripPosition="left"
                    className="absolute top-12 sm:top-3 right-2 sm:right-3 z-10"
                  >
                    <Killfeed
                      demo={activeDemo}
                      events={activeRound.events}
                      currentTick={replayCurrentTick}
                      onSelectKill={(targetTick, killerId) => {
                        canvasHandleRef.current?.seekReplayTick(targetTick);
                        if (killerId) setFollowPlayerId(killerId);
                      }}
                    />
                  </DraggableHudWidget>
                )}

                {mode === 'strat' && activeStrat && (activeStrat.review || isLegacyRound(activeStrat) ||
                  (stratViewMode === 'edit' && (!activeStrat.actors.length || activeStrat.practice))) && (
                  <BoardActions key={activeStrat.id} doc={activeStrat} time={stratCurrentTime} />
                )}
                {/* Top-Left Compact Status Pill (hidden in Strat Edit where Director Stage Bar takes top center) */}
                {(mode === 'replay' || (activeStrat && stratViewMode === 'present' && !activeStrat.review && !isLegacyRound(activeStrat)
                  && !activeStrat.practice && !!activeStrat.actors.length)) && (
                  <DraggableHudWidget
                    id="statusPill"
                    gripPosition="left"
                    className="hidden sm:block absolute top-3 left-3 z-10 pointer-events-none"
                  >
                    <div
                      className="flex px-2.5 py-1 rounded border font-mono-num text-[11px] items-center gap-2"
                      style={{
                        backgroundColor: 'rgba(11, 14, 19, 0.84)',
                        borderColor: 'var(--border-default)',
                        color: '#CBD5E1',
                      }}
                    >
                      {mode === 'replay' && activeDemo && activeRound ? (
                        <>
                          <span className="font-bold text-white">R{activeRound.number}</span>
                          <span className="text-slate-400">·</span>
                          <span style={{ color: activeRound.winner === 'CT' ? '#4DA6FF' : '#F0B232' }}>
                            {activeRound.winner} WIN
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="font-bold text-[#F0B232]">STRAT</span>
                          <span className="text-slate-400">·</span>
                          <span>{activeStrat?.title}</span>
                        </>
                      )}
                    </div>
                  </DraggableHudWidget>
                )}
              </div>

              {/* Desktop Right Docked Panels */}
              {desktopDock && rightPanels.map((pid) => renderSideDock(pid, 'right'))}

              {/* Mobile / Tablet Right Drawers */}
              {!desktopDock && rightPanelOpen && mode === 'strat' && activeStrat?.review && (
                <ReviewDesk key={activeStrat.id} doc={activeStrat} time={stratCurrentTime} seek={seekStrat} />
              )}
              {!desktopDock && rightPanelOpen && mode === 'replay' && activeDemo && (
                <TeamHud
                  side="T"
                  players={hudPlayers}
                  teamName={activeDemo.meta.teams.t}
                  killsByPlayer={killsByPlayer}
                  deathsByPlayer={deathsByPlayer}
                  assistsByPlayer={assistsByPlayer}
                  isOverlay
                  onClose={() => setRightPanelOpen(false)}
                />
              )}
              {!desktopDock && !touchLayout && rightPanelOpen && mode === 'strat' && stratViewMode === 'edit' && activeStrat && (
                <StratInspector
                  strat={activeStrat}
                  onZoomImage={(url, title) => setLightboxImg({ url, title })}
                  isOverlay
                  onClose={() => setRightPanelOpen(false)}
                />
              )}

              {/* Floating Adobe Panel Windows */}
              {desktopDock &&
                floatingPanels.map((pid) => (
                  <FloatingPanelWindow
                    key={pid}
                    panelId={pid}
                    title={panelTitle(pid)}
                    boundsRef={workspaceBoundsRef}
                    onClose={() => closePanel(pid)}
                  >
                    {renderPanelContent(pid, panels[pid].floatRect.w)}
                  </FloatingPanelWindow>
                ))}

              <WorkspaceDropZoneOverlay />
            </div>

            {/* Touch Thumb Tool Dock (Strat Edit on compact / touch_tablet preset) */}
            {touchLayout && (
              <TouchStratDock
                activeUtilityType={activeUtilityType}
                setActiveUtilityType={setActiveUtilityType}
              />
            )}

            {/* Bottom Timeline Dock (or mobile fixed timeline) */}
            {desktopDock
              ? panels.timeline.dock === 'bottom' && renderDockedTimeline('bottom')
              : canShowTimeline && (
                  <div
                    className={`shrink-0 border-t flex flex-col min-h-0 ${
                      !timelineIsAutoHeight ? (touchLayout ? 'max-h-[38dvh]' : 'max-h-[42dvh]') : ''
                    }`}
                    style={{
                      borderColor: 'var(--border-default)',
                      backgroundColor: 'var(--bg-panel)',
                      ...(touchLayout && !timelineIsAutoHeight ? { height: panels.timeline.size } : {}),
                    }}
                  >
                    {renderPanelContent('timeline')}
                  </div>
                )}

            {/* Touch Studio Half-Screen Bottom Sheets (docked across bottom workspace so full radar map stays visible above) */}
            {(showTouchInspectorSheet || showTouchBinSheet) && (
              <div
                data-testid={showTouchInspectorSheet ? 'touch-sheet-inspector' : 'touch-sheet-bin'}
                className="absolute inset-x-0 bottom-0 h-[50dvh] z-40 rounded-t-xl border-t shadow-2xl flex flex-col overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <div
                  className="shrink-0 h-8 px-3 border-b flex items-center justify-between"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-default)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-1 rounded-full bg-[var(--border-strong)]" />
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {showTouchInspectorSheet ? '属性与装备' : '素材箱'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (showTouchInspectorSheet) setRightPanelOpen(false);
                      else setBinOpen(false);
                    }}
                    className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                    aria-label="关闭抽屉"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 min-h-0 flex overflow-hidden">
                  {showTouchInspectorSheet && activeStrat ? (
                    <StratInspector
                      strat={activeStrat}
                      onZoomImage={(url, title) => setLightboxImg({ url, title })}
                    />
                  ) : (
                    <StratDirectorBin />
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Worker Parse Progress Modal */}
      {parseProgress.active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            className="w-full max-w-sm rounded border p-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold">
                {parseProgress.error ? 'Demo 解析失败' : '正在客户端解析 .dem'}
              </span>
              {parseProgress.error && (
                <button
                  onClick={() => setParseProgress({ active: false, percent: 0, stage: '' })}
                  className="p-1 rounded hover:bg-[var(--bg-hover)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {parseProgress.error ? (
              <div className="flex flex-col gap-3">
                <p className="text-xs text-[var(--danger)] leading-relaxed">{parseProgress.error}</p>
                <button
                  onClick={() => setParseProgress({ active: false, percent: 0, stage: '' })}
                  className="h-7 px-3 rounded bg-[var(--bg-elevated)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-xs font-semibold self-end"
                >
                  关闭并返回工作台
                </button>
              </div>
            ) : (
              <>
                <div className="text-xs text-[var(--text-secondary)] mb-2">
                  {parseProgress.stage}
                </div>
                <div className="h-2 rounded-full overflow-hidden bg-[var(--bg-elevated)]">
                  <div
                    className="h-full bg-[#3B82F6] transition-all duration-150"
                    style={{ width: `${parseProgress.percent}%` }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Aiming Reference Image Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setLightboxImg(null)}
        >
          <div className="max-w-4xl max-h-[90vh] flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-white text-sm font-semibold">
              <span>{lightboxImg.title}</span>
              <button onClick={() => setLightboxImg(null)} className="p-1 hover:bg-white/10 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={lightboxImg.url}
              alt={lightboxImg.title}
              className="max-h-[82vh] rounded border border-slate-700 object-contain"
            />
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        <ShortcutsModal />
        <ExportModal />
        {statsOpen && <MatchStatsDrawer demo={activeDemo} />}
      </Suspense>
    </div>
  );
}

export default App;
