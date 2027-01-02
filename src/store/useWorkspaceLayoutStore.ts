import { create } from 'zustand';
import { useStudioStore } from './useStudioStore';

export type WorkspacePanelId = 'tools' | 'bin' | 'inspector' | 'timeline';
export type PanelDockZone = 'left' | 'right' | 'top' | 'bottom' | 'float';
export type CanvasWidgetId =
  | 'statusPill'
  | 'directorBar'
  | 'phaseCard'
  | 'toolBar'
  | 'zoomControls'
  | 'throwerBar'
  | 'broadcastHud'
  | 'killfeed';

export interface FloatRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PanelLayoutState {
  dock: PanelDockZone;
  size: number;
  minSize: number;
  maxSize: number;
  defaultSize: number;
  floatRect: FloatRect;
  zOrder: number;
}

export interface CanvasWidgetLayout {
  dx: number;
  dy: number;
  width?: number;
  collapsed?: boolean;
}

export interface WorkspacePreset {
  id: string;
  name: string;
  enName: string;
  desc: string;
  enDesc: string;
  builtin?: boolean;
  binOpen: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  timelineExpanded: boolean;
  panels: Record<WorkspacePanelId, PanelLayoutState>;
  notesSidebarWidth: number;
  notesSplitRatio: number;
  canvasWidgets: Partial<Record<CanvasWidgetId, CanvasWidgetLayout>>;
}

export const WORKSPACE_STORAGE_KEY = 'cs2_studio_workspace_v1';

export const ALLOWED_DOCKS: Record<WorkspacePanelId, PanelDockZone[]> = {
  tools: ['left', 'right', 'float'],
  bin: ['left', 'right', 'float'],
  inspector: ['left', 'right', 'float'],
  timeline: ['bottom', 'top', 'float'],
};

function clonePanels(panels: Record<WorkspacePanelId, PanelLayoutState>): Record<WorkspacePanelId, PanelLayoutState> {
  return {
    tools: { ...panels.tools, floatRect: { ...panels.tools.floatRect } },
    bin: { ...panels.bin, floatRect: { ...panels.bin.floatRect } },
    inspector: { ...panels.inspector, floatRect: { ...panels.inspector.floatRect } },
    timeline: { ...panels.timeline, floatRect: { ...panels.timeline.floatRect } },
  };
}

function basePanels(): Record<WorkspacePanelId, PanelLayoutState> {
  return {
    tools: {
      dock: 'left',
      size: 116,
      minSize: 56,
      maxSize: 268,
      defaultSize: 116,
      floatRect: { x: 16, y: 16, w: 124, h: 440 },
      zOrder: 11,
    },
    bin: {
      dock: 'left',
      size: 244,
      minSize: 200,
      maxSize: 400,
      defaultSize: 244,
      floatRect: { x: 152, y: 16, w: 256, h: 430 },
      zOrder: 12,
    },
    inspector: {
      dock: 'right',
      size: 304,
      minSize: 236,
      maxSize: 480,
      defaultSize: 304,
      floatRect: { x: 936, y: 16, w: 304, h: 480 },
      zOrder: 13,
    },
    timeline: {
      dock: 'bottom',
      size: 248,
      minSize: 116,
      maxSize: 520,
      defaultSize: 248,
      floatRect: { x: 90, y: 470, w: 980, h: 250 },
      zOrder: 14,
    },
  };
}

