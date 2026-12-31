import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudioStore } from '../store/useStudioStore';
import type { TacticalNoteDoc } from '../types/notes';
import {
  buildNoteTemplate, deleteSyncedNote, loadAllNotes, readLocalHiddenMap, readLocalNotes,
  saveAndSyncNote, setTemplateRemoved, writeLocalHiddenMap, writeLocalNotes,
} from '../utils/notesSync';

const initial = useStudioStore.getState();
const storage = new Map<string,string>();
const builtin: TacticalNoteDoc = {
  slug: 'dust2', title: 'Dust II', map: 'de_dust2', tags: [], updatedAt: '2026-01-01',
  source: 'builtin', summary: '', content: '# Dust II',
};
const request = vi.fn<typeof fetch>();

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('window', {
    location: { search: '', pathname: '/' }, innerWidth: 1260, dispatchEvent: vi.fn(),
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k,v),
      removeItem: (k: string) => storage.delete(k),
    },
  });
  vi.stubGlobal('BroadcastChannel', undefined);
  request.mockReset();
  vi.stubGlobal('fetch', request);
});
afterEach(() => {
  vi.unstubAllGlobals();
  useStudioStore.setState(initial, true);
});

describe('Note removal respects origin', () => {
  it('starts blank notes empty and provides localized examples', () => {
    for (const lang of ['zh','en'] as const) expect(buildNoteTemplate('blank','general',lang)).toBe('');
    for (const kind of ['exec','review','defense'] as const) {
      expect(buildNoteTemplate(kind,'de_dust2','en')).toMatch(/^# Dust II /);
      expect(buildNoteTemplate(kind,'de_dust2','zh')).toContain('炙热沙城');
    }
  });

  it('keeps local-only saves in the browser even if an API is configured', async () => {
    storage.set('cs2_force_sync_api','1');
    const res = await saveAndSyncNote(builtin,{ localOnly:true });
    expect(res).toEqual({ ok:true,syncedTo:'local' });
    expect(readLocalNotes()[0].content).toContain('Dust II');
    expect(request).not.toHaveBeenCalled();
  });
  it('keeps undated legacy notes readable and sorts them after dated notes', async () => {
    request.mockImplementation(async input => {
      if (String(input).includes('manifest')) return Response.json([
        { slug: 'mirage', title: 'Mirage' }, builtin, { slug: 'ancient', title: 'Ancient' },
      ]);
      if (String(input).includes('capabilities')) return Response.json({ syncApi: false });
      return new Response('# Legacy');
    });
    const { notes } = await loadAllNotes();
    expect(notes.map(note => note.slug)).toEqual(['dust2', 'ancient', 'mirage']);
    expect(notes[1].content).toBe('# Legacy');
  });
  it('removes and restores a static map without deleting site data', async () => {
    request.mockImplementation(async input => {
      if (String(input).includes('manifest')) return Response.json([builtin]);
      if (String(input).includes('capabilities')) return Response.json({syncApi:false});
      return new Response(builtin.content);
    });
    expect((await loadAllNotes()).notes).toHaveLength(1);
    expect((await deleteSyncedNote(builtin)).ok).toBe(true);
    const loaded = await loadAllNotes();
    expect(loaded.notes).toHaveLength(0);
    expect(loaded.removed[0].slug).toBe('dust2');
    expect(setTemplateRemoved('dust2', false)).toBe(true);
    expect((await loadAllNotes()).notes[0].content).toBe(builtin.content);
    expect(request.mock.calls.every(([,opts]) => !opts?.method)).toBe(true);
  });

  it('deletes a local draft without sending DELETE or touching a different draft', async () => {
    const local = { ...builtin, source: 'local' as const };
    writeLocalNotes([local, { ...local, slug: 'second' }]);
    writeLocalHiddenMap({ dust2:true, second:true });
    expect((await deleteSyncedNote(local)).ok).toBe(true);
    expect(readLocalNotes().map(n => n.slug)).toEqual(['second']);
    expect(readLocalHiddenMap()).toEqual({second:true});
    expect(request).not.toHaveBeenCalled();
  });

  it('keeps the mirror and visibility until the server confirms success', async () => {
    const server = { ...builtin, source: 'server' as const };
    writeLocalNotes([server]);
    writeLocalHiddenMap({ dust2:true });
    request.mockResolvedValueOnce(new Response('denied', { status:401 }))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response('not found', { status:404 }))
      .mockResolvedValueOnce(new Response('<html>login</html>'))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    for (let i=0; i<4; i++) {
      expect((await deleteSyncedNote(server)).ok).toBe(false);
      expect(readLocalNotes()).toEqual([server]);
      expect(readLocalHiddenMap()).toEqual({ dust2:true });
    }
    expect((await deleteSyncedNote(server)).ok).toBe(true);
    expect(readLocalNotes()).toEqual([]);
    expect(readLocalHiddenMap()).toEqual({});
    expect(request).toHaveBeenLastCalledWith('/api/notes/dust2', expect.objectContaining({method:'DELETE'}));
  });

  it('does not reintroduce deleted server notes as local drafts', async () => {
    storage.set('cs2_force_sync_api','1');
    writeLocalNotes([{ ...builtin, source:'server' }, { ...builtin, source:'local', slug:'unsynced' }]);
    request.mockResolvedValueOnce(Response.json({ok:true,notes:[]}));
    expect((await loadAllNotes()).notes.map(n => n.slug)).toEqual(['unsynced']);
  });

  it('protects system routes and reports a failed local save', async () => {
    for (const slug of ['index','editor','tactics','api-and-schema','../x']) {
      expect((await deleteSyncedNote({slug,source:'server'})).ok).toBe(false);
    }
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValue(Response.json({syncApi:false}));
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw Error('full'); });
    expect((await saveAndSyncNote(builtin)).ok).toBe(false);
  });
});

