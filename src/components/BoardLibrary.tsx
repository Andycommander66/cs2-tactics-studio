import { useState } from 'react';
import { Check, Copy, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { CS_MAPS } from '../data/maps';
import { BUILTIN_STRAT_IDS, useStudioStore } from '../store/useStudioStore';
import { boardId } from '../engine/boardSetup';
import type { StratDocument } from '../types/strat';
import { ConfirmDelete, StudioDialog } from './StudioDialog';

export function copyBoard(board: StratDocument, en: boolean) {
  const s = useStudioStore.getState();
  s.addOrActivateStrat({ ...structuredClone(board), id: boardId('copy'), title: board.title + (en ? ' · Copy' : ' · 副本') });
  if (!board.review) s.setStratViewMode('edit');
}

export function BoardDelete({ board, close }: { board: StratDocument; close: () => void }) {
  const en = useStudioStore(s => s.lang === 'en');
  return <ConfirmDelete name={board.title} close={close}
    scope={en ? 'Permanently delete this board from this browser. Embedded content and site files stay intact.' :
      '将永久删除此浏览器中的战术板。已写入笔记的内容和站点文件会保留。'}
    confirm={async () => {
      if (!useStudioStore.getState().deleteCustomStrat(board.id)) return en ? 'Could not delete. Check site storage.' : '删除失败，请检查本机存储权限。';
      close();
    }}/>;
}

export function BoardLibrary({ close, create }: { close: () => void; create: () => void }) {
  const en = useStudioStore(s => s.lang === 'en');
  const boards = useStudioStore(s => s.strats);
  const active = useStudioStore(s => s.activeStratId);
  const [deleting, setDeleting] = useState<StratDocument>();
  const [editing, setEditing] = useState('');
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [templates, setTemplates] = useState(BUILTIN_STRAT_IDS.has(active) && boards.length === BUILTIN_STRAT_IDS.size);
  const tr = (zh: string, english: string) => en ? english : zh;
  const personal = boards.filter(b => !BUILTIN_STRAT_IDS.has(b.id)).reverse();
  const examples = boards.filter(b => BUILTIN_STRAT_IDS.has(b.id));
  const items = (templates ? examples : personal).filter(b => {
    const m = CS_MAPS[b.map];
    return query.toLowerCase().trim().split(/\s+/).every(q =>
      [b.title, b.map, b.side, m.name, m.zhName, b.review && 'Demo'].join(' ').toLowerCase().includes(q));
  });

  const activate = (board: StratDocument, copy = false) => {
    const s = useStudioStore.getState();
    if (copy) copyBoard(board, en);
    else {
      s.selectStrat(board.id);
      if (!board.review) s.setStratViewMode('edit');
    }
    close();
  };
  const rename = (board: StratDocument) => {
    if (!name.trim()) return;
    useStudioStore.getState().renameBoard(board.id, name.trim());
    setEditing('');
  };
  return <StudioDialog close={close} title={tr('战术板管理', 'Board library')} variant="board-library">
    <div className="library-bar">
      <label className="studio-search"><Search size={16}/><input value={query} type="search"
        onChange={e => setQuery(e.target.value)} placeholder={tr('搜索名称、地图或阵营', 'Find board, map or side')}/></label>
      <button className="btn-primary" onClick={() => { close(); create(); }}><Plus size={16}/>{tr('新建', 'New')}</button>
    </div>
    <div className="library-tabs">
      <button aria-pressed={!templates} onClick={() => setTemplates(false)}>{tr('我的战术板', 'My boards')} · {personal.length}</button>
      <button aria-pressed={templates} onClick={() => setTemplates(true)}>{tr('内置范本', 'Templates')} · {examples.length}</button>
    </div>
    <p className="library-hint">{templates ? tr('编辑范本时会自动创建本机副本，原范本始终保留。','Editing a template creates a local copy and keeps the original intact.')
      : tr('管理此浏览器中的战术板。删除不会改动站点笔记或已发布的战术。','Manage this browser’s boards. Published notes and boards are unaffected.')}</p>
    <div className="library-rows tactical-scroll">
      {items.map(b => <div className="library-row" key={b.id} data-current={b.id === active}>
        <img alt="" src={CS_MAPS[b.map].icon} width="32" height="32" />
        {editing === b.id ? <form onSubmit={e => { e.preventDefault(); rename(b); }}>
          <input autoFocus maxLength={100} aria-label={tr('战术板名称','Board name')} value={name} onChange={e => setName(e.target.value)} />
          <button disabled={!name.trim()} type="submit"><Check size={14}/>{tr('保存','Save')}</button>
          <button type="button" onClick={() => setEditing('')}>{tr('取消','Cancel')}</button>
        </form> : <>
          <button className="board-open" onClick={() => activate(b)}>
            <strong>{b.title}</strong>
            <small>{CS_MAPS[b.map].name} · {b.review ? 'Demo' : b.side} · {Math.round(b.duration)}s
            {b.id === active && <em> · {tr('当前','Current')}</em>}</small>
          </button>
          <div className="board-options">
            {!templates && <button onClick={() => { setEditing(b.id); setName(b.title); }}><Pencil size={14}/>{tr('改名','Rename')}</button>}
            <button onClick={() => activate(b, true)}><Copy size={14}/>{tr('复制','Copy')}</button>
            {!templates && <button className="note-delete" data-testid={'board-delete-' + b.id} onClick={() => setDeleting(b)}>
              <Trash2 size={14}/>{tr('删除','Delete')}</button>}
          </div>
        </>}
      </div>)}
      {!items.length && <div className="studio-empty">{query ? tr('没有匹配的战术板，试试地图名。','No matches. Try a map name.') :
        tr('还没有战术板。新建一张，或从范本复制。', 'Create a board or copy a template to begin.')}</div>}
    </div>
    {deleting && <BoardDelete board={deleting} close={() => setDeleting(undefined)}/>}
  </StudioDialog>;
}
