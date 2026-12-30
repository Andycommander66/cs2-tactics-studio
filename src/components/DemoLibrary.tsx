import { useState } from 'react';
import { Check, Download, FolderOpen, Pencil, Search, Trash2 } from 'lucide-react';
import { CS_MAPS } from '../data/maps';
import { STATIC_DEMO_CATALOG } from '../data/demoCatalog';
import { BUILTIN_DEMO_IDS, useStudioStore } from '../store/useStudioStore';
import { downloadBlob } from '../engine/Recorder';
import { exportDemoAsGzip } from '../utils/demoLoader';
import type { ReplayDemo } from '../types/replay';
import { ConfirmDelete, StudioDialog } from './StudioDialog';

function DemoDelete({ demo, close }: { demo: ReplayDemo; close: () => void }) {
  const en = useStudioStore((s) => s.lang === 'en');
  return (
    <ConfirmDelete
      name={demo.title}
      close={close}
      scope={
        en
          ? 'Permanently remove this uploaded replay from this browser. Built-in demos and saved tactical notes stay intact.'
          : '将永久删除此浏览器中保存的上传录像。内置示例录像与已写好的战术笔记不受影响。'
      }
      confirm={async () => {
        if (!useStudioStore.getState().deleteCustomDemo(demo.id)) {
          return en ? 'Could not delete this replay.' : '删除失败，无法移除内置或不存在的录像。';
        }
        close();
      }}
    />
  );
}