export const BUILTIN_WORKSPACE_PRESETS: WorkspacePreset[] = [
  {
    id: 'standard',
    name: '标准工作区',
    enName: 'Standard',
    desc: '经典左工具、中沙盘、右属性、底时间轴均衡布局',
    enDesc: 'Balanced left tools, center radar, right inspector, bottom timeline',
    builtin: true,
    binOpen: false,
    leftOpen: true,
    rightOpen: true,
    timelineExpanded: true,
    panels: basePanels(),
    notesSidebarWidth: 288,
    notesSplitRatio: 0.5,
    canvasWidgets: {},
  },
  {
    id: 'director',
    name: '导演剪辑台',
    enName: 'Director Cut',
    desc: '常驻素材与动作箱 + 加高双层多轨时间轴，适合编排 5 人战术',
    enDesc: 'Open Asset Bin + tall dual-sublane NLE timeline for full directing',
    builtin: true,
    binOpen: true,
    leftOpen: true,
    rightOpen: true,
    timelineExpanded: true,
    panels: {
      tools: { ...basePanels().tools, dock: 'left', size: 64 },
      bin: { ...basePanels().bin, dock: 'left', size: 248 },
      inspector: { ...basePanels().inspector, dock: 'right', size: 308 },
      timeline: { ...basePanels().timeline, dock: 'bottom', size: 320 },
    },
    notesSidebarWidth: 300,
    notesSplitRatio: 0.5,
    canvasWidgets: {},
  },
  {
    id: 'canvas_focus',
    name: '巨幕大沙盘',
    enName: 'Canvas Focus',
    desc: '最大化中央地图视野，收起右栏并精简时间轴，适合演示与讲解',
    enDesc: 'Maximize central map radar with slim tools and collapsed tracks',
    builtin: true,
    binOpen: false,
    leftOpen: true,
    rightOpen: false,
    timelineExpanded: false,
    panels: {
      tools: { ...basePanels().tools, dock: 'left', size: 58 },
      bin: { ...basePanels().bin, dock: 'left', size: 240 },
      inspector: { ...basePanels().inspector, dock: 'right', size: 280 },
      timeline: { ...basePanels().timeline, dock: 'bottom', size: 116 },
    },
    notesSidebarWidth: 260,
    notesSplitRatio: 0.5,
    canvasWidgets: {},
  },
  {
    id: 'floating_desk',
    name: '自由浮窗桌面',
    enName: 'Floating Studio',
    desc: '所有侧边面板转为可拖动、8 向缩放的独立悬浮窗口',
    enDesc: 'Undock panels into free-floating resizable Adobe-style windows',
    builtin: true,
    binOpen: false,
    leftOpen: true,
    rightOpen: true,
    timelineExpanded: true,
    panels: {
      tools: { ...basePanels().tools, dock: 'float', floatRect: { x: 14, y: 14, w: 120, h: 430 }, zOrder: 21 },
      bin: { ...basePanels().bin, dock: 'float', floatRect: { x: 146, y: 14, w: 256, h: 430 }, zOrder: 22 },
      inspector: { ...basePanels().inspector, dock: 'float', floatRect: { x: 920, y: 14, w: 304, h: 460 }, zOrder: 23 },
      timeline: { ...basePanels().timeline, dock: 'bottom', size: 236, zOrder: 20 },
    },
    notesSidebarWidth: 288,
    notesSplitRatio: 0.5,
    canvasWidgets: {},
  },
  {
    id: 'mirrored',
    name: '左手镜像',
    enName: 'Left-Handed',
    desc: '属性面板居左，工具栏与素材箱居右，适配左手操作习惯',
    enDesc: 'Inspector on left, tools and asset bin on right',
    builtin: true,
    binOpen: false,
    leftOpen: true,
    rightOpen: true,
    timelineExpanded: true,
    panels: {
      tools: { ...basePanels().tools, dock: 'right', size: 116 },
      bin: { ...basePanels().bin, dock: 'right', size: 244 },
      inspector: { ...basePanels().inspector, dock: 'left', size: 304 },
      timeline: { ...basePanels().timeline, dock: 'bottom', size: 248 },
    },
    notesSidebarWidth: 288,
    notesSplitRatio: 0.5,
    canvasWidgets: {},
  },
  {
    id: 'touch_tablet',
    name: '触屏导演布局',
    enName: 'Touch Studio',
    desc: '全宽沙盘 + 底部拇指工具坞 + 半屏抽屉属性与触控大时间轴',
    enDesc: 'Full-width canvas, bottom thumb tool dock, half-screen sheets & tall timeline',
    builtin: true,
    binOpen: false,
    leftOpen: false,
    rightOpen: false,
    timelineExpanded: true,
    panels: {
      tools: { ...basePanels().tools, dock: 'left', size: 116 },
      bin: { ...basePanels().bin, dock: 'left', size: 244 },
      inspector: { ...basePanels().inspector, dock: 'right', size: 304 },
      timeline: { ...basePanels().timeline, dock: 'bottom', size: 236 },
    },
    notesSidebarWidth: 288,
    notesSplitRatio: 0.5,
    canvasWidgets: {},
  },
];

