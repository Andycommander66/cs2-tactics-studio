import { describe, expect, it, beforeEach } from 'vitest';
import { MAP_FORMATIONS } from '../data/formations';
import { MAP_LIST } from '../data/maps';
import { useStudioStore } from '../store/useStudioStore';
import { decodeStratFromHash, encodeStratToHash } from '../utils/demoLoader';

import { PRO_LINEUPS } from '../data/proLineups';

describe('Strat Store, Formations, Undo/Redo & Serialization', () => {
  beforeEach(() => {
    const firstStratId = useStudioStore.getState().strats[0].id;
    useStudioStore.getState().selectStrat(firstStratId);
    useStudioStore.getState().setStratViewMode('edit');
  });

  it('creates custom strats, inserts pro lineups & utilities cleanly, and deletes custom strats safely', () => {
    const baseCount = useStudioStore.getState().strats.length;
    const created = useStudioStore.getState().createNewStrat('de_overpass');
    expect(useStudioStore.getState().strats.length).toBe(baseCount + 1);
    expect(created.map).toBe('de_overpass');
    expect(created.actors).toHaveLength(5);

    const sampleLineup = PRO_LINEUPS.de_overpass[0];
    useStudioStore.getState().insertProLineup(sampleLineup, false);
    useStudioStore.getState().insertProLineup(sampleLineup, true);

    const updated = useStudioStore.getState().strats.find((s) => s.id === created.id)!;
    expect(updated.lineups).toHaveLength(1);
    expect(updated.utilities).toHaveLength(1);

    useStudioStore.getState().deleteCustomStrat(created.id);
    expect(useStudioStore.getState().strats.length).toBe(baseCount);
  });

  it('applies 5-player T/CT formations across every map with valid world positions', () => {
    for (const m of MAP_LIST) {
      const presets = MAP_FORMATIONS[m.id];
      expect(presets.length).toBeGreaterThanOrEqual(2);
      useStudioStore.setState((s) => ({
        strats: s.strats.map((st) => (st.id === s.activeStratId ? { ...st, map: m.id } : st)),
        mapId: m.id,
      }));
      useStudioStore.getState().applyFormation(presets[0].id);
      const cur = useStudioStore.getState().strats.find((st) => st.id === useStudioStore.getState().activeStratId)!;
      expect(cur.actors).toHaveLength(5);
      for (const a of cur.actors) {
        expect(Number.isFinite(a.keyframes[0].x)).toBe(true);
        expect(Number.isFinite(a.keyframes[0].y)).toBe(true);
      }
    }
  });

  it('supports multi-step undo/redo across mutations, commitStratSnapshot, duplicate, and batchDelete', () => {
    const store = useStudioStore.getState();
    const initialId = store.createNewStrat('de_mirage').id;
    const getCur = () => useStudioStore.getState().strats.find((s) => s.id === initialId)!;
    const origTitle = getCur().title;
    const origActorCount = getCur().actors.length;

    // Simulated continuous drag -> single snapshot commit
    const beforeDoc = getCur();
    store.updateActiveStrat((prev) => ({ ...prev, title: 'Dragged Title' }), false);
    expect(useStudioStore.getState().stratUndoStack).toHaveLength(0);
    store.commitStratSnapshot(beforeDoc);
    expect(useStudioStore.getState().stratUndoStack).toHaveLength(1);
    expect(getCur().title).toBe('Dragged Title');

    // Duplicate & Batch Delete selected actor
    const firstActorId = getCur().actors[0].id;
    useStudioStore.getState().setSelectedIds([firstActorId]);
    useStudioStore.getState().duplicateSelected();
    expect(getCur().actors).toHaveLength(origActorCount + 1);

    useStudioStore.getState().batchDeleteSelected();
    expect(getCur().actors).toHaveLength(origActorCount);

    // Undo back through delete -> duplicate -> drag commit
    useStudioStore.getState().undoStrat();
    expect(getCur().actors).toHaveLength(origActorCount + 1);
    useStudioStore.getState().undoStrat();
    expect(getCur().actors).toHaveLength(origActorCount);
    useStudioStore.getState().undoStrat();
    expect(getCur().title).toBe(origTitle);

    // Redo forward restores
    useStudioStore.getState().redoStrat();
    expect(getCur().title).toBe('Dragged Title');
  });

  it('round-trips complete StratDocument through JSON and URL hash compression losslessly', () => {
    const cur = useStudioStore.getState().strats.find((s) => s.id === useStudioStore.getState().activeStratId)!;
    const hash = encodeStratToHash(cur);
    const decoded = decodeStratFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded).toEqual(cur);

    const jsonRoundTrip = JSON.parse(JSON.stringify(cur));
    expect(jsonRoundTrip).toEqual(cur);
  });
});
