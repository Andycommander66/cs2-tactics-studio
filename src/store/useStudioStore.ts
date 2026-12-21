import { create } from 'zustand';
import type {
  CalloutLang,
  HeatmapMode,
  MapId,
  MapRenderStyle,
  NukeFloorMode,
} from '../types/map';
import type { ReplayDemo } from '../types/replay';
import type { PendingNoteInsert } from '../types/notes';
import type { StudioLang } from '../i18n/studioI18n';
import type { StratDocument, StratLineup, StratTool } from '../types/strat';
import { MIRAGE_SHOWCASE_DEMO } from '../data/demos/mirageShowcase';
import { NUKE_SHOWCASE_DEMO } from '../data/demos/nukeShowcase';
import { MIRAGE_A_EXEC_STRAT } from '../data/strats/mirageAExec';
import { INFERNO_B_EXEC_STRAT } from '../data/strats/infernoBExec';
import { DUST2_FAST_B_STRAT } from '../data/strats/dust2FastBExec';
import { NUKE_OUTSIDE_SECRET_STRAT } from '../data/strats/nukeOutsideSecretSplit';
import { ANCIENT_A_EXEC_STRAT } from '../data/strats/ancientAExec';
import { ANUBIS_A_EXEC_STRAT } from '../data/strats/anubisAExec';
import { TRAIN_A_EXEC_STRAT } from '../data/strats/trainAExec';
import { OVERPASS_B_EXEC_STRAT } from '../data/strats/overpassBExec';
import { VERTIGO_A_EXEC_STRAT } from '../data/strats/vertigoAExec';
import { MAP_FORMATIONS } from '../data/formations';
import { STATIC_DEMO_CATALOG } from '../data/demoCatalog';
import { CS_MAPS } from '../data/maps';
import { fetchDemoAsset } from '../utils/demoLoader';
import {
  computePolylineMetrics,
  estimateRealisticMoveSec,
  findCorridorPathWorld,
} from '../engine/mapPathfinder';
import { rxToWorld } from '../data/demos/simBuilder';

export const BUILTIN_STRATS: StratDocument[] = [
  MIRAGE_A_EXEC_STRAT,
  INFERNO_B_EXEC_STRAT,
  DUST2_FAST_B_STRAT,
  NUKE_OUTSIDE_SECRET_STRAT,
  ANCIENT_A_EXEC_STRAT,
  ANUBIS_A_EXEC_STRAT,
  TRAIN_A_EXEC_STRAT,
  OVERPASS_B_EXEC_STRAT,
  VERTIGO_A_EXEC_STRAT,
];

export const BUILTIN_STRAT_IDS = new Set(BUILTIN_STRATS.map((s) => s.id));
const CUSTOM_STRATS_STORAGE_KEY = 'cs2_tactics_custom_strats_v1';

function loadInitialStrats(): StratDocument[] {
  if (typeof window === 'undefined' || !window.localStorage) return BUILTIN_STRATS;
  try {
    const raw = window.localStorage.getItem(CUSTOM_STRATS_STORAGE_KEY);
    if (!raw) return BUILTIN_STRATS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return BUILTIN_STRATS;
    const custom = parsed.filter(
      (s): s is StratDocument =>
        Boolean(s && s.version === 1 && typeof s.id === 'string' && !BUILTIN_STRAT_IDS.has(s.id) && Array.isArray(s.actors))
    );
    return [...BUILTIN_STRATS, ...custom];
  } catch {
    return BUILTIN_STRATS;
  }
}

// Multiple embedded editors share one library. Preserve other boards' newer edits.
function persistBoard(id: string, doc?: StratDocument): void {
  if (typeof window === 'undefined' || BUILTIN_STRAT_IDS.has(id)) return;
  try {
    const custom: StratDocument[] = JSON.parse(window.localStorage.getItem(CUSTOM_STRATS_STORAGE_KEY) || '[]');
    const index = custom.findIndex((s) => s.id === id);
    if (index >= 0) custom.splice(index, 1, ...(doc ? [doc] : []));
    else if (doc) custom.push(doc);
    else return;
    window.localStorage.setItem(CUSTOM_STRATS_STORAGE_KEY, JSON.stringify(custom));
  } catch {
    // Storage quota or private browsing restricted
  }
}

export type StudioMode = 'replay' | 'strat' | 'notes';
export type StratViewMode = 'edit' | 'present';
export type NotesViewMode = 'wysiwyg' | 'source' | 'split';
export type ThemeMode = 'dark' | 'light';