export function DemoLibrary({ close, onImport }: { close: () => void; onImport: () => void }) {
  const en = useStudioStore((s) => s.lang === 'en');
  const demos = useStudioStore((s) => s.demos);
  const active = useStudioStore((s) => s.activeDemoId);
  const selectDemo = useStudioStore((s) => s.selectDemo);
  const renameCustomDemo = useStudioStore((s) => s.renameCustomDemo);

  const uploaded = demos.filter((d) => !BUILTIN_DEMO_IDS.has(d.id)).slice().reverse();
  const builtinsLoaded = demos.filter((d) => BUILTIN_DEMO_IDS.has(d.id));
  const builtinCatalog = [
    ...builtinsLoaded.map((d) => ({
      id: d.id,
      title: d.title,
      map: d.meta.map,
      sub: `${CS_MAPS[d.meta.map].name} · ${d.rounds.length} Rounds · ${d.meta.teams.ct} vs ${d.meta.teams.t}`,
    })),
    ...STATIC_DEMO_CATALOG.filter((c) => !builtinsLoaded.some((d) => d.id === c.id)).map((c) => ({
      id: c.id,
      title: c.title,
      map: c.map,
      sub: `${CS_MAPS[c.map].name} · ${en ? 'On-demand' : '内置按需加载'}`,
    })),
  ];

  const [deleting, setDeleting] = useState<ReplayDemo>();
  const [editing, setEditing] = useState('');
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [showBuiltins, setShowBuiltins] = useState(BUILTIN_DEMO_IDS.has(active) && uploaded.length === 0);
  const tr = (zh: string, english: string) => (en ? english : zh);

  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matchesQuery = (text: string) => words.every((w) => text.toLowerCase().includes(w));

  const filteredUploaded = uploaded.filter((d) => {
    const m = CS_MAPS[d.meta.map];
    return matchesQuery([d.title, d.meta.map, m.name, m.zhName, d.meta.teams.ct, d.meta.teams.t].join(' '));
  });
  const filteredBuiltins = builtinCatalog.filter((c) => {
    const m = CS_MAPS[c.map];
    return matchesQuery([c.title, c.map, m.name, m.zhName, c.sub].join(' '));
  });

  const handleRename = (demo: ReplayDemo) => {
    if (!name.trim()) return;
    renameCustomDemo(demo.id, name.trim());
    setEditing('');
  };

  const handleExport = async (demo: ReplayDemo) => {
    const blob = await exportDemoAsGzip(demo);
    downloadBlob(blob, `${demo.id}.cstec.json.gz`);
  };

  return (
    <StudioDialog close={close} title={tr('录像管理', 'Demo library')} variant="board-library">
      <div className="library-bar">
        <label className="studio-search">
          <Search size={16} />
          <input
            value={query}
            type="search"
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr('搜索名称、地图或队伍', 'Find demo, map or team')}
          />
        </label>
        <button
          type="button"
          className="btn-primary"
          data-testid="demo-library-import"
          onClick={() => {
            close();
            onImport();
          }}
        >
          <FolderOpen size={16} />
          {tr('导入', 'Import')}
        </button>
      </div>
      <div className="library-tabs">
        <button type="button" aria-pressed={!showBuiltins} onClick={() => setShowBuiltins(false)}>
          {tr('我的上传', 'Uploaded')} · {uploaded.length}
        </button>
        <button type="button" aria-pressed={showBuiltins} onClick={() => setShowBuiltins(true)}>
          {tr('内置录像', 'Built-in')} · {builtinCatalog.length}
        </button>
      </div>
      <p className="library-hint">
        {showBuiltins
          ? tr('内置示例录像永久保留，不可删除；上传自己的 .dem / .cstec.json(.gz) 后可在「我的上传」里改名、导出或删除。', 'Built-in replays stay intact. Manage your uploaded .dem / .cstec.json(.gz) files in Uploaded.')
          : tr('上传的录像会缓存在当前浏览器（IndexedDB）中，刷新页面后依然保留，可随时改名、导出或删除。', 'Uploaded replays are cached in this browser (IndexedDB). Rename, export or remove them anytime.')}
      </p>
      <div className="library-rows tactical-scroll">
        {!showBuiltins &&
          filteredUploaded.map((d) => (
            <div className="library-row" key={d.id} data-current={d.id === active}>
              <img alt="" src={CS_MAPS[d.meta.map].icon} width="32" height="32" />
              {editing === d.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRename(d);
                  }}
                >
                  <input
                    autoFocus
                    maxLength={120}
                    aria-label={tr('录像名称', 'Demo name')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <button disabled={!name.trim()} type="submit">
                    <Check size={14} />
                    {tr('保存', 'Save')}
                  </button>
                  <button type="button" onClick={() => setEditing('')}>
                    {tr('取消', 'Cancel')}
                  </button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    className="board-open"
                    data-testid={'demo-open-' + d.id}
                    onClick={() => {
                      void selectDemo(d.id);
                      close();
                    }}
                  >
                    <strong>{d.title}</strong>
                    <small>
                      {CS_MAPS[d.meta.map].name} · {d.rounds.length} Rounds · {d.meta.teams.ct} vs {d.meta.teams.t}
                      {d.id === active && <em> · {tr('当前', 'Current')}</em>}
                    </small>
                  </button>
                  <div className="board-options">
                    <button
                      type="button"
                      data-testid={'demo-rename-' + d.id}
                      onClick={() => {
                        setEditing(d.id);
                        setName(d.title);
                      }}
                    >
                      <Pencil size={14} />
                      {tr('改名', 'Rename')}
                    </button>
                    <button
                      type="button"
                      data-testid={'demo-export-' + d.id}
                      onClick={() => void handleExport(d)}
                    >
                      <Download size={14} />
                      {tr('导出', 'Export')}
                    </button>
                    <button
                      type="button"
                      className="note-delete"
                      data-testid={'demo-delete-' + d.id}
                      onClick={() => setDeleting(d)}
                    >
                      <Trash2 size={14} />
                      {tr('删除', 'Delete')}
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}

        {showBuiltins &&
          filteredBuiltins.map((c) => (
            <div className="library-row" key={c.id} data-current={c.id === active}>
              <img alt="" src={CS_MAPS[c.map].icon} width="32" height="32" />
              <button
                type="button"
                className="board-open"
                onClick={() => {
                  void selectDemo(c.id);
                  close();
                }}
              >
                <strong>{c.title}</strong>
                <small>
                  {c.sub}
                  {c.id === active && <em> · {tr('当前', 'Current')}</em>}
                </small>
              </button>
            </div>
          ))}

        {!showBuiltins && !filteredUploaded.length && (
          <div className="studio-empty">
            {query
              ? tr('没有匹配的上传录像，试试地图名或队伍名。', 'No matches. Try a map or team name.')
              : tr('还没有上传过录像。点击右上角「导入」上传 .dem 或 .cstec.json(.gz)。', 'No uploaded replays yet. Click Import above to add a .dem or .cstec.json(.gz) file.')}
          </div>
        )}
        {showBuiltins && !filteredBuiltins.length && (
          <div className="studio-empty">{tr('没有匹配的内置录像。', 'No matching built-in replays.')}</div>
        )}
      </div>
      {deleting && <DemoDelete demo={deleting} close={() => setDeleting(undefined)} />}
    </StudioDialog>
  );
}