interface PersistedWorkspace {
  activePresetId: string;
  customPresets: WorkspacePreset[];
  binOpen: boolean;
  timelineExpanded: boolean;
  panels: Record<WorkspacePanelId, PanelLayoutState>;
  notesSidebarWidth: number;
  notesSplitRatio: number;
  canvasWidgets: Partial<Record<CanvasWidgetId, CanvasWidgetLayout>>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sanitizePanels(raw: unknown): Record<WorkspacePanelId, PanelLayoutState> {
  const fallback = basePanels();
  if (!raw || typeof raw !== 'object') return fallback;
  const src = raw as Partial<Record<WorkspacePanelId, Partial<PanelLayoutState>>>;
  (['tools', 'bin', 'inspector', 'timeline'] as WorkspacePanelId[]).forEach((id) => {
    const item = src[id];
    if (!item || typeof item !== 'object') return;
    const def = fallback[id];
    const allowed = ALLOWED_DOCKS[id];
    const dock = item.dock && allowed.includes(item.dock) ? item.dock : def.dock;
    const size = typeof item.size === 'number' && Number.isFinite(item.size)
      ? clamp(item.size, def.minSize, def.maxSize)
      : def.size;
    const fr = item.floatRect;
    const floatRect: FloatRect =
      fr && typeof fr.x === 'number' && typeof fr.y === 'number' && typeof fr.w === 'number' && typeof fr.h === 'number'
        ? {
            x: Math.max(0, fr.x),
            y: Math.max(0, fr.y),
            w: clamp(fr.w, id === 'timeline' ? 400 : Math.max(56, def.minSize), 1600),
            h: clamp(fr.h, id === 'timeline' ? 120 : 180, 1000),
          }
        : def.floatRect;
    fallback[id] = {
      ...def,
      dock,
      size,
      floatRect,
      zOrder: typeof item.zOrder === 'number' && Number.isFinite(item.zOrder) ? item.zOrder : def.zOrder,
    };
  });
  return fallback;
}

function loadInitialWorkspace(): PersistedWorkspace {
  const def = BUILTIN_WORKSPACE_PRESETS[0];
  const initial: PersistedWorkspace = {
    activePresetId: def.id,
    customPresets: [],
    binOpen: def.binOpen,
    timelineExpanded: def.timelineExpanded,
    panels: clonePanels(def.panels),
    notesSidebarWidth: def.notesSidebarWidth,
    notesSplitRatio: def.notesSplitRatio,
    canvasWidgets: {},
  };
  if (typeof window === 'undefined' || !window.localStorage) return initial;
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    if (!parsed || typeof parsed !== 'object') return initial;
    const customPresets = Array.isArray(parsed.customPresets)
      ? parsed.customPresets
          .filter((p): p is WorkspacePreset => Boolean(p && typeof p.id === 'string' && typeof p.name === 'string' && !p.builtin))
          .map((p) => ({
            ...p,
            panels: sanitizePanels(p.panels),
            notesSidebarWidth: clamp(Number(p.notesSidebarWidth) || 288, 200, 460),
            notesSplitRatio: clamp(Number(p.notesSplitRatio) || 0.5, 0.25, 0.75),
            canvasWidgets: p.canvasWidgets && typeof p.canvasWidgets === 'object' ? p.canvasWidgets : {},
          }))
      : [];
    return {
      activePresetId: typeof parsed.activePresetId === 'string' ? parsed.activePresetId : def.id,
      customPresets,
      binOpen: typeof parsed.binOpen === 'boolean' ? parsed.binOpen : def.binOpen,
      timelineExpanded: typeof parsed.timelineExpanded === 'boolean' ? parsed.timelineExpanded : def.timelineExpanded,
      panels: sanitizePanels(parsed.panels),
      notesSidebarWidth: clamp(Number(parsed.notesSidebarWidth) || def.notesSidebarWidth, 200, 460),
      notesSplitRatio: clamp(Number(parsed.notesSplitRatio) || def.notesSplitRatio, 0.25, 0.75),
      canvasWidgets:
        parsed.canvasWidgets && typeof parsed.canvasWidgets === 'object' ? parsed.canvasWidgets : {},
    };
  } catch {
    return initial;
  }
}