export interface ParseProgressState {
  active: boolean;
  percent: number;
  stage: string;
  error?: string;
}

interface StudioState {
  mode: StudioMode;
  theme: ThemeMode;
  lang: StudioLang;
  isEmbed: boolean;
  isFullscreen: boolean;
  mapId: MapId;
  mapStyle: MapRenderStyle;
  floorMode: NukeFloorMode;
  calloutLang: CalloutLang;

  // Render layer toggles
  showFov: boolean;
  showTrails: boolean;
  showHeatmap: boolean;
  heatmapMode: HeatmapMode;
  showUtilities: boolean;
  showNames: boolean;
  followPlayerId: number | null;
  rulerActive: boolean;
  autoNav: boolean;
  smoothPaths: boolean;

  // Panels & Modals
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  shortcutsOpen: boolean;
  exportModalOpen: boolean;
  statsDrawerOpen: boolean;

  // Replay state
  demos: ReplayDemo[];
  activeDemoId: string;
  selectedRoundIdx: number;
  isPlaying: boolean;
  autoNextRound: boolean;
  playbackSpeed: number;
  replayCurrentTick: number;
  parseProgress: ParseProgressState;

  // Strat state
  strats: StratDocument[];
  activeStratId: string;
  stratViewMode: StratViewMode;
  stratTool: StratTool;
  drawColor: string;
  selectedActorId: string | null;
  selectedLineupId: string | null;
  selectedIds: string[];
  loopPhaseId: string | null;
  stratCurrentTime: number;
  stratLoop: boolean;
  stratUndoStack: StratDocument[];
  stratRedoStack: StratDocument[];
  isRecordingVideo: boolean;

  // Notes state
  initialNoteSlug: string | null;
  initialNoteView: NotesViewMode;
  pendingNoteInsert: PendingNoteInsert | null;

  // Actions
  setMode: (mode: StudioMode) => void;
  setTheme: (theme: ThemeMode) => void;
  setLang: (lang: StudioLang) => void;
  setIsEmbed: (embed: boolean) => void;
  setIsFullscreen: (fs: boolean) => void;
  setMapId: (mapId: MapId) => void;
  setMapStyle: (style: MapRenderStyle) => void;
  setFloorMode: (mode: NukeFloorMode) => void;
  cycleFloorMode: () => void;
  cycleCalloutLang: () => void;
  cycleHeatmapMode: () => void;
  setHeatmapMode: (hm: HeatmapMode) => void;
  toggleLayer: (key: 'showFov' | 'showTrails' | 'showHeatmap' | 'showUtilities' | 'showNames') => void;
  setFollowPlayerId: (id: number | null) => void;
  setRulerActive: (active: boolean) => void;
  setAutoNav: (auto: boolean) => void;
  setSmoothPaths: (smooth: boolean) => void;
  setLeftPanelOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setStatsDrawerOpen: (open: boolean) => void;

  // Replay actions
  selectDemo: (demoId: string) => void | Promise<void>;
  addOrActivateDemo: (demo: ReplayDemo) => void;
  selectRound: (idx: number) => void;
  advanceToNextRound: () => boolean;
  setIsPlaying: (playing: boolean) => void;
  setAutoNextRound: (auto: boolean) => void;
  setPlaybackSpeed: (speed: number) => void;
  setReplayCurrentTick: (tick: number) => void;
  setParseProgress: (p: ParseProgressState) => void;

  // Strat actions
  selectStrat: (stratId: string) => void;
  addOrActivateStrat: (strat: StratDocument, persist?: boolean) => void;
  createNewStrat: (mapId?: MapId) => StratDocument;
  deleteCustomStrat: (stratId: string) => void;
  insertProLineup: (lineup: StratLineup, asAnimatedUtility?: boolean) => void;
  addStratActor: (side: 'CT' | 'T') => void;
  removeStratActor: (actorId: string) => void;
  recalibrateStratTimings: () => void;
  setStratViewMode: (mode: StratViewMode) => void;
  updateActiveStrat: (updater: (prev: StratDocument) => StratDocument, pushHistory?: boolean | "preview") => void;
  commitStratSnapshot: (beforeDoc: StratDocument) => void;
  applyFormation: (presetId: string) => void;
  batchDeleteSelected: () => void;
  duplicateSelected: () => void;
  undoStrat: () => void;
  redoStrat: () => void;
  setStratTool: (tool: StratTool) => void;
  setDrawColor: (color: string) => void;
  setSelectedActorId: (id: string | null) => void;
  setSelectedLineupId: (id: string | null) => void;
  setSelectedIds: (ids: string[]) => void;
  toggleSelectId: (id: string) => void;
  setLoopPhaseId: (id: string | null) => void;
  setStratCurrentTime: (t: number) => void;
  setStratLoop: (loop: boolean) => void;
  setIsRecordingVideo: (rec: boolean) => void;

