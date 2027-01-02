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
import type {
  StratDocument,
  StratLineup,
  StratLoadout,
  StratTool,
  WaypointAction,
} from '../types/strat';
import {
  LOADOUT_PRESETS,
  assignAndRouteThrower,
  calibrateStratRealisticTimings,
  retimeWaypoint,
  setActorLoadoutInStrat,
  setWaypointHold,
} from '../engine/stratChoreography';
import {
  applyTeamLoadoutPreset,
  buildTimelineClipboard,
  cutTimelineClips,
  pasteBuddyTradeRoute,
  pasteTimelineClips,
  rippleDeleteTimelineClips,
  splitActorMovementAtTime,
  type TeamBuyPresetKind,
  type TimelineClipboard,
} from '../engine/timelineClips';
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
import { deleteStoredDemo, loadStoredDemos, renameStoredDemo, saveStoredDemo } from '../utils/demoStorage';
import { boardId, newBoard, spawnActor, type BoardSetup } from '../engine/boardSetup';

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
export const BUILTIN_DEMO_IDS = new Set([
  MIRAGE_SHOWCASE_DEMO.id,
  NUKE_SHOWCASE_DEMO.id,
  ...STATIC_DEMO_CATALOG.map((c) => c.id),
]);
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
function persistBoard(id: string, doc?: StratDocument): boolean {
  if (typeof window === 'undefined' || BUILTIN_STRAT_IDS.has(id)) return true;
  try {
    const custom: StratDocument[] = JSON.parse(window.localStorage.getItem(CUSTOM_STRATS_STORAGE_KEY) || '[]');
    const index = custom.findIndex((s) => s.id === id);
    if (index >= 0) custom.splice(index, 1, ...(doc ? [doc] : []));
    else if (doc) custom.push(doc);
    else return true;
    window.localStorage.setItem(CUSTOM_STRATS_STORAGE_KEY, JSON.stringify(custom));
    return true;
  } catch {
    queueMicrotask(() => window.dispatchEvent(new Event('studio-board-unsaved')));
    return false;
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
  reviewSide: 'both' | 'T' | 'CT';
  stratViewMode: StratViewMode;
  stratTool: StratTool;
  drawColor: string;
  selectedActorId: string | null;
  selectedWaypointIdx: number | null;
  selectedUtilityId: string | null;
  selectedLineupId: string | null;
  selectedDrawingId: string | null;
  selectedIds: string[];
  utilityThrowerId: string | null;
  autoRouteThrower: boolean;
  timelineTool: 'select' | 'razor';
  timelineSelection: string[];
  timelineClipboard: TimelineClipboard | null;
  directorAutoKey: boolean;
  loopPhaseId: string | null;
  stratCurrentTime: number;
  stratLoop: boolean;
  stratUndoStack: StratDocument[];
  stratRedoStack: StratDocument[];
  isRecordingVideo: boolean;

  // Notes state
  notesSidebarTab: 'outline' | 'library';
  setNotesSidebarTab: (tab: 'outline' | 'library') => void;
  noteTemplatesOpen: boolean;
  setNoteTemplatesOpen: (open: boolean) => void;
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
  importCustomDemo: (demo: ReplayDemo, fileName?: string) => ReplayDemo;
  hydrateCustomDemos: () => Promise<void>;
  renameCustomDemo: (demoId: string, title: string) => boolean;
  deleteCustomDemo: (demoId: string) => boolean;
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
  createNewStrat: (mapId?: MapId, setup?: BoardSetup) => StratDocument;
  renameBoard: (id: string, title: string) => void;
  deleteCustomStrat: (stratId: string) => boolean;
  insertProLineup: (lineup: StratLineup, asAnimatedUtility?: boolean) => void;
  syncUtilityToLineup: (utilId: string) => void;
  convertLineupToUtility: (lineupId: string) => void;
  deleteSelectedWaypoint: () => boolean;
  setUtilityThrowerId: (id: string | null) => void;
  setAutoRouteThrower: (v: boolean) => void;
  setTimelineTool: (tool: 'select' | 'razor') => void;
  setTimelineSelection: (keys: string[]) => void;
  setDirectorAutoKey: (active: boolean) => void;
  splitAtPlayhead: (actorId?: string, insertHoldSec?: number) => void;
  copySelectedTimelineClips: () => boolean;
  cutSelectedTimelineClips: (ripple?: boolean) => boolean;
  pasteTimelineClipsAtPlayhead: (targetActorId?: string | null, pasteMode?: 'auto' | 'stance' | 'route') => boolean;
  rippleDeleteSelectedTimelineClips: () => boolean;
  applyBuddyTradeRoute: (leaderActorId: string, followerActorId: string, delaySec?: number) => void;
  applyTeamBuyPreset: (presetKind: TeamBuyPresetKind) => void;
  assignUtilityThrower: (utilId: string, actorId: string, autoRoute?: boolean) => void;
  routeThrowerToUtility: (utilId: string) => void;
  setActorWaypointHold: (actorId: string, waypointIdx: number, holdSec: number, ripple?: boolean, action?: WaypointAction) => void;
  retimeActorWaypoint: (actorId: string, waypointIdx: number, newT: number, ripple?: boolean) => void;
  toggleActorWaypointWalk: (actorId: string, waypointIdx: number) => void;
  updateActorLoadout: (actorId: string, patch: Partial<StratLoadout>) => void;
  applyActorLoadoutPreset: (actorId: string, presetId: string) => void;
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
  setSelectedActorId: (id: string | null, waypointIdx?: number | null) => void;
  setSelectedWaypointIdx: (idx: number | null) => void;
  setSelectedUtilityId: (id: string | null) => void;
  setSelectedLineupId: (id: string | null) => void;
  setSelectedDrawingId: (id: string | null) => void;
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

// First committed edit of a template belongs to the user. A drag preview
// retains the template ID so pointer capture and the undo snapshot stay valid.
function forkTemplate(s: StudioState, changed: StratDocument, previous: StratDocument, undoable: boolean) {
  const template = BUILTIN_STRATS.find(b => b.id === changed.id)!;
  const id = boardId('copy');
  const title = changed.title === template.title ? changed.title + (s.lang === 'en' ? ' · Copy' : ' · 副本') : changed.title;
  const copy = { ...changed, title, id };
  persistBoard(id, copy);
  return {
    activeStratId: id,
    strats: [...s.strats.map(doc => doc.id === template.id ? template : doc), copy],
    stratUndoStack: undoable ? [{ ...previous, id, title: previous.title === template.title ? title : previous.title }] : [],
    stratRedoStack: [],
  };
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
  reviewSide: 'both',
  stratViewMode: 'edit',
  stratTool: 'select',
  drawColor: '#F0B232',
  selectedActorId: MIRAGE_A_EXEC_STRAT.actors[0]?.id || null,
  selectedWaypointIdx: null,
  selectedUtilityId: null,
  selectedLineupId: null,
  selectedDrawingId: null,
  selectedIds: MIRAGE_A_EXEC_STRAT.actors[0]?.id ? [MIRAGE_A_EXEC_STRAT.actors[0].id] : [],
  utilityThrowerId: null,
  autoRouteThrower: true,
  timelineTool: 'select',
  timelineSelection: [],
  timelineClipboard: null,
  directorAutoKey: false,
  loopPhaseId: null,
  stratCurrentTime: 0,
  stratLoop: true,
  stratUndoStack: [],
  stratRedoStack: [],
  isRecordingVideo: false,

  notesSidebarTab: 'library',
  setNotesSidebarTab: (notesSidebarTab) => set({ notesSidebarTab }),
  noteTemplatesOpen: false,
  setNoteTemplatesOpen: (noteTemplatesOpen) => set({ noteTemplatesOpen }),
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

  importCustomDemo: (demo, fileName) => {
    const id =
      !demo.id || BUILTIN_DEMO_IDS.has(demo.id)
        ? `custom-demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        : demo.id;
    const title = demo.title?.trim() || fileName?.replace(/\.(dem|cstec\.json\.gz|json\.gz|json)$/i, '') || 'Uploaded Replay';
    const normalized: ReplayDemo = { ...demo, id, title };
    get().addOrActivateDemo(normalized);
    void saveStoredDemo(normalized, fileName);
    return normalized;
  },

  hydrateCustomDemos: async () => {
    const stored = await loadStoredDemos();
    if (!stored.length) return;
    set((s) => {
      const existing = new Set(s.demos.map((d) => d.id));
      const additions = stored.filter((d) => !BUILTIN_DEMO_IDS.has(d.id) && !existing.has(d.id));
      return additions.length ? { demos: [...s.demos, ...additions] } : s;
    });
  },

  renameCustomDemo: (demoId, title) => {
    const trimmed = title.trim();
    if (!trimmed || BUILTIN_DEMO_IDS.has(demoId)) return false;
    const exists = get().demos.some((d) => d.id === demoId);
    if (!exists) return false;
    set((s) => ({
      demos: s.demos.map((d) => (d.id === demoId ? { ...d, title: trimmed } : d)),
    }));
    void renameStoredDemo(demoId, trimmed);
    return true;
  },

  deleteCustomDemo: (demoId) => {
    const s = get();
    if (BUILTIN_DEMO_IDS.has(demoId) || !s.demos.some((d) => d.id === demoId)) return false;
    const nextDemos = s.demos.filter((d) => d.id !== demoId);
    if (!nextDemos.length) return false;
    void deleteStoredDemo(demoId);
    if (s.activeDemoId !== demoId) {
      set({ demos: nextDemos });
    } else {
      const fallback = nextDemos.find((d) => d.meta.map === s.mapId) ?? nextDemos[0];
      const round = fallback.rounds[0];
      set({
        demos: nextDemos,
        activeDemoId: fallback.id,
        mapId: s.mode === 'replay' ? fallback.meta.map : s.mapId,
        selectedRoundIdx: 0,
        isPlaying: false,
        followPlayerId: null,
        replayCurrentTick: round ? round.freezeEndTick : 0,
      });
    }
    return true;
  },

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
      reviewSide: 'both',
      ...(strat.review && { stratViewMode: 'present' as const, rightPanelOpen: true, stratLoop: false }),
      mapId: strat.map,
      isPlaying: false,
      stratCurrentTime: 0,
      loopPhaseId: null,
      selectedActorId: firstActor,
      selectedWaypointIdx: null,
      selectedUtilityId: null,
      selectedLineupId: null,
      selectedDrawingId: null,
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
        reviewSide: 'both',
        ...(strat.review && { stratViewMode: 'present' as const, rightPanelOpen: true, stratLoop: false }),
        mapId: strat.map,
        isPlaying: false,
        stratCurrentTime: 0,
        loopPhaseId: null,
        selectedActorId: firstActor,
        selectedWaypointIdx: null,
        selectedUtilityId: null,
        selectedLineupId: null,
        selectedDrawingId: null,
        selectedIds: firstActor ? [firstActor] : [],
        stratUndoStack: [],
        stratRedoStack: [],
      };
    }),

  createNewStrat: (targetMap, setup) => {
    const s = get();
    const map = targetMap || s.mapId;
    const doc = newBoard(map, setup);
    const nextStrats = [...s.strats, doc];
    persistBoard(doc.id, doc);
    const firstId = doc.actors[0]?.id || null;
    set({
      strats: nextStrats,
      mode: 'strat',
      stratViewMode: 'edit',
      stratTool: 'select',
      reviewSide: 'both',
      activeStratId: doc.id,
      mapId: map,
      isPlaying: false,
      stratCurrentTime: 0,
      loopPhaseId: null,
      selectedActorId: firstId,
      selectedWaypointIdx: null,
      selectedUtilityId: null,
      selectedLineupId: null,
      selectedDrawingId: null,
      selectedIds: firstId ? [firstId] : [],
      stratUndoStack: [],
      stratRedoStack: [],
      leftPanelOpen: typeof window === 'undefined' || window.innerWidth >= 640,
      rightPanelOpen: typeof window === 'undefined' || window.innerWidth >= 1024,
    });
    return doc;
  },

  renameBoard: (id, title) => {
    if (BUILTIN_STRAT_IDS.has(id) || !title.trim()) return;
    const s = get();
    if (s.activeStratId === id) {
      s.updateActiveStrat(doc => ({ ...doc, title }));
      return;
    }
    const target = s.strats.find(doc => doc.id === id);
    if (!target) return;
    const next = { ...target, title };
    if (persistBoard(id, next)) set({ strats: s.strats.map(doc => doc.id === id ? next : doc) });
  },

  deleteCustomStrat: (stratId) => {
    const s = get();
    if (BUILTIN_STRAT_IDS.has(stratId) || !s.strats.some(doc => doc.id === stratId)) return false;
    const strats = s.strats.filter(doc => doc.id !== stratId);
    if (!strats.length || !persistBoard(stratId)) return false;
    if (s.activeStratId !== stratId) {
      set({ strats });
    } else {
      const fallback = strats.find(doc => doc.map === s.mapId && !doc.review) ?? strats[0];
      const first = fallback.actors[0]?.id ?? null;
      set({
        strats, activeStratId: fallback.id, mapId: s.mode === 'strat' ? fallback.map : s.mapId,
        selectedActorId: first,
        selectedWaypointIdx: null,
        selectedUtilityId: null,
        selectedIds: first ? [first] : [],
        selectedLineupId: null,
        selectedDrawingId: null,
        stratUndoStack: [], stratRedoStack: [], stratCurrentTime: 0, loopPhaseId: null,
        isPlaying: false, stratViewMode: fallback.review ? 'present' : 'edit',
        stratTool: 'select', reviewSide: 'both',
      });
    }
    return true;
  },

  insertProLineup: (lineup, asAnimatedUtility = false) => {
    const s = get();
    const suffix = Date.now().toString(36).slice(-4);
    if (asAnimatedUtility) {
      const newUtilId = `u-${lineup.id}-${suffix}`;
      const dur =
        lineup.type === 'smoke'
          ? 18
          : lineup.type === 'molotov' || lineup.type === 'incendiary'
            ? 7
            : 0.65;
      const curStrat = s.strats.find((st) => st.id === s.activeStratId);
      const throwerId =
        s.utilityThrowerId === ''
          ? ''
          : s.utilityThrowerId || s.selectedActorId || curStrat?.actors[0]?.id || 't1';
      s.updateActiveStrat((prev) => {
        const added: StratDocument = {
          ...prev,
          utilities: [
            ...prev.utilities,
            {
              id: newUtilId,
              type: lineup.type,
              actorId: throwerId,
              tThrow: Math.round(s.stratCurrentTime * 10) / 10,
              flightSec: 1.8,
              durationSec: dur,
              from: [...lineup.from] as [number, number, number],
              to: [...lineup.to] as [number, number, number],
              label: `${lineup.title} @ ${s.stratCurrentTime.toFixed(1)}s`,
              throwType: lineup.throwType,
              note: lineup.note,
              imageUrl: lineup.imageUrl,
            },
          ],
        };
        if (throwerId && s.autoRouteThrower && prev.actors.some((a) => a.id === throwerId)) {
          return assignAndRouteThrower(added, newUtilId, throwerId, {
            map: CS_MAPS[prev.map] || CS_MAPS[s.mapId],
            autoNav: s.autoNav,
            smoothPaths: s.smoothPaths,
            autoRoute: true,
          });
        }
        return added;
      });
      set({
        selectedUtilityId: newUtilId,
        selectedActorId: null,
        selectedWaypointIdx: null,
        selectedLineupId: null,
        selectedDrawingId: null,
        selectedIds: [newUtilId],
      });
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
      set({
        selectedLineupId: newId,
        selectedActorId: null,
        selectedWaypointIdx: null,
        selectedUtilityId: null,
        selectedDrawingId: null,
        selectedIds: [newId],
      });
    }
  },

  syncUtilityToLineup: (utilId) => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    const u = cur?.utilities.find((item) => item.id === utilId);
    if (!cur || !u) return;
    const newId = `l-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    s.updateActiveStrat((prev) => ({
      ...prev,
      lineups: [
        ...prev.lineups,
        {
          id: newId,
          type: u.type,
          title: u.label.replace(/\s*@\s*\d+(\.\d+)?s$/, '').trim() || u.type.toUpperCase(),
          throwType: u.throwType || 'jumpthrow',
          from: [...u.from] as [number, number, number],
          to: [...u.to] as [number, number, number],
          note: u.note || '',
          imageUrl: u.imageUrl,
        },
      ],
    }));
    set({
      selectedLineupId: newId,
      selectedActorId: null,
      selectedWaypointIdx: null,
      selectedUtilityId: null,
      selectedDrawingId: null,
      selectedIds: [newId],
    });
  },

  convertLineupToUtility: (lineupId) => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    const l = cur?.lineups.find((item) => item.id === lineupId);
    if (!cur || !l) return;
    const newId = `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const dur =
      l.type === 'smoke' ? 18 : l.type === 'molotov' || l.type === 'incendiary' ? 7 : 0.65;
    const throwerId =
      s.utilityThrowerId === ''
        ? ''
        : s.utilityThrowerId || s.selectedActorId || cur.actors[0]?.id || 't1';
    s.updateActiveStrat((prev) => {
      const added: StratDocument = {
        ...prev,
        utilities: [
          ...prev.utilities,
          {
            id: newId,
            type: l.type,
            actorId: throwerId,
            tThrow: Math.round(s.stratCurrentTime * 10) / 10,
            flightSec: 1.8,
            durationSec: dur,
            from: [...l.from] as [number, number, number],
            to: [...l.to] as [number, number, number],
            label: `${l.title} @ ${s.stratCurrentTime.toFixed(1)}s`,
            throwType: l.throwType,
            note: l.note,
            imageUrl: l.imageUrl,
          },
        ],
      };
      if (throwerId && s.autoRouteThrower && prev.actors.some((a) => a.id === throwerId)) {
        return assignAndRouteThrower(added, newId, throwerId, {
          map: CS_MAPS[prev.map] || CS_MAPS[s.mapId],
          autoNav: s.autoNav,
          smoothPaths: s.smoothPaths,
          autoRoute: true,
        });
      }
      return added;
    });
    set({
      selectedUtilityId: newId,
      selectedActorId: null,
      selectedWaypointIdx: null,
      selectedLineupId: null,
      selectedDrawingId: null,
      selectedIds: [newId],
    });
  },

  setUtilityThrowerId: (utilityThrowerId) => set({ utilityThrowerId }),

  setAutoRouteThrower: (autoRouteThrower) => set({ autoRouteThrower }),

  setTimelineTool: (timelineTool) => set({ timelineTool }),

  setTimelineSelection: (timelineSelection) => set({ timelineSelection }),

  setDirectorAutoKey: (directorAutoKey) => set({ directorAutoKey }),

  splitAtPlayhead: (actorId, insertHoldSec) => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur || cur.review) return;
    const targetId = actorId || s.selectedActorId || cur.actors[0]?.id;
    if (!targetId) return;
    const map = CS_MAPS[cur.map] || CS_MAPS[s.mapId];
    const res = splitActorMovementAtTime(cur, targetId, s.stratCurrentTime, {
      map,
      autoNav: s.autoNav,
      smoothPaths: s.smoothPaths,
      insertHoldSec,
      ripple: true,
    });
    if (res.strat !== cur) {
      s.updateActiveStrat(() => res.strat);
    }
    if (res.kIdx >= 0) {
      set({
        selectedActorId: targetId,
        selectedWaypointIdx: res.kIdx,
        selectedUtilityId: null,
        timelineSelection: [`kf:${targetId}:${res.kIdx}`],
      });
    }
  },

  copySelectedTimelineClips: () => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur) return false;
    const keys = s.timelineSelection.length
      ? s.timelineSelection
      : s.selectedUtilityId
        ? [`u:${s.selectedUtilityId}`]
        : s.selectedActorId && s.selectedWaypointIdx !== null
          ? [`kf:${s.selectedActorId}:${s.selectedWaypointIdx}`]
          : s.selectedActorId
            ? cur.actors
                .find((a) => a.id === s.selectedActorId)
                ?.keyframes.map((_, idx) => `kf:${s.selectedActorId}:${idx}`) || []
            : [];
    const clip = buildTimelineClipboard(cur, keys);
    if (!clip) return false;
    set({ timelineClipboard: clip });
    return true;
  },

  cutSelectedTimelineClips: (ripple = true) => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur || cur.review) return false;
    const keys = s.timelineSelection.length
      ? s.timelineSelection
      : s.selectedUtilityId
        ? [`u:${s.selectedUtilityId}`]
        : s.selectedActorId && s.selectedWaypointIdx !== null
          ? [`kf:${s.selectedActorId}:${s.selectedWaypointIdx}`]
          : [];
    if (!keys.length) return false;
    const res = cutTimelineClips(cur, keys, { ripple });
    if (!res.clipboard) return false;
    s.updateActiveStrat(() => res.strat);
    set({
      timelineClipboard: res.clipboard,
      timelineSelection: [],
      selectedUtilityId: null,
      selectedWaypointIdx: null,
    });
    return true;
  },

  pasteTimelineClipsAtPlayhead: (targetActorId, pasteMode = 'auto') => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur || cur.review || !s.timelineClipboard) return false;
    const map = CS_MAPS[cur.map] || CS_MAPS[s.mapId];
    const dest = targetActorId !== undefined ? targetActorId : s.selectedActorId;
    const res = pasteTimelineClips(cur, s.timelineClipboard, s.stratCurrentTime, dest, {
      map,
      autoNav: s.autoNav,
      smoothPaths: s.smoothPaths,
      pasteMode,
      autoRouteUtilities: false,
    });
    s.updateActiveStrat(() => res.strat);
    set({ timelineSelection: res.newSelKeys });
    return res.newSelKeys.length > 0;
  },

  rippleDeleteSelectedTimelineClips: () => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur || cur.review) return false;
    const keys = s.timelineSelection.length
      ? s.timelineSelection
      : s.selectedUtilityId
        ? [`u:${s.selectedUtilityId}`]
        : s.selectedActorId && s.selectedWaypointIdx !== null
          ? [`kf:${s.selectedActorId}:${s.selectedWaypointIdx}`]
          : [];
    if (!keys.length) return false;
    s.updateActiveStrat((prev) => rippleDeleteTimelineClips(prev, keys));
    set({
      timelineSelection: [],
      selectedUtilityId: null,
      selectedWaypointIdx: null,
    });
    return true;
  },

  applyBuddyTradeRoute: (leaderActorId, followerActorId, delaySec = 0.8) => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur || cur.review) return;
    const map = CS_MAPS[cur.map] || CS_MAPS[s.mapId];
    s.updateActiveStrat((prev) =>
      pasteBuddyTradeRoute(prev, leaderActorId, followerActorId, delaySec, {
        map,
        autoNav: s.autoNav,
        smoothPaths: s.smoothPaths,
      })
    );
    set({ selectedActorId: followerActorId, selectedWaypointIdx: null });
  },

  applyTeamBuyPreset: (presetKind) => {
    get().updateActiveStrat((prev) => applyTeamLoadoutPreset(prev, 'active', presetKind));
  },

  assignUtilityThrower: (utilId, actorId, autoRoute) => {
    const s = get();
    const shouldRoute = autoRoute ?? false;
    s.updateActiveStrat((prev) =>
      assignAndRouteThrower(prev, utilId, actorId, {
        map: CS_MAPS[prev.map] || CS_MAPS[s.mapId],
        autoNav: s.autoNav,
        smoothPaths: s.smoothPaths,
        autoRoute: shouldRoute,
      })
    );
  },

  routeThrowerToUtility: (utilId) => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    const u = cur?.utilities.find((item) => item.id === utilId);
    if (!cur || !u || !u.actorId) return;
    s.updateActiveStrat((prev) =>
      assignAndRouteThrower(prev, utilId, u.actorId, {
        map: CS_MAPS[prev.map] || CS_MAPS[s.mapId],
        autoNav: s.autoNav,
        smoothPaths: s.smoothPaths,
        autoRoute: true,
      })
    );
  },

  setActorWaypointHold: (actorId, waypointIdx, holdSec, ripple = true, action) => {
    get().updateActiveStrat((prev) =>
      setWaypointHold(prev, actorId, waypointIdx, holdSec, { ripple, action })
    );
  },

  retimeActorWaypoint: (actorId, waypointIdx, newT, ripple = true) => {
    get().updateActiveStrat((prev) =>
      retimeWaypoint(prev, actorId, waypointIdx, newT, { ripple })
    );
  },

  toggleActorWaypointWalk: (actorId, waypointIdx) => {
    get().updateActiveStrat((prev) => ({
      ...prev,
      actors: prev.actors.map((a) =>
        a.id === actorId
          ? {
              ...a,
              keyframes: a.keyframes.map((k, i) =>
                i === waypointIdx ? { ...k, walk: k.walk ? undefined : true } : k
              ),
            }
          : a
      ),
    }));
  },

  updateActorLoadout: (actorId, patch) => {
    get().updateActiveStrat((prev) => setActorLoadoutInStrat(prev, actorId, patch));
  },

  applyActorLoadoutPreset: (actorId, presetId) => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    const actor = cur?.actors.find((a) => a.id === actorId);
    const preset = LOADOUT_PRESETS.find((p) => p.id === presetId);
    if (!actor || !preset) return;
    const built = preset.build(actor.side);
    s.updateActiveStrat((prev) =>
      setActorLoadoutInStrat(prev, actorId, {
        ...built,
        hasC4: actor.side === 'T' ? actor.loadout?.hasC4 : false,
      })
    );
  },

  deleteSelectedWaypoint: () => {
    const s = get();
    if (!s.selectedActorId || s.selectedWaypointIdx === null) return false;
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    const actor = cur?.actors.find((a) => a.id === s.selectedActorId);
    if (!actor || actor.keyframes.length <= 1) return false;
    const idx = s.selectedWaypointIdx;
    if (idx < 0 || idx >= actor.keyframes.length) return false;
    const nextLen = actor.keyframes.length - 1;
    s.updateActiveStrat((prev) => ({
      ...prev,
      actors: prev.actors.map((a) =>
        a.id === actor.id
          ? { ...a, keyframes: a.keyframes.filter((_, kIdx) => kIdx !== idx) }
          : a
      ),
    }));
    set({ selectedWaypointIdx: nextLen > 1 ? Math.min(idx, nextLen - 1) : null });
    return true;
  },

  addStratActor: (side) => {
    const s = get();
    const curStrat = s.strats.find((st) => st.id === s.activeStratId);
    if (!curStrat) return;
    const occupied = new Set(curStrat.actors.filter(a => a.side === side).map(a => a.slot));
    const slot = [1, 2, 3, 4, 5].find(i => !occupied.has(i));
    if (!slot || curStrat.review) return;
    const newId = boardId(side.toLowerCase());
    const actor = { ...spawnActor(curStrat.map, side, slot), id: newId };
    s.updateActiveStrat(prev => ({ ...prev, actors: [...prev.actors, actor] }));
    set({
      selectedActorId: newId,
      selectedWaypointIdx: null,
      selectedUtilityId: null,
      selectedLineupId: null,
      selectedDrawingId: null,
      selectedIds: [newId],
    });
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
      selectedWaypointIdx: st.selectedActorId === actorId ? null : st.selectedWaypointIdx,
      selectedIds: st.selectedIds.filter((id) => id !== actorId),
    }));
  },

  recalibrateStratTimings: () => {
    const s = get();
    const cur = s.strats.find((st) => st.id === s.activeStratId);
    if (!cur) return;
    const map = CS_MAPS[cur.map] || CS_MAPS[s.mapId];
    s.updateActiveStrat((prev) =>
      calibrateStratRealisticTimings(prev, {
        map,
        autoNav: s.autoNav,
        smoothPaths: s.smoothPaths,
      })
    );
  },

  setStratViewMode: (stratViewMode) =>
    set((s) => s.strats.find(doc => doc.id === s.activeStratId)?.review && stratViewMode === 'edit' ? s : ({
      stratViewMode,
      ...(stratViewMode === 'edit' && {
        isPlaying: false,
        leftPanelOpen: true,
        rightPanelOpen: typeof window === 'undefined' || window.innerWidth >= 1024,
      }),
      stratTool: stratViewMode === 'present' ? 'select' : s.stratTool,
      selectedIds: stratViewMode === 'present' ? [] : s.selectedIds,
      selectedActorId: stratViewMode === 'present' ? null : s.selectedActorId,
      selectedWaypointIdx: stratViewMode === 'present' ? null : s.selectedWaypointIdx,
      selectedUtilityId: stratViewMode === 'present' ? null : s.selectedUtilityId,
      selectedDrawingId: stratViewMode === 'present' ? null : s.selectedDrawingId,
    })),

  updateActiveStrat: (updater, pushHistory = true) =>
    set((s) => {
      const cur = s.strats.find((st) => st.id === s.activeStratId);
      if (!cur) return s;
      const next = updater(cur);
      if (next === cur) return s;
      if (pushHistory !== 'preview' && BUILTIN_STRAT_IDS.has(cur.id)) {
        if (JSON.stringify(cur) === JSON.stringify(next)) return s;
        return forkTemplate(s, next, cur, pushHistory);
      }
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
      if (BUILTIN_STRAT_IDS.has(cur.id)) return forkTemplate(s, cur, beforeDoc, true);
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
      selectedWaypointIdx: null,
      selectedUtilityId: null,
      selectedLineupId: null,
      selectedDrawingId: null,
      selectedIds: firstId ? [firstId] : [],
    });
  },

  batchDeleteSelected: () => {
    const s = get();
    // Safe waypoint deletion: if a specific movement waypoint is focused, delete only that keyframe
    if (s.selectedActorId && s.selectedWaypointIdx !== null && s.selectedIds.length <= 1) {
      const cur = s.strats.find((st) => st.id === s.activeStratId);
      const actor = cur?.actors.find((a) => a.id === s.selectedActorId);
      if (actor && actor.keyframes.length > 1) {
        s.deleteSelectedWaypoint();
      }
      return;
    }
    const ids = new Set(s.selectedIds);
    if (!ids.size) {
      if (s.selectedActorId) ids.add(s.selectedActorId);
      if (s.selectedUtilityId) ids.add(s.selectedUtilityId);
      if (s.selectedLineupId) ids.add(s.selectedLineupId);
      if (s.selectedDrawingId) ids.add(s.selectedDrawingId);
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
      selectedWaypointIdx: null,
      selectedUtilityId: null,
      selectedLineupId: null,
      selectedDrawingId: null,
      selectedIds: [],
    });
  },

  duplicateSelected: () => {
    const s = get();
    const ids = new Set(s.selectedIds);
    if (!ids.size) {
      if (s.selectedActorId) ids.add(s.selectedActorId);
      if (s.selectedUtilityId) ids.add(s.selectedUtilityId);
      if (s.selectedLineupId) ids.add(s.selectedLineupId);
      if (s.selectedDrawingId) ids.add(s.selectedDrawingId);
    }
    if (!ids.size) return;
    const offset = 90;
    const newSelectedIds: string[] = [];
    const suffix = Date.now().toString(36).slice(-4);
    let primaryActor: string | null = null;
    let primaryUtil: string | null = null;
    let primaryLineup: string | null = null;
    let primaryDrawing: string | null = null;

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
          if (!primaryUtil) primaryUtil = nid;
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
          if (!primaryDrawing) primaryDrawing = nid;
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
      selectedWaypointIdx: null,
      selectedUtilityId: primaryActor ? null : primaryUtil,
      selectedLineupId: primaryActor || primaryUtil ? null : primaryLineup,
      selectedDrawingId: primaryActor || primaryUtil || primaryLineup ? null : primaryDrawing,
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
        mapId: prev.map,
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
        mapId: next.map,
        strats: s.strats.map((st) => (st.id === s.activeStratId ? next : st)),
        stratRedoStack: s.stratRedoStack.slice(0, -1),
        stratUndoStack: cur ? [...s.stratUndoStack, cur] : s.stratUndoStack,
      };
    }),

  setStratTool: (stratTool) => set({ stratTool }),
  setDrawColor: (drawColor) => set({ drawColor }),
  setSelectedActorId: (selectedActorId, waypointIdx = null) =>
    set({
      selectedActorId,
      selectedWaypointIdx: selectedActorId ? waypointIdx : null,
      selectedUtilityId: null,
      selectedLineupId: null,
      selectedDrawingId: null,
      selectedIds: selectedActorId ? [selectedActorId] : [],
    }),
  setSelectedWaypointIdx: (selectedWaypointIdx) => set({ selectedWaypointIdx }),
  setSelectedUtilityId: (selectedUtilityId) =>
    set({
      selectedUtilityId,
      selectedActorId: null,
      selectedWaypointIdx: null,
      selectedLineupId: null,
      selectedDrawingId: null,
      selectedIds: selectedUtilityId ? [selectedUtilityId] : [],
    }),
  setSelectedLineupId: (selectedLineupId) =>
    set((s) => ({
      selectedLineupId,
      selectedWaypointIdx: null,
      selectedUtilityId: null,
      selectedDrawingId: null,
      selectedActorId: selectedLineupId ? null : s.selectedActorId,
      selectedIds: selectedLineupId ? [selectedLineupId] : s.selectedActorId ? [s.selectedActorId] : [],
    })),
  setSelectedDrawingId: (selectedDrawingId) =>
    set({
      selectedDrawingId,
      selectedActorId: null,
      selectedWaypointIdx: null,
      selectedUtilityId: null,
      selectedLineupId: null,
      selectedIds: selectedDrawingId ? [selectedDrawingId] : [],
    }),
  setSelectedIds: (selectedIds) =>
    set((s) => {
      const cur = s.strats.find((st) => st.id === s.activeStratId);
      const actorMatch = cur?.actors.find((a) => selectedIds.includes(a.id))?.id ?? null;
      const single = selectedIds.length === 1 ? selectedIds[0] : null;
      const utilMatch = single && cur?.utilities.some((u) => u.id === single) ? single : null;
      const lineupMatch = single && cur?.lineups.some((l) => l.id === single) ? single : null;
      const drawingMatch = single && cur?.drawings.some((d) => d.id === single) ? single : null;
      return {
        selectedIds,
        selectedActorId: actorMatch,
        selectedWaypointIdx: null,
        selectedUtilityId: utilMatch,
        selectedLineupId: lineupMatch,
        selectedDrawingId: drawingMatch,
      };
    }),
  toggleSelectId: (id) =>
    set((s) => {
      const exists = s.selectedIds.includes(id);
      const next = exists ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id];
      const cur = s.strats.find((st) => st.id === s.activeStratId);
      const actorMatch = cur?.actors.find((a) => next.includes(a.id))?.id ?? null;
      const single = next.length === 1 ? next[0] : null;
      const utilMatch = single && cur?.utilities.some((u) => u.id === single) ? single : null;
      const lineupMatch = single && cur?.lineups.some((l) => l.id === single) ? single : null;
      const drawingMatch = single && cur?.drawings.some((d) => d.id === single) ? single : null;
      return {
        selectedIds: next,
        selectedActorId: actorMatch,
        selectedWaypointIdx: null,
        selectedUtilityId: utilMatch,
        selectedLineupId: lineupMatch,
        selectedDrawingId: drawingMatch,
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