function persistWorkspace(state: PersistedWorkspace) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function pickPersisted(s: WorkspaceLayoutState): PersistedWorkspace {
  return {
    activePresetId: s.activePresetId,
    customPresets: s.customPresets,
    binOpen: s.binOpen,
    timelineExpanded: s.timelineExpanded,
    panels: s.panels,
    notesSidebarWidth: s.notesSidebarWidth,
    notesSplitRatio: s.notesSplitRatio,
    canvasWidgets: s.canvasWidgets,
  };
}

export interface WorkspaceLayoutState extends PersistedWorkspace {
  maximizedPanel: WorkspacePanelId | 'canvas' | null;
  draggingPanel: WorkspacePanelId | null;

  applyPreset: (presetId: string) => void;
  setPanelDock: (panelId: WorkspacePanelId, dock: PanelDockZone, floatPos?: { x: number; y: number }) => void;
  setPanelSize: (panelId: WorkspacePanelId, size: number) => void;
  resetPanelSize: (panelId: WorkspacePanelId) => void;
  setPanelFloatRect: (panelId: WorkspacePanelId, patch: Partial<FloatRect>) => void;
  bringPanelToFront: (panelId: WorkspacePanelId) => void;
  setBinOpen: (open: boolean) => void;
  toggleBin: () => void;
  setTimelineExpanded: (expanded: boolean) => void;
  setMaximizedPanel: (target: WorkspacePanelId | 'canvas' | null) => void;
  toggleMaximizePanel: (target: WorkspacePanelId | 'canvas') => void;
  setDraggingPanel: (panelId: WorkspacePanelId | null) => void;
  setCanvasWidget: (id: CanvasWidgetId, patch: Partial<CanvasWidgetLayout>) => void;
  resetCanvasWidget: (id: CanvasWidgetId) => void;
  resetAllCanvasWidgets: () => void;
  setNotesSidebarWidth: (w: number) => void;
  setNotesSplitRatio: (r: number) => void;
  saveCustomPreset: (name: string) => WorkspacePreset | null;
  deleteCustomPreset: (presetId: string) => boolean;
  resetCurrentPreset: () => void;
}

const initial = loadInitialWorkspace();

