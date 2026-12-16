import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { initMkDocsBridge } from './bridge/mkdocsBridge';
import { useViewport } from './hooks/useViewport';
import { Killfeed } from './components/Killfeed';
import { MatchStatsDrawer } from './components/MatchStatsDrawer';
import { ExportModal, ShortcutsModal } from './components/Modals';
import { NotesStudio } from './components/NotesStudio';
import { ReplayBroadcastHud } from './components/ReplayBroadcastHud';
import { ReplayTimeline } from './components/ReplayTimeline';
import { StratInspector } from './components/StratInspector';
import { StratTimeline } from './components/StratTimeline';
import { StratToolbar } from './components/StratToolbar';
import { TacticalCanvas, type TacticalCanvasHandle } from './components/TacticalCanvas';
import { TeamHud } from './components/TeamHud';
import { TopBar } from './components/TopBar';
import { CanvasRecorder, downloadBlob } from './engine/Recorder';
import { interpolateRoundPlayers, type InterpolatedPlayer } from './engine/ReplayRenderer';
import { useStudioStore } from './store/useStudioStore';
import type { GrenadeType, ReplayDemo } from './types/replay';
import type { StratDocument } from './types/strat';
import {
  fetchDemoAsset,
  parseDemWithWorker,
  readGzipJson,
} from './utils/demoLoader';

