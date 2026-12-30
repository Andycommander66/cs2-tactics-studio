import { beforeEach, describe, expect, it } from 'vitest';
import { BUILTIN_DEMO_IDS, useStudioStore } from '../store/useStudioStore';
import { decodeStratFromHash, encodeStratToHash } from '../utils/demoLoader';
import { MIRAGE_SHOWCASE_DEMO } from '../data/demos/mirageShowcase';
import type { ReplayDemo } from '../types/replay';

describe('Uploaded Demo Management & Strat Board Selection / Aim-Point UX', () => {
  beforeEach(() => {
    const s = useStudioStore.getState();
    const firstStratId = s.strats[0].id;
    s.selectStrat(firstStratId);
    s.setStratViewMode('edit');
    s.selectDemo(MIRAGE_SHOWCASE_DEMO.id);
  });

  it('imports, prevents ID collision, renames, protects built-ins, and deletes uploaded demos safely', () => {
    const s = useStudioStore.getState();
    const baseCount = s.demos.length;

    // Built-ins cannot be renamed or deleted
    expect(s.renameCustomDemo(MIRAGE_SHOWCASE_DEMO.id, 'Hack')).toBe(false);
    expect(s.deleteCustomDemo(MIRAGE_SHOWCASE_DEMO.id)).toBe(false);

    // Uploading a file with colliding built-in ID gets a unique custom ID
    const upload: ReplayDemo = {
      ...structuredClone(MIRAGE_SHOWCASE_DEMO),
      id: MIRAGE_SHOWCASE_DEMO.id,
      title: 'My Scrim Demo',
    };
    const saved = s.importCustomDemo(upload, 'scrim.cstec.json.gz');
    expect(BUILTIN_DEMO_IDS.has(saved.id)).toBe(false);
    expect(saved.id).not.toBe(MIRAGE_SHOWCASE_DEMO.id);
    expect(useStudioStore.getState().demos.length).toBe(baseCount + 1);
    expect(useStudioStore.getState().activeDemoId).toBe(saved.id);

    // Rename succeeds and blank rename is rejected
    expect(useStudioStore.getState().renameCustomDemo(saved.id, '   ')).toBe(false);
    expect(useStudioStore.getState().renameCustomDemo(saved.id, 'FinalvsNAVI')).toBe(true);
    expect(useStudioStore.getState().demos.find((d) => d.id === saved.id)?.title).toBe('FinalvsNAVI');

    // Deleting active custom demo falls back cleanly to an existing demo
    expect(useStudioStore.getState().deleteCustomDemo(saved.id)).toBe(true);
    expect(useStudioStore.getState().demos.length).toBe(baseCount);
    expect(useStudioStore.getState().activeDemoId).not.toBe(saved.id);
    expect(useStudioStore.getState().isPlaying).toBe(false);
  });

  it('selects animated utilities independently, persists aim-point notes, and bridges to/from lineups', () => {
    const store = useStudioStore.getState();
    const board = store.createNewStrat('de_mirage');
    const utilId = 'u-test-smoke';
    store.updateActiveStrat((prev) => ({
      ...prev,
      utilities: [
        {
          id: utilId,
          type: 'smoke',
          actorId: prev.actors[0].id,
          tThrow: 4.5,
          flightSec: 1.8,
          durationSec: 18,
          from: [100, 100, 0],
          to: [400, 300, 0],
          label: 'Stairs Smoke',
        },
      ],
    }));

    // Selecting utility clears actor/waypoint selection cleanly
    useStudioStore.getState().setSelectedUtilityId(utilId);
    let st = useStudioStore.getState();
    expect(st.selectedUtilityId).toBe(utilId);
    expect(st.selectedActorId).toBeNull();
    expect(st.selectedWaypointIdx).toBeNull();

    // Attach aim-point metadata and verify round-trip serialization
    st.updateActiveStrat((prev) => ({
      ...prev,
      utilities: prev.utilities.map((u) =>
        u.id === utilId
          ? { ...u, throwType: 'jumpthrow', note: 'Stand corner, aim top antenna.' }
          : u
      ),
    }));
    const updatedBoard = useStudioStore.getState().strats.find((x) => x.id === board.id)!;
    const decoded = decodeStratFromHash(encodeStratToHash(updatedBoard));
    expect(decoded?.utilities[0].throwType).toBe('jumpthrow');
    expect(decoded?.utilities[0].note).toBe('Stand corner, aim top antenna.');

    // Sync utility -> permanent lineup pin and verify fields copied
    useStudioStore.getState().syncUtilityToLineup(utilId);
    st = useStudioStore.getState();
    const boardAfterSync = st.strats.find((x) => x.id === board.id)!;
    expect(boardAfterSync.lineups).toHaveLength(1);
    expect(boardAfterSync.lineups[0].note).toBe('Stand corner, aim top antenna.');
    expect(boardAfterSync.lineups[0].throwType).toBe('jumpthrow');
    expect(st.selectedLineupId).toBe(boardAfterSync.lineups[0].id);

    // Convert lineup -> animated utility
    useStudioStore.getState().convertLineupToUtility(boardAfterSync.lineups[0].id);
    const boardAfterConvert = useStudioStore.getState().strats.find((x) => x.id === board.id)!;
    expect(boardAfterConvert.utilities).toHaveLength(2);
    expect(useStudioStore.getState().selectedUtilityId).toBe(boardAfterConvert.utilities[1].id);

    // Cleanup
    useStudioStore.getState().deleteCustomStrat(board.id);
  });

  it('selects and deletes individual movement waypoints safely without deleting the player', () => {
    const store = useStudioStore.getState();
    const board = store.createNewStrat('de_dust2');
    const actorId = board.actors[0].id;
    store.updateActiveStrat((prev) => ({
      ...prev,
      actors: prev.actors.map((a) =>
        a.id === actorId
          ? {
              ...a,
              keyframes: [
                { t: 0, x: 0, y: 0, z: 0 },
                { t: 2.5, x: 200, y: 100, z: 0 },
                { t: 5, x: 400, y: 200, z: 0 },
              ],
            }
          : a
      ),
    }));

    // Select waypoint #2 (index 1) and delete via batchDeleteSelected
    useStudioStore.getState().setSelectedActorId(actorId, 1);
    expect(useStudioStore.getState().selectedWaypointIdx).toBe(1);
    useStudioStore.getState().batchDeleteSelected();

    let actor = useStudioStore.getState().strats.find((x) => x.id === board.id)!.actors.find((a) => a.id === actorId)!;
    expect(actor.keyframes).toHaveLength(2);
    expect(actor.keyframes.map((k) => k.t)).toEqual([0, 5]);

    // Undo restores the waypoint cleanly
    useStudioStore.getState().undoStrat();
    actor = useStudioStore.getState().strats.find((x) => x.id === board.id)!.actors.find((a) => a.id === actorId)!;
    expect(actor.keyframes).toHaveLength(3);

    // Deleting when only 1 keyframe remains is a safe no-op
    useStudioStore.getState().updateActiveStrat((prev) => ({
      ...prev,
      actors: prev.actors.map((a) =>
        a.id === actorId ? { ...a, keyframes: [{ t: 0, x: 0, y: 0, z: 0 }] } : a
      ),
    }));
    useStudioStore.getState().setSelectedActorId(actorId, 0);
    expect(useStudioStore.getState().deleteSelectedWaypoint()).toBe(false);
    useStudioStore.getState().batchDeleteSelected();
    actor = useStudioStore.getState().strats.find((x) => x.id === board.id)!.actors.find((a) => a.id === actorId)!;
    expect(actor).toBeDefined();
    expect(actor.keyframes).toHaveLength(1);

    // Selecting a drawing does not corrupt selectedActorId
    useStudioStore.getState().updateActiveStrat((prev) => ({
      ...prev,
      drawings: [{ id: 'dr-1', kind: 'text', color: '#fff', x: 0, y: 0, text: 'Note' }],
    }));
    useStudioStore.getState().setSelectedIds(['dr-1']);
    expect(useStudioStore.getState().selectedDrawingId).toBe('dr-1');
    expect(useStudioStore.getState().selectedActorId).toBeNull();

    useStudioStore.getState().deleteCustomStrat(board.id);
  });
});