  // Notes actions
  setInitialNoteSlug: (slug: string | null) => void;
  setInitialNoteView: (view: NotesViewMode) => void;
  setPendingNoteInsert: (insert: PendingNoteInsert | null) => void;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  mode: 'replay',
  theme: 'dark',
  lang:
    typeof window !== 'undefined' && window.localStorage?.getItem('cs2_studio_lang') === 'en'
      ? 'en'
      : 'zh',
  isEmbed: false,
  isFullscreen: false,
  mapId: 'de_mirage',
  mapStyle: 'official',
  floorMode: 'split',
  calloutLang: 'bilingual',

  showFov: true,
  showTrails: true,
  showHeatmap: false,
  heatmapMode: 'off',
  showUtilities: true,
  showNames: true,
  followPlayerId: null,
  rulerActive: false,
  autoNav: true,
  smoothPaths: true,

  leftPanelOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  rightPanelOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  shortcutsOpen: false,
  exportModalOpen: false,
  statsDrawerOpen: false,

  demos: [MIRAGE_SHOWCASE_DEMO, NUKE_SHOWCASE_DEMO],
  activeDemoId: MIRAGE_SHOWCASE_DEMO.id,
  selectedRoundIdx: 0,
  isPlaying: false,
  autoNextRound: true,
  playbackSpeed: 1,
  replayCurrentTick: MIRAGE_SHOWCASE_DEMO.rounds[0]?.freezeEndTick || 0,
  parseProgress: { active: false, percent: 0, stage: '' },

  strats: loadInitialStrats(),
  activeStratId: MIRAGE_A_EXEC_STRAT.id,
  stratViewMode: 'edit',
  stratTool: 'select',
  drawColor: '#F0B232',
  selectedActorId: MIRAGE_A_EXEC_STRAT.actors[0]?.id || null,
  selectedLineupId: null,
  selectedIds: MIRAGE_A_EXEC_STRAT.actors[0]?.id ? [MIRAGE_A_EXEC_STRAT.actors[0].id] : [],
  loopPhaseId: null,
  stratCurrentTime: 0,
  stratLoop: true,
  stratUndoStack: [],
  stratRedoStack: [],
  isRecordingVideo: false,

  initialNoteSlug: null,
  initialNoteView: 'wysiwyg',
  pendingNoteInsert: null,