export function App() {
  const canvasHandleRef = useRef<TacticalCanvasHandle>(null);
  const recorderRef = useRef(new CanvasRecorder());

  const mode = useStudioStore((s) => s.mode);
  const demos = useStudioStore((s) => s.demos);
  const activeDemoId = useStudioStore((s) => s.activeDemoId);
  const selectedRoundIdx = useStudioStore((s) => s.selectedRoundIdx);
  const replayCurrentTick = useStudioStore((s) => s.replayCurrentTick);
  const setReplayCurrentTick = useStudioStore((s) => s.setReplayCurrentTick);
  const addOrActivateDemo = useStudioStore((s) => s.addOrActivateDemo);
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
  const setLeftPanelOpen = useStudioStore((s) => s.setLeftPanelOpen);
  const setRightPanelOpen = useStudioStore((s) => s.setRightPanelOpen);
  const stratViewMode = useStudioStore((s) => s.stratViewMode);
  const followPlayerId = useStudioStore((s) => s.followPlayerId);
  const setFollowPlayerId = useStudioStore((s) => s.setFollowPlayerId);
  const setIsRecordingVideo = useStudioStore((s) => s.setIsRecordingVideo);
  const { isCompact, isTabletOrSmaller } = useViewport();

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

  const [hudPlayers, setHudPlayers] = useState<InterpolatedPlayer[]>([]);
  const [activeUtilityType, setActiveUtilityType] = useState<GrenadeType>('smoke');
  const [lightboxImg, setLightboxImg] = useState<{ url: string; title: string } | null>(null);

  const activeDemo = demos.find((d) => d.id === activeDemoId);
  const activeRound = activeDemo?.rounds[selectedRoundIdx];
  const activeStrat = strats.find((s) => s.id === activeStratId);

  // Initialize MkDocs Bridge + lazy-load real CS2 match fixtures (.cstec.json.gz)
  useEffect(() => {
    const cleanup = initMkDocsBridge();

    const staticDemos: { url: string; id: string; title: string }[] = [
      { url: './demos/real-match.cstec.json.gz', id: 'dust2-real-match', title: 'Dust2 实战复盘 (完美天梯 4 Rounds)' },
      { url: './demos/nuke-real.cstec.json.gz', id: 'nuke-real-match', title: 'Nuke 实战复盘 (上下层 6 Rounds)' },
      { url: './demos/mirage-real.cstec.json.gz', id: 'mirage-real-match', title: 'Mirage 实战复盘 (换边 5 Rounds)' },
      { url: './demos/inferno-real.cstec.json.gz', id: 'inferno-real-match', title: 'Inferno 实战复盘 (3 Rounds)' },
      { url: './demos/vertigo-real.cstec.json.gz', id: 'vertigo-real-match', title: 'Vertigo 实战复盘 (多层 4 Rounds)' },
      { url: './demos/train-real.cstec.json.gz', id: 'train-real-match', title: 'Train 实战复盘 (4 Rounds)' },
      { url: './demos/anubis-pro.cstec.json.gz', id: 'anubis-pro-match', title: 'Anubis 实战复盘 (Valve 4 Rounds)' },
      { url: './demos/ancient-real.cstec.json.gz', id: 'ancient-real-match', title: 'Ancient 实战复盘 (Valve 4 Rounds)' },
    ];

    for (const item of staticDemos) {
      fetchDemoAsset(item.url)
        .then((realDemo) => {
          realDemo.id = item.id;
          realDemo.title = item.title;
          useStudioStore.setState((s) => {
            if (s.demos.some((d) => d.id === realDemo.id)) return s;
            return { demos: [...s.demos, realDemo] };
          });
        })
        .catch(() => {
          // Optional static fixture absent
        });
    }

    return cleanup;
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

  // Update HUD players whenever round or seek tick changes
  useEffect(() => {
    if (mode === 'replay' && activeDemo && activeRound) {
      setHudPlayers(interpolateRoundPlayers(activeDemo, activeRound, replayCurrentTick));
    }
  }, [mode, activeDemo, activeRound, replayCurrentTick]);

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
          addOrActivateDemo(demo);
          setParseProgress({ active: false, percent: 100, stage: '' });
        } else if (lower.endsWith('.gz')) {
          setParseProgress({ active: true, percent: 50, stage: '解压轻量复盘...' });
          const buf = await file.arrayBuffer();
          const parsed = await readGzipJson<ReplayDemo>(buf);
          if (!parsed || !Array.isArray(parsed.rounds)) {
            throw new Error('压缩 JSON 结构无效，缺少 rounds 字段');
          }
          addOrActivateDemo(parsed);
          setParseProgress({ active: false, percent: 100, stage: '' });
        } else if (lower.endsWith('.json')) {
          const text = await file.text();
          const parsed = JSON.parse(text);
          if (parsed && Array.isArray(parsed.rounds)) {
            addOrActivateDemo(parsed as ReplayDemo);
          } else if (parsed && Array.isArray(parsed.actors)) {
            addOrActivateStrat(parsed as StratDocument);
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
    [addOrActivateDemo, addOrActivateStrat, setParseProgress]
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
      if (isEditableTarget(e.target)) return;

      const s = useStudioStore.getState();
      const key = e.key.toLowerCase();

      if (s.mode === 'notes') {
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

      if (e.key === 'Tab' && s.mode === 'replay') {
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
      }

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
      <TopBar onImportFiles={handleImportFiles} />

      {/* Main Workspace */}
      {mode === 'notes' ? (
        <NotesStudio />
      ) : (
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Drawer Backdrop on Compact / Tablet */}
        {isTabletOrSmaller &&
          ((leftPanelOpen && (mode === 'replay' || (mode === 'strat' && stratViewMode === 'edit'))) ||
            (rightPanelOpen && (mode === 'replay' || (mode === 'strat' && stratViewMode === 'edit')))) && (
            <div
              className="absolute inset-0 z-30 bg-black/45"
              onClick={() => {
                setLeftPanelOpen(false);
                setRightPanelOpen(false);
              }}
            />
          )}

        {/* Left Panel */}
        {leftPanelOpen && mode === 'replay' && activeDemo && (
          <TeamHud
            side="CT"
            players={hudPlayers}
            teamName={activeDemo.meta.teams.ct}
            killsByPlayer={killsByPlayer}
            deathsByPlayer={deathsByPlayer}
            assistsByPlayer={assistsByPlayer}
            isOverlay={isTabletOrSmaller}
            onClose={() => setLeftPanelOpen(false)}
          />
        )}
        {leftPanelOpen && mode === 'strat' && stratViewMode === 'edit' && (
          <StratToolbar
            activeUtilityType={activeUtilityType}
            setActiveUtilityType={setActiveUtilityType}
            onSnapshotPng={handleSnapshotPng}
            onToggleRecordWebm={handleToggleRecordWebm}
            isOverlay={isTabletOrSmaller}
            onClose={() => setLeftPanelOpen(false)}
          />
        )}

        {/* Center Tactical Viewport */}
        <div className="flex-1 min-w-0 flex relative overflow-hidden">
          <TacticalCanvas
            ref={canvasHandleRef}
            activeDemo={activeDemo}
            activeRound={activeRound}
            activeStrat={activeStrat}
            activeUtilityType={activeUtilityType}
            onPlayersSample={(players) => setHudPlayers(players)}
            onReplayTickUi={(t) => setReplayCurrentTick(t)}
            onStratTimeUi={(t) => setStratCurrentTime(t)}
            onDropFiles={handleImportFiles}
            onOpenLineupLightbox={(url, title) => setLightboxImg({ url, title })}
          />

          {/* Top-Center Broadcast OB HUD (Replay Mode — visible on all screen sizes, clickable CT/T HUD triggers) */}
          {mode === 'replay' && activeDemo && activeRound && (
            <div className="absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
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
            </div>
          )}

          {/* Top-Right Killfeed Overlay (Replay Mode) */}
          {mode === 'replay' && activeDemo && activeRound && (
            <div className="absolute top-12 sm:top-3 right-2 sm:right-3 z-10">
              <Killfeed
                demo={activeDemo}
                events={activeRound.events}
                currentTick={replayCurrentTick}
                onSelectKill={(targetTick, killerId) => {
                  canvasHandleRef.current?.seekReplayTick(targetTick);
                  if (killerId) setFollowPlayerId(killerId);
                }}
              />
            </div>
          )}

          {/* Top-Left Compact Status Pill (hidden on phones to prevent overlapping Broadcast HUD) */}
          <div
            className="hidden sm:flex absolute top-3 left-3 z-10 px-2.5 py-1 rounded border font-mono-num text-[11px] items-center gap-2 pointer-events-none"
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
        </div>

        {/* Right Panel */}
        {rightPanelOpen && mode === 'replay' && activeDemo && (
          <TeamHud
            side="T"
            players={hudPlayers}
            teamName={activeDemo.meta.teams.t}
            killsByPlayer={killsByPlayer}
            deathsByPlayer={deathsByPlayer}
            assistsByPlayer={assistsByPlayer}
            isOverlay={isTabletOrSmaller}
            onClose={() => setRightPanelOpen(false)}
          />
        )}
        {rightPanelOpen && mode === 'strat' && stratViewMode === 'edit' && activeStrat && (
          <StratInspector
            strat={activeStrat}
            onZoomImage={(url, title) => setLightboxImg({ url, title })}
            isOverlay={isTabletOrSmaller}
            onClose={() => setRightPanelOpen(false)}
          />
        )}
      </div>
      )}

      {/* Bottom Timeline */}
      {mode === 'replay' && activeDemo && activeRound && (
        <ReplayTimeline
          demo={activeDemo}
          round={activeRound}
          currentTick={replayCurrentTick}
          onSeekTick={(tick) => canvasHandleRef.current?.seekReplayTick(tick)}
        />
      )}
      {mode === 'strat' && activeStrat && (
        <StratTimeline
          strat={activeStrat}
          currentTime={stratCurrentTime}
          onSeekTime={(t) => canvasHandleRef.current?.seekStratTime(t)}
        />
      )}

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

      <ShortcutsModal />
      <ExportModal />
      <MatchStatsDrawer demo={activeDemo} />
    </div>
  );
}

export default App;
