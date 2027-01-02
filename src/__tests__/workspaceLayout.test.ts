import { beforeEach, describe, expect, it } from 'vitest';
import {
  BUILTIN_WORKSPACE_PRESETS,
  useWorkspaceLayoutStore,
} from '../store/useWorkspaceLayoutStore';
import { useStudioStore } from '../store/useStudioStore';

describe('Adobe Modular Workspace Layout Store', () => {
  beforeEach(() => {
    useWorkspaceLayoutStore.getState().applyPreset('standard');
    useWorkspaceLayoutStore.getState().setMaximizedPanel(null);
  });

  it('switches cleanly between all 6 built-in Adobe workspace presets', () => {
    const names = BUILTIN_WORKSPACE_PRESETS.map((p) => p.id);
    expect(names).toEqual(['standard', 'director', 'canvas_focus', 'floating_desk', 'mirrored', 'touch_tablet']);

    // Director Cut opens Asset Bin and expands tall timeline
    useWorkspaceLayoutStore.getState().applyPreset('director');
    let ws = useWorkspaceLayoutStore.getState();
    expect(ws.activePresetId).toBe('director');
    expect(ws.binOpen).toBe(true);
    expect(ws.timelineExpanded).toBe(true);
    expect(ws.panels.timeline.size).toBeGreaterThan(280);

    // Canvas Focus collapses right panel and timeline tracks
    useWorkspaceLayoutStore.getState().applyPreset('canvas_focus');
    ws = useWorkspaceLayoutStore.getState();
    expect(ws.timelineExpanded).toBe(false);
    expect(useStudioStore.getState().rightPanelOpen).toBe(false);

    // Floating Studio undocks side panels into float windows
    useWorkspaceLayoutStore.getState().applyPreset('floating_desk');
    ws = useWorkspaceLayoutStore.getState();
    expect(ws.panels.tools.dock).toBe('float');
    expect(ws.panels.inspector.dock).toBe('float');

    // Mirrored flips tools to right and inspector to left
    useWorkspaceLayoutStore.getState().applyPreset('mirrored');
    ws = useWorkspaceLayoutStore.getState();
    expect(ws.panels.inspector.dock).toBe('left');
    expect(ws.panels.tools.dock).toBe('right');

    // Touch Studio closes side docks and gives comfortable timeline height
    useWorkspaceLayoutStore.getState().applyPreset('touch_tablet');
    ws = useWorkspaceLayoutStore.getState();
    expect(ws.activePresetId).toBe('touch_tablet');
    expect(useStudioStore.getState().leftPanelOpen).toBe(false);
    expect(useStudioStore.getState().rightPanelOpen).toBe(false);
    expect(ws.timelineExpanded).toBe(true);
    expect(ws.panels.timeline.size).toBe(236);
  });

  it('enforces allowed dock zones, clamps panel dimensions, and manages z-order', () => {
    const store = useWorkspaceLayoutStore.getState();

    // Tools cannot dock top/bottom (ignored safely)
    store.setPanelDock('tools', 'top');
    expect(useWorkspaceLayoutStore.getState().panels.tools.dock).toBe('left');

    // Timeline can dock top or float, cannot dock left
    store.setPanelDock('timeline', 'left');
    expect(useWorkspaceLayoutStore.getState().panels.timeline.dock).toBe('bottom');
    store.setPanelDock('timeline', 'top');
    expect(useWorkspaceLayoutStore.getState().panels.timeline.dock).toBe('top');

    // Panel size clamping
    store.setPanelSize('inspector', 9999);
    expect(useWorkspaceLayoutStore.getState().panels.inspector.size).toBe(480);
    store.setPanelSize('inspector', 10);
    expect(useWorkspaceLayoutStore.getState().panels.inspector.size).toBe(236);

    // Float + z-order bringing to front
    store.setPanelDock('tools', 'float', { x: 40, y: 50 });
    store.setPanelDock('bin', 'float', { x: 90, y: 80 });
    const zBin = useWorkspaceLayoutStore.getState().panels.bin.zOrder;
    useWorkspaceLayoutStore.getState().bringPanelToFront('tools');
    expect(useWorkspaceLayoutStore.getState().panels.tools.zOrder).toBeGreaterThan(zBin);

    // Notes sidebar & split clamping
    store.setNotesSidebarWidth(900);
    expect(useWorkspaceLayoutStore.getState().notesSidebarWidth).toBe(460);
    store.setNotesSplitRatio(0.05);
    expect(useWorkspaceLayoutStore.getState().notesSplitRatio).toBe(0.25);
  });

  it('saves, reapplies, deletes custom presets and tracks draggable canvas HUD offsets', () => {
    const store = useWorkspaceLayoutStore.getState();
    store.setPanelSize('inspector', 360);
    store.setCanvasWidget('phaseCard', { dx: -40, dy: -24, width: 340 });

    const saved = store.saveCustomPreset('双屏剪辑');
    expect(saved).not.toBeNull();
    expect(useWorkspaceLayoutStore.getState().activePresetId).toBe(saved!.id);

    // Apply standard -> offsets & inspector width reset
    store.applyPreset('standard');
    expect(useWorkspaceLayoutStore.getState().panels.inspector.size).toBe(304);
    expect(useWorkspaceLayoutStore.getState().canvasWidgets.phaseCard).toBeUndefined();

    // Reapply custom preset -> restores exact state
    store.applyPreset(saved!.id);
    expect(useWorkspaceLayoutStore.getState().panels.inspector.size).toBe(360);
    expect(useWorkspaceLayoutStore.getState().canvasWidgets.phaseCard).toMatchObject({
      dx: -40,
      dy: -24,
      width: 340,
    });

    // Reset HUD widgets only
    store.resetAllCanvasWidgets();
    expect(useWorkspaceLayoutStore.getState().canvasWidgets).toEqual({});

    // Delete custom preset falls back to standard
    expect(store.deleteCustomPreset(saved!.id)).toBe(true);
    expect(useWorkspaceLayoutStore.getState().activePresetId).toBe('standard');
  });
});