  setMode: (mode) =>
    set((s) => {
      if (mode === 'notes') {
        return {
          mode,
          isPlaying: false,
          leftPanelOpen: typeof window !== 'undefined' ? window.innerWidth >= 820 : true,
        };
      }
      if (mode === 'replay') {
        const demo = s.demos.find((d) => d.id === s.activeDemoId);
        return {
          mode,
          isPlaying: false,
          mapId: demo ? demo.meta.map : s.mapId,
        };
      }
      const strat = s.strats.find((st) => st.id === s.activeStratId);
      return {
        mode,
        isPlaying: false,
        mapId: strat ? strat.map : s.mapId,
      };
    }),

  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
    set({ theme });
  },

  setLang: (lang) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('lang', lang === 'en' ? 'en' : 'zh-CN');
    }
    try {
      window.localStorage?.setItem('cs2_studio_lang', lang);
    } catch {
      // ignore
    }
    set({ lang });
  },

  setIsEmbed: (isEmbed) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-embed', isEmbed ? '1' : '0');
    }
    set((s) => ({
      isEmbed,
      leftPanelOpen: isEmbed ? s.mode === 'notes' && window.innerWidth >= 820 : window.innerWidth >= 1080,
      rightPanelOpen: isEmbed ? false : window.innerWidth >= 1080,
    }));
  },

  setIsFullscreen: (isFullscreen) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-fullscreen', isFullscreen ? '1' : '0');
    }
    set({ isFullscreen });
  },

  setMapId: (mapId) => set({ mapId, followPlayerId: null }),
  setMapStyle: (mapStyle) => set({ mapStyle }),
  setFloorMode: (floorMode) => set({ floorMode }),

  cycleFloorMode: () =>
    set((s) => {
      const order: NukeFloorMode[] = ['split', 'overlay', 'upper', 'lower'];
      const idx = order.indexOf(s.floorMode);
      return { floorMode: order[(idx + 1) % order.length] };
    }),

  cycleCalloutLang: () =>
    set((s) => {
      const order: CalloutLang[] = ['bilingual', 'en', 'zh', 'off'];
      const idx = order.indexOf(s.calloutLang);
      return { calloutLang: order[(idx + 1) % order.length] };
    }),

  cycleHeatmapMode: () =>
    set((s) => {
      const order: HeatmapMode[] = ['off', 'kills', 'positions', 'utility'];
      const next = order[(order.indexOf(s.heatmapMode) + 1) % order.length];
      return { heatmapMode: next, showHeatmap: next !== 'off' };
    }),
  setHeatmapMode: (heatmapMode) => set({ heatmapMode, showHeatmap: heatmapMode !== 'off' }),
  toggleLayer: (key) =>
    set((s) => {
      if (key === 'showHeatmap') {
        const order: HeatmapMode[] = ['off', 'kills', 'positions', 'utility'];
        const next = order[(order.indexOf(s.heatmapMode) + 1) % order.length];
        return { heatmapMode: next, showHeatmap: next !== 'off' };
      }
      return { [key]: !s[key] };
    }),
  setFollowPlayerId: (followPlayerId) => set({ followPlayerId }),
  setRulerActive: (rulerActive) => set({ rulerActive }),
  setAutoNav: (autoNav) => set({ autoNav }),
  setSmoothPaths: (smoothPaths) => set({ smoothPaths }),
  setLeftPanelOpen: (leftPanelOpen) => set({ leftPanelOpen }),
  setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  setExportModalOpen: (exportModalOpen) => set({ exportModalOpen }),
  setStatsDrawerOpen: (statsDrawerOpen) => set({ statsDrawerOpen }),

  selectDemo: async (demoId) => {
    const existing = get().demos.find((d) => d.id === demoId);
    if (existing) {
      const round = existing.rounds[0];
      set({
        mode: 'replay',
        activeDemoId: demoId,
        mapId: existing.meta.map,
        selectedRoundIdx: 0,
        isPlaying: false,
        followPlayerId: null,
        replayCurrentTick: round ? round.freezeEndTick : 0,
      });
      return;
    }

    const catalogItem = STATIC_DEMO_CATALOG.find((c) => c.id === demoId);
    if (!catalogItem) return;

    set({
      parseProgress: { active: true, percent: 35, stage: `正在加载 ${catalogItem.title}...` },
    });
    try {
      const realDemo = await fetchDemoAsset(catalogItem.url);
      realDemo.id = catalogItem.id;
      realDemo.title = catalogItem.title;
      get().addOrActivateDemo(realDemo);
      set({ parseProgress: { active: false, percent: 100, stage: '' } });
    } catch (err) {
      set({
        parseProgress: {
          active: true,
          percent: 0,
          stage: '加载内置复盘失败',
          error: err instanceof Error ? err.message : String(err),
        },
      });
    }
  },

  addOrActivateDemo: (demo) =>
    set((s) => {
      const exists = s.demos.some((d) => d.id === demo.id);
      const demos = exists
        ? s.demos.map((d) => (d.id === demo.id ? demo : d))
        : [...s.demos, demo];
      const round = demo.rounds[0];
      return {
        demos,
        mode: 'replay',
        activeDemoId: demo.id,
        mapId: demo.meta.map,
        selectedRoundIdx: 0,
        isPlaying: false,
        followPlayerId: null,
        replayCurrentTick: round ? round.freezeEndTick : 0,
      };
    }),

  selectRound: (idx) => {
    const s = get();
    const demo = s.demos.find((d) => d.id === s.activeDemoId);
    if (!demo || !demo.rounds[idx]) return;
    set({
      selectedRoundIdx: idx,
      replayCurrentTick: demo.rounds[idx].freezeEndTick,
      followPlayerId: null,
    });
  },

  advanceToNextRound: () => {
    const s = get();
    const demo = s.demos.find((d) => d.id === s.activeDemoId);
    const nextIdx = s.selectedRoundIdx + 1;
    if (!demo || nextIdx >= demo.rounds.length) return false;
    const nextRound = demo.rounds[nextIdx];
    set({
      selectedRoundIdx: nextIdx,
      replayCurrentTick: nextRound.freezeEndTick,
      isPlaying: true,
    });
    return true;
  },

  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setAutoNextRound: (autoNextRound) => set({ autoNextRound }),
  setPlaybackSpeed: (playbackSpeed) => set({ playbackSpeed }),
  setReplayCurrentTick: (replayCurrentTick) => set({ replayCurrentTick }),
  setParseProgress: (parseProgress) => set({ parseProgress }),

  selectStrat: (stratId) => {
    const strat = get().strats.find((st) => st.id === stratId);
    if (!strat) return;
    const firstActor = strat.actors[0]?.id || null;
    set({
      mode: 'strat',
      activeStratId: stratId,
      mapId: strat.map,
      isPlaying: false,
      stratCurrentTime: 0,
      loopPhaseId: null,
      selectedActorId: firstActor,
      selectedLineupId: null,
      selectedIds: firstActor ? [firstActor] : [],
      stratUndoStack: [],
      stratRedoStack: [],
    });
  },

  addOrActivateStrat: (strat, persist = true) =>
    set((s) => {
      const exists = s.strats.some((st) => st.id === strat.id);
      const strats = exists
        ? s.strats.map((st) => (st.id === strat.id ? strat : st))
        : [...s.strats, strat];
      if (persist) persistBoard(strat.id, strat);
      const firstActor = strat.actors[0]?.id || null;
      return {
        strats,
        mode: 'strat',
        activeStratId: strat.id,
        mapId: strat.map,
        isPlaying: false,
        stratCurrentTime: 0,
        loopPhaseId: null,
        selectedActorId: firstActor,
        selectedLineupId: null,
        selectedIds: firstActor ? [firstActor] : [],
        stratUndoStack: [],
        stratRedoStack: [],
      };
    }),

  createNewStrat: (targetMap) => {
    const s = get();
    const map = targetMap || s.mapId;
    const mapMeta = CS_MAPS[map];
    const presets = MAP_FORMATIONS[map] || [];
    const tPreset = presets.find((p) => p.side === 'T') || presets[0];
    const ts = Date.now();
    const doc: StratDocument = {
      version: 1,
      id: `custom-${map}-${ts}`,
      title: `新建战术 · ${mapMeta.name}`,
      map,
      side: tPreset?.side || 'T',
      duration: 24,
      description: '自定义 5 人战术模板（支持走位关键帧、道具投掷及图文点位标注）。',
      phases: [
        { id: `ph1-${ts}`, title: '1. 默认控图阶段 (0–8s)', start: 0, end: 8, note: '抢占前期关键控制权与信息收集。' },
        { id: `ph2-${ts}`, title: '2. 爆弹提速执行 (8–24s)', start: 8, end: 24, note: '烟火清点并协同突破进点。' },
      ],
      actors: (tPreset?.actors || []).map((a) => ({
        ...a,
        id: `${a.id}-${ts.toString(36).slice(-3)}`,
        keyframes: a.keyframes.map((k) => ({ ...k })),
      })),
      utilities: [],
      lineups: [],
      drawings: [],
    };
    const nextStrats = [...s.strats, doc];
    persistBoard(doc.id, doc);
    const firstId = doc.actors[0]?.id || null;
    set({
      strats: nextStrats,
      mode: 'strat',
      stratViewMode: 'edit',
      activeStratId: doc.id,
      mapId: map,
      isPlaying: false,
      stratCurrentTime: 0,
      loopPhaseId: null,
      selectedActorId: firstId,
      selectedLineupId: null,
      selectedIds: firstId ? [firstId] : [],
      stratUndoStack: [],
      stratRedoStack: [],
      leftPanelOpen: true,
      rightPanelOpen: typeof window !== 'undefined' ? window.innerWidth >= 980 : true,
    });
    return doc;
  },

  deleteCustomStrat: (stratId) => {
    if (BUILTIN_STRAT_IDS.has(stratId)) return;
    set((s) => {
      const nextStrats = s.strats.filter((st) => st.id !== stratId);
      persistBoard(stratId);
      const fallback = nextStrats[0];
      return {
        strats: nextStrats,
        activeStratId: s.activeStratId === stratId && fallback ? fallback.id : s.activeStratId,
        mapId: s.activeStratId === stratId && fallback ? fallback.map : s.mapId,
        selectedActorId: fallback?.actors[0]?.id || null,
        selectedLineupId: null,
        selectedIds: [],
      };
    });
  },

  insertProLineup: (lineup, asAnimatedUtility = false) => {
    const s = get();
    const suffix = Date.now().toString(36).slice(-4);
    if (asAnimatedUtility) {
      const dur =
        lineup.type === 'smoke'
          ? 18
          : lineup.type === 'molotov' || lineup.type === 'incendiary'
            ? 7
            : 0.65;
      s.updateActiveStrat((prev) => ({
        ...prev,
        utilities: [
          ...prev.utilities,
          {
            id: `u-${lineup.id}-${suffix}`,
            type: lineup.type,
            actorId: s.selectedActorId || prev.actors[0]?.id || 't1',
            tThrow: Math.round(s.stratCurrentTime * 10) / 10,
            flightSec: 1.8,
            durationSec: dur,
            from: [...lineup.from] as [number, number, number],
            to: [...lineup.to] as [number, number, number],
            label: `${lineup.title} @ ${s.stratCurrentTime.toFixed(1)}s`,
          },
        ],
      }));
    } else {
      const newId = `l-${lineup.id}-${suffix}`;
      s.updateActiveStrat((prev) => ({
        ...prev,
        lineups: [
          ...prev.lineups,
          {
            ...lineup,
            id: newId,
            from: [...lineup.from] as [number, number, number],
            to: [...lineup.to] as [number, number, number],
          },
        ],
      }));
      set({ selectedLineupId: newId, selectedIds: [newId] });
    }
  },

  addStratActor: (side) => {
    const s = get();
    const curStrat = s.strats.find((st) => st.id === s.activeStratId);
    if (!curStrat) return;
    const map = CS_MAPS[curStrat.map] || CS_MAPS[s.mapId];
    const spawnCallout = map.callouts.find(
      (c) => c.kind === 'spawn' && ((side === 'CT' && c.id.includes('ct')) || (side === 'T' && c.id.includes('t_')))
    ) || { rx: 512, ry: 512, floor: 'upper' as const };
    const z =
      spawnCallout.floor === 'lower' && map.lowerMaxZ !== undefined
        ? map.lowerMaxZ - 120
        : map.lowerMaxZ !== undefined
          ? map.lowerMaxZ + 100
          : 0;
    const existingSameSide = curStrat.actors.filter((a) => a.side === side);
    const nextSlot = ((existingSameSide.length % 5) + 1);
    const [wx, wy, wz] = rxToWorld(
      map,
      spawnCallout.rx + existingSameSide.length * 14 - 20,
      spawnCallout.ry + existingSameSide.length * 8 - 10,
      z
    );
    const newId = `${side.toLowerCase()}-${Date.now().toString(36).slice(-4)}`;
    s.updateActiveStrat((prev) => ({
      ...prev,
      actors: [
        ...prev.actors,
        {
          id: newId,
          side,
          slot: nextSlot,
          label: `${side} ${nextSlot}号位`,
          keyframes: [{ t: 0, x: wx, y: wy, z: wz }],
        },
      ],
    }));
    set({ selectedActorId: newId, selectedIds: [newId] });
  },

  removeStratActor: (actorId) => {
    const s = get();
    s.updateActiveStrat((prev) => ({
      ...prev,
      actors: prev.actors.filter((a) => a.id !== actorId),
      utilities: prev.utilities.filter((u) => u.actorId !== actorId),
    }));
    set((st) => ({
      selectedActorId: st.selectedActorId === actorId ? null : st.selectedActorId,
      selectedIds: st.selectedIds.filter((id) => id !== actorId),
    }));
  },

  recalibrateStratTimings: () => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur) return;
    const map = CS_MAPS[cur.map] || CS_MAPS[s.mapId];
    let maxT = cur.duration;
    s.updateActiveStrat((prev) => {
      const actors = prev.actors.map((a) => {
        if (a.keyframes.length < 2) return a;
        const kfs = [{ ...a.keyframes[0] }];
        for (let i = 1; i < a.keyframes.length; i++) {
          const prevKf = kfs[i - 1];
          const curKf = a.keyframes[i];
          const isHold = Math.hypot(curKf.x - prevKf.x, curKf.y - prevKf.y) < 12;
          let dt = Math.max(0.5, Math.round((a.keyframes[i].t - a.keyframes[i - 1].t) * 10) / 10);
          if (!isHold) {
            const path = s.autoNav
              ? findCorridorPathWorld(map, [prevKf.x, prevKf.y, prevKf.z], [curKf.x, curKf.y, curKf.z], {
                  smoothCorners: s.smoothPaths,
                })
              : ([[prevKf.x, prevKf.y, prevKf.z], [curKf.x, curKf.y, curKf.z]] as [number, number, number][]);
            const { totalLen } = computePolylineMetrics(path);
            dt = estimateRealisticMoveSec(totalLen, 235);
          }
          const nextT = Math.round((prevKf.t + dt) * 10) / 10;
          maxT = Math.max(maxT, nextT + 2);
          kfs.push({ ...curKf, t: nextT });
        }
        return { ...a, keyframes: kfs };
      });
      return { ...prev, duration: Math.ceil(maxT), actors };
    });
  },

  setStratViewMode: (stratViewMode) =>
    set((s) => ({
      stratViewMode,
      ...(stratViewMode === 'edit' && {
        isPlaying: false,
        leftPanelOpen: true,
        rightPanelOpen: typeof window === 'undefined' || window.innerWidth >= 1024,
      }),
      stratTool: stratViewMode === 'present' ? 'select' : s.stratTool,
      selectedIds: stratViewMode === 'present' ? [] : s.selectedIds,
      selectedActorId: stratViewMode === 'present' ? null : s.selectedActorId,
    })),

  updateActiveStrat: (updater, pushHistory = true) =>
    set((s) => {
      const cur = s.strats.find((st) => st.id === s.activeStratId);
      if (!cur) return s;
      const next = updater(cur);
      const strats = s.strats.map((st) => (st.id === s.activeStratId ? next : st));
      if (pushHistory !== 'preview') persistBoard(next.id, next);
      return {
        strats,
        stratUndoStack: pushHistory === true ? [...s.stratUndoStack.slice(-49), cur] : s.stratUndoStack,
        stratRedoStack: pushHistory === true ? [] : s.stratRedoStack,
      };
    }),

  commitStratSnapshot: (beforeDoc) =>
    set((s) => {
      const cur = s.strats.find((st) => st.id === s.activeStratId);
      if (!cur || beforeDoc === cur || beforeDoc.id !== cur.id || JSON.stringify(beforeDoc) === JSON.stringify(cur)) return s;
      persistBoard(cur.id, cur);
      return {
        stratUndoStack: [...s.stratUndoStack.slice(-49), beforeDoc],
        stratRedoStack: [],
      };
    }),

  applyFormation: (presetId) => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur) return;
    const presets = MAP_FORMATIONS[cur.map] || [];
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    const clonedActors = preset.actors.map((a) => ({
      ...a,
      id: `${a.id}-${Date.now().toString(36).slice(-3)}`,
      keyframes: a.keyframes.map((k) => ({ ...k })),
    }));
    s.updateActiveStrat((prev) => ({
      ...prev,
      side: preset.side,
      actors: clonedActors,
    }));
    const firstId = clonedActors[0]?.id || null;
    set({
      stratCurrentTime: 0,
      selectedActorId: firstId,
      selectedLineupId: null,
      selectedIds: firstId ? [firstId] : [],
    });
  },

  batchDeleteSelected: () => {
    const s = get();
    const ids = new Set(s.selectedIds);
    if (!ids.size) {
      if (s.selectedActorId) ids.add(s.selectedActorId);
      if (s.selectedLineupId) ids.add(s.selectedLineupId);
    }
    if (!ids.size) return;
    s.updateActiveStrat((prev) => ({
      ...prev,
      actors: prev.actors.filter((a) => !ids.has(a.id)),
      lineups: prev.lineups.filter((l) => !ids.has(l.id)),
      utilities: prev.utilities.filter((u) => !ids.has(u.id) && !ids.has(u.actorId)),
      drawings: prev.drawings.filter((d) => !ids.has(d.id)),
    }));
    set({
      selectedActorId: null,
      selectedLineupId: null,
      selectedIds: [],
    });
  },

  duplicateSelected: () => {
    const s = get();
    const ids = new Set(s.selectedIds);
    if (!ids.size) {
      if (s.selectedActorId) ids.add(s.selectedActorId);
      if (s.selectedLineupId) ids.add(s.selectedLineupId);
    }
    if (!ids.size) return;
    const offset = 90;
    const newSelectedIds: string[] = [];
    const suffix = Date.now().toString(36).slice(-4);
    let primaryActor: string | null = null;
    let primaryLineup: string | null = null;

    s.updateActiveStrat((prev) => {
      const extraActors = prev.actors
        .filter((a) => ids.has(a.id))
        .map((a, idx) => {
          const nid = `${a.id}-dup-${suffix}-${idx}`;
          newSelectedIds.push(nid);
          if (!primaryActor) primaryActor = nid;
          return {
            ...a,
            id: nid,
            label: `${a.label} (副本)`,
            keyframes: a.keyframes.map((k) => ({ ...k, x: k.x + offset, y: k.y - offset })),
          };
        });
      const extraLineups = prev.lineups
        .filter((l) => ids.has(l.id))
        .map((l, idx) => {
          const nid = `${l.id}-dup-${suffix}-${idx}`;
          newSelectedIds.push(nid);
          if (!primaryLineup) primaryLineup = nid;
          return {
            ...l,
            id: nid,
            title: `${l.title} (副本)`,
            from: [l.from[0] + offset, l.from[1] - offset, l.from[2]] as [number, number, number],
            to: [l.to[0] + offset, l.to[1] - offset, l.to[2]] as [number, number, number],
          };
        });
      const extraUtils = prev.utilities
        .filter((u) => ids.has(u.id))
        .map((u, idx) => {
          const nid = `${u.id}-dup-${suffix}-${idx}`;
          newSelectedIds.push(nid);
          return {
            ...u,
            id: nid,
            from: [u.from[0] + offset, u.from[1] - offset, u.from[2]] as [number, number, number],
            to: [u.to[0] + offset, u.to[1] - offset, u.to[2]] as [number, number, number],
          };
        });
      const extraDrawings = prev.drawings
        .filter((d) => ids.has(d.id))
        .map((d, idx) => {
          const nid = `${d.id}-dup-${suffix}-${idx}`;
          newSelectedIds.push(nid);
          if (d.kind === 'text') {
            return { ...d, id: nid, x: d.x + offset, y: d.y - offset };
          }
          return {
            ...d,
            id: nid,
            points: d.points.map(([px, py]) => [px + offset, py - offset] as [number, number]),
          };
        });
      return {
        ...prev,
        actors: [...prev.actors, ...extraActors],
        lineups: [...prev.lineups, ...extraLineups],
        utilities: [...prev.utilities, ...extraUtils],
        drawings: [...prev.drawings, ...extraDrawings],
      };
    });

    set({
      selectedActorId: primaryActor,
      selectedLineupId: primaryLineup,
      selectedIds: newSelectedIds,
    });
  },

  undoStrat: () =>
    set((s) => {
      if (!s.stratUndoStack.length) return s;
      const cur = s.strats.find((st) => st.id === s.activeStratId);
      const prev = s.stratUndoStack[s.stratUndoStack.length - 1];
      persistBoard(prev.id, prev);
      return {
        strats: s.strats.map((st) => (st.id === s.activeStratId ? prev : st)),
        stratUndoStack: s.stratUndoStack.slice(0, -1),
        stratRedoStack: cur ? [...s.stratRedoStack, cur] : s.stratRedoStack,
      };
    }),

  redoStrat: () =>
    set((s) => {
      if (!s.stratRedoStack.length) return s;
      const cur = s.strats.find((st) => st.id === s.activeStratId);
      const next = s.stratRedoStack[s.stratRedoStack.length - 1];
      persistBoard(next.id, next);
      return {
        strats: s.strats.map((st) => (st.id === s.activeStratId ? next : st)),
        stratRedoStack: s.stratRedoStack.slice(0, -1),
        stratUndoStack: cur ? [...s.stratUndoStack, cur] : s.stratUndoStack,
      };
    }),

  setStratTool: (stratTool) => set({ stratTool }),
  setDrawColor: (drawColor) => set({ drawColor }),
  setSelectedActorId: (selectedActorId) =>
    set({
      selectedActorId,
      selectedIds: selectedActorId ? [selectedActorId] : [],
    }),
  setSelectedLineupId: (selectedLineupId) =>
    set((s) => ({
      selectedLineupId,
      selectedIds: selectedLineupId ? [selectedLineupId] : s.selectedActorId ? [s.selectedActorId] : [],
    })),
  setSelectedIds: (selectedIds) =>
    set({
      selectedIds,
      selectedActorId: selectedIds[0] || null,
    }),
  toggleSelectId: (id) =>
    set((s) => {
      const exists = s.selectedIds.includes(id);
      const next = exists ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id];
      return {
        selectedIds: next,
        selectedActorId: next[0] || null,
      };
    }),
  setLoopPhaseId: (loopPhaseId) => set({ loopPhaseId }),
  setStratCurrentTime: (stratCurrentTime) => set({ stratCurrentTime }),
  setStratLoop: (stratLoop) => set({ stratLoop }),
  setIsRecordingVideo: (isRecordingVideo) => set({ isRecordingVideo }),
  setInitialNoteSlug: (initialNoteSlug) => set({ initialNoteSlug }),
  setInitialNoteView: (initialNoteView) => set({ initialNoteView }),
  setPendingNoteInsert: (pendingNoteInsert) => set({ pendingNoteInsert }),
}));
