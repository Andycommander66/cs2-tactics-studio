import { afterEach, expect, it, vi } from 'vitest';
import { useStudioStore } from '../store/useStudioStore';

const initial = useStudioStore.getState();
afterEach(() => {
  vi.unstubAllGlobals();
  useStudioStore.setState(initial, true);
});

it('keeps other frames’ boards and persists only committed drags, undo and redo', () => {
  const other = { ...initial.strats[0], id: 'other-frame', title: '最新修改' };
  let raw = JSON.stringify([other]);
  const setItem = vi.fn((_key: string, value: string) => { raw = value; });
  vi.stubGlobal('window', { innerWidth: 660, localStorage: { getItem: () => raw, setItem } });
  const doc = { ...initial.strats[0], id: 'legacy', title: '原版', extra: 'keep' };
  initial.addOrActivateStrat(doc, false);
  for (let i = 1; i <= 80; i++) {
    initial.updateActiveStrat(prev => ({ ...prev, title: String(i) }), 'preview');
  }
  expect(setItem).not.toHaveBeenCalled();
  initial.commitStratSnapshot(doc);
  expect(setItem).toHaveBeenCalledTimes(1);
  expect(JSON.parse(raw)[1]).toMatchObject({ title: '80', extra: 'keep' });
  initial.undoStrat();
  expect(JSON.parse(raw)).toEqual([other, doc]);
  initial.redoStrat();
  expect(JSON.parse(raw)[1].title).toBe('80');
  initial.updateActiveStrat(prev => ({ ...prev, title: '改名' }), false);
  expect(JSON.parse(raw)[1].title).toBe('改名');
  initial.deleteCustomStrat(doc.id);
  expect(JSON.parse(raw)).toEqual([other]);
});

it('pauses and exposes drawing tools when editing an embedded presentation', () => {
  vi.stubGlobal('window', { innerWidth: 660 });
  initial.setStratViewMode('present');
  initial.setLeftPanelOpen(false);
  initial.setIsPlaying(true);
  initial.setStratViewMode('edit');
  expect(useStudioStore.getState()).toMatchObject({
    isPlaying: false, leftPanelOpen: true, rightPanelOpen: false,
  });
});