export const useWorkspaceLayoutStore = create<WorkspaceLayoutState>((set, get) => ({
  ...initial,
  maximizedPanel: null,
  draggingPanel: null,

  applyPreset: (presetId) => {
    const state = get();
    const preset =
      BUILTIN_WORKSPACE_PRESETS.find((p) => p.id === presetId) ||
      state.customPresets.find((p) => p.id === presetId);
    if (!preset) return;
    const next: PersistedWorkspace = {
      activePresetId: preset.id,
      customPresets: state.customPresets,
      binOpen: preset.binOpen,
      timelineExpanded: preset.timelineExpanded,
      panels: clonePanels(preset.panels),
      notesSidebarWidth: preset.notesSidebarWidth,
      notesSplitRatio: preset.notesSplitRatio,
      canvasWidgets: structuredClone(preset.canvasWidgets || {}),
    };
    set({ ...next, maximizedPanel: null, draggingPanel: null });
    persistWorkspace(next);
    const studio = useStudioStore.getState();
    studio.setLeftPanelOpen(preset.leftOpen);
    studio.setRightPanelOpen(preset.rightOpen);
  },

  setPanelDock: (panelId, dock, floatPos) => {
    if (!ALLOWED_DOCKS[panelId].includes(dock)) return;
    set((s) => {
      const cur = s.panels[panelId];
      const maxZ = Math.max(...Object.values(s.panels).map((p) => p.zOrder), 20);
      const nextFloat = floatPos
        ? { ...cur.floatRect, x: Math.max(0, Math.round(floatPos.x)), y: Math.max(0, Math.round(floatPos.y)) }
        : cur.floatRect;
      const panels: Record<WorkspacePanelId, PanelLayoutState> = {
        ...s.panels,
        [panelId]: {
          ...cur,
          dock,
          floatRect: nextFloat,
          zOrder: dock === 'float' ? maxZ + 1 : cur.zOrder,
        },
      };
      const updated = { ...s, panels, draggingPanel: null };
      persistWorkspace(pickPersisted(updated));
      return { panels, draggingPanel: null };
    });
  },

  setPanelSize: (panelId, size) => {
    set((s) => {
      const cur = s.panels[panelId];
      const clamped = Math.round(clamp(size, cur.minSize, cur.maxSize));
      if (clamped === cur.size) return s;
      const panels = {
        ...s.panels,
        [panelId]: { ...cur, size: clamped },
      };
      const updated = { ...s, panels };
      persistWorkspace(pickPersisted(updated));
      return { panels };
    });
  },

  resetPanelSize: (panelId) => {
    set((s) => {
      const cur = s.panels[panelId];
      const panels = {
        ...s.panels,
        [panelId]: { ...cur, size: cur.defaultSize },
      };
      const updated = { ...s, panels };
      persistWorkspace(pickPersisted(updated));
      return { panels };
    });
  },

  setPanelFloatRect: (panelId, patch) => {
    set((s) => {
      const cur = s.panels[panelId];
      const fr = cur.floatRect;
      const minW = panelId === 'timeline' ? 400 : Math.max(56, cur.minSize);
      const minH = panelId === 'timeline' ? 120 : 180;
      const nextRect: FloatRect = {
        x: Math.round(Math.max(0, patch.x ?? fr.x)),
        y: Math.round(Math.max(0, patch.y ?? fr.y)),
        w: Math.round(clamp(patch.w ?? fr.w, minW, 1600)),
        h: Math.round(clamp(patch.h ?? fr.h, minH, 1000)),
      };
      const panels = {
        ...s.panels,
        [panelId]: { ...cur, floatRect: nextRect },
      };
      const updated = { ...s, panels };
      persistWorkspace(pickPersisted(updated));
      return { panels };
    });
  },

  bringPanelToFront: (panelId) => {
    set((s) => {
      const maxZ = Math.max(...Object.values(s.panels).map((p) => p.zOrder), 20);
      if (s.panels[panelId].zOrder === maxZ) return s;
      const panels = {
        ...s.panels,
        [panelId]: { ...s.panels[panelId], zOrder: maxZ + 1 },
      };
      const updated = { ...s, panels };
      persistWorkspace(pickPersisted(updated));
      return { panels };
    });
  },

  setBinOpen: (binOpen) => {
    set((s) => {
      const updated = { ...s, binOpen };
      persistWorkspace(pickPersisted(updated));
      return { binOpen };
    });
  },

  toggleBin: () => {
    const next = !get().binOpen;
    get().setBinOpen(next);
  },

  setTimelineExpanded: (timelineExpanded) => {
    set((s) => {
      const updated = { ...s, timelineExpanded };
      persistWorkspace(pickPersisted(updated));
      return { timelineExpanded };
    });
  },

  setMaximizedPanel: (maximizedPanel) => set({ maximizedPanel }),

  toggleMaximizePanel: (target) => {
    set((s) => ({ maximizedPanel: s.maximizedPanel === target ? null : target }));
  },

  setDraggingPanel: (draggingPanel) => set({ draggingPanel }),

  setCanvasWidget: (id, patch) => {
    set((s) => {
      const prev = s.canvasWidgets[id] || { dx: 0, dy: 0 };
      const canvasWidgets: Partial<Record<CanvasWidgetId, CanvasWidgetLayout>> = {
        ...s.canvasWidgets,
        [id]: {
          dx: Math.round(patch.dx ?? prev.dx),
          dy: Math.round(patch.dy ?? prev.dy),
          ...(patch.width !== undefined || prev.width !== undefined
            ? { width: Math.round(clamp(patch.width ?? prev.width ?? 260, 160, 520)) }
            : {}),
          ...(patch.collapsed !== undefined || prev.collapsed !== undefined
            ? { collapsed: patch.collapsed ?? prev.collapsed }
            : {}),
        },
      };
      const updated = { ...s, canvasWidgets };
      persistWorkspace(pickPersisted(updated));
      return { canvasWidgets };
    });
  },

  resetCanvasWidget: (id) => {
    set((s) => {
      const next = { ...s.canvasWidgets };
      delete next[id];
      const updated = { ...s, canvasWidgets: next };
      persistWorkspace(pickPersisted(updated));
      return { canvasWidgets: next };
    });
  },

  resetAllCanvasWidgets: () => {
    set((s) => {
      const updated = { ...s, canvasWidgets: {} };
      persistWorkspace(pickPersisted(updated));
      return { canvasWidgets: {} };
    });
  },

  setNotesSidebarWidth: (w) => {
    set((s) => {
      const notesSidebarWidth = Math.round(clamp(w, 200, 460));
      const updated = { ...s, notesSidebarWidth };
      persistWorkspace(pickPersisted(updated));
      return { notesSidebarWidth };
    });
  },

  setNotesSplitRatio: (r) => {
    set((s) => {
      const notesSplitRatio = Math.round(clamp(r, 0.25, 0.75) * 1000) / 1000;
      const updated = { ...s, notesSplitRatio };
      persistWorkspace(pickPersisted(updated));
      return { notesSplitRatio };
    });
  },

  saveCustomPreset: (name) => {
    const clean = name.trim();
    if (!clean) return null;
    const s = get();
    const studio = useStudioStore.getState();
    const preset: WorkspacePreset = {
      id: `ws-${Date.now().toString(36)}`,
      name: clean,
      enName: clean,
      desc: '自定义保存的工作区布局',
      enDesc: 'Custom saved workspace layout',
      builtin: false,
      binOpen: s.binOpen,
      leftOpen: studio.leftPanelOpen,
      rightOpen: studio.rightPanelOpen,
      timelineExpanded: s.timelineExpanded,
      panels: clonePanels(s.panels),
      notesSidebarWidth: s.notesSidebarWidth,
      notesSplitRatio: s.notesSplitRatio,
      canvasWidgets: structuredClone(s.canvasWidgets),
    };
    const customPresets = [...s.customPresets.slice(-11), preset];
    const updated = { ...s, activePresetId: preset.id, customPresets };
    set({ activePresetId: preset.id, customPresets });
    persistWorkspace(pickPersisted(updated));
    return preset;
  },

  deleteCustomPreset: (presetId) => {
    const s = get();
    if (!s.customPresets.some((p) => p.id === presetId)) return false;
    const customPresets = s.customPresets.filter((p) => p.id !== presetId);
    const activePresetId = s.activePresetId === presetId ? 'standard' : s.activePresetId;
    const updated = { ...s, customPresets, activePresetId };
    set({ customPresets, activePresetId });
    persistWorkspace(pickPersisted(updated));
    return true;
  },

  resetCurrentPreset: () => {
    const s = get();
    const target =
      BUILTIN_WORKSPACE_PRESETS.find((p) => p.id === s.activePresetId) ||
      s.customPresets.find((p) => p.id === s.activePresetId) ||
      BUILTIN_WORKSPACE_PRESETS[0];
    s.applyPreset(target.id);
  },
}));