describe('Board management', () => {
  it('forks a template once, at drag commit, and keeps undo and redo on the copy', () => {
    const template = initial.strats[0];
    initial.selectStrat(template.id);
    initial.updateActiveStrat(doc => ({ ...doc, duration: doc.duration + 1 }), 'preview');
    expect(useStudioStore.getState().activeStratId).toBe(template.id);
    expect(storage.size).toBe(0);
    initial.commitStratSnapshot(template);
    const copy = useStudioStore.getState().activeStratId;
    expect(copy).not.toBe(template.id);
    expect(useStudioStore.getState().strats[0]).toEqual(template);
    const stored = () => JSON.parse(storage.get('cs2_tactics_custom_strats_v1')!);
    expect(stored()).toHaveLength(1);
    initial.undoStrat();
    expect(stored()[0]).toMatchObject({id:copy,duration:template.duration});
    initial.redoStrat();
    expect(stored()[0]).toMatchObject({id:copy,duration:template.duration + 1});
    initial.renameBoard(copy, 'Practice');
    expect(stored()).toHaveLength(1);
  });

  it('keeps selection and history when removing a different board and resets both when deleting the active board', () => {
    const a = initial.createNewStrat('de_dust2');
    const b = initial.createNewStrat('de_mirage');
    initial.renameBoard(b.id,'Updated');
    initial.setStratCurrentTime(8);
    const before = useStudioStore.getState();
    expect(before.stratUndoStack).toHaveLength(1);
    expect(initial.deleteCustomStrat(a.id)).toBe(true);
    expect(useStudioStore.getState()).toMatchObject({
      activeStratId:b.id, selectedActorId:before.selectedActorId, stratCurrentTime:8, stratUndoStack:before.stratUndoStack,
    });
    expect(initial.deleteCustomStrat(b.id)).toBe(true);
    initial.undoStrat();
    expect(useStudioStore.getState()).toMatchObject({stratCurrentTime:0, stratUndoStack:[], stratRedoStack:[]});
    expect(initial.deleteCustomStrat(initial.strats[0].id)).toBe(false);
    expect(JSON.parse(storage.get('cs2_tactics_custom_strats_v1')!)).toEqual([]);
  });
});
