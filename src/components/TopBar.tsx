import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, BarChart3, BookOpen, Clapperboard, Eye, FilePlus2, Flame, FolderKanban, FolderOpen, GraduationCap,
  Keyboard, Layers, LayoutGrid, Library, Maximize2, Minimize2, Moon, PanelLeft, PanelRight, Plus,
  Radar, Ruler, Search, Share2, SlidersHorizontal, Sun, Tag, TrendingUp, Waypoints, Crosshair,
  type LucideIcon,
} from 'lucide-react';
import { CS_MAPS, MAP_LIST } from '../data/maps';
import { BUILTIN_STRAT_IDS, useStudioStore, type StudioMode } from '../store/useStudioStore';
import { useWorkspaceLayoutStore } from '../store/useWorkspaceLayoutStore';
import { WorkspaceLayoutMenu } from './WorkspaceChrome';
import { navigateHostWithTransition, requestHostFullscreen } from '../bridge/mkdocsBridge';
import type { MapId } from '../types/map';
import { TacticalTooltip } from './TacticalTooltip';
import { STATIC_DEMO_CATALOG } from '../data/demoCatalog';
import { buildReplayEmbedMarkdown, buildStratEmbedMarkdown } from '../utils/embedSnippet';
import { tStudio } from '../i18n/studioI18n';
import { BoardLibrary } from './BoardLibrary';
import { DemoLibrary } from './DemoLibrary';
import { StudioDialog } from './StudioDialog';
import { StudioGuide } from './StudioGuide';
import { LineupCatalog } from './LineupCatalog';

interface TopBarProps {
  onNewBoard: (start: 'manual' | 'demo') => void;
  onImportFiles: (files: FileList | File[]) => void;
}

const Scout = React.lazy(() => import('./Scout'));
const query = new URLSearchParams(typeof window !== 'undefined' ? location.search : '');
const fromHub = query.get('hub') === '1';
const initialTool = query.get('tool');
type Panel = 'guide' | 'scout' | 'lineups' | 'boards' | 'demos' | 'tools' | 'layers' | 'layout' | null;
interface Command {
  icon: LucideIcon; label: string; run: () => void; words?: string; pressed?: boolean; shortcut?: string;
}
const modes = [
  ['replay', Clapperboard, 'modeReplay'], ['strat', Waypoints, 'modeStrat'], ['notes', BookOpen, 'modeNotes'],
] as const;

export const TopBar = React.memo(function TopBar({ onImportFiles, onNewBoard }: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<Panel>(
    initialTool === 'scout' || initialTool === 'guide' || initialTool === 'lineups' || initialTool === 'boards' ? initialTool : null);
  const [search, setSearch] = useState('');
  const mode = useStudioStore((s) => s.mode);
  const setMode = useStudioStore((s) => s.setMode);
  const theme = useStudioStore((s) => s.theme);
  const setTheme = useStudioStore((s) => s.setTheme);
  const lang = useStudioStore((s) => s.lang);
  const setLang = useStudioStore((s) => s.setLang);
  const mapId = useStudioStore((s) => s.mapId);
  const setMapId = useStudioStore((s) => s.setMapId);
  const mapStyle = useStudioStore((s) => s.mapStyle);
  const setMapStyle = useStudioStore((s) => s.setMapStyle);
  const floorMode = useStudioStore((s) => s.floorMode);
  const cycleFloorMode = useStudioStore((s) => s.cycleFloorMode);
  const calloutLang = useStudioStore((s) => s.calloutLang);
  const cycleCalloutLang = useStudioStore((s) => s.cycleCalloutLang);

  const showFov = useStudioStore((s) => s.showFov);
  const showTrails = useStudioStore((s) => s.showTrails);
  const heatmapMode = useStudioStore((s) => s.heatmapMode);
  const showUtilities = useStudioStore((s) => s.showUtilities);
  const toggleLayer = useStudioStore((s) => s.toggleLayer);
  const cycleHeatmapMode = useStudioStore((s) => s.cycleHeatmapMode);
  const rulerActive = useStudioStore((s) => s.rulerActive);
  const setRulerActive = useStudioStore((s) => s.setRulerActive);
  const statsDrawerOpen = useStudioStore((s) => s.statsDrawerOpen);
  const setStatsDrawerOpen = useStudioStore((s) => s.setStatsDrawerOpen);

  const demos = useStudioStore((s) => s.demos);
  const activeDemoId = useStudioStore((s) => s.activeDemoId);
  const selectDemo = useStudioStore((s) => s.selectDemo);
  const selectedRoundIdx = useStudioStore((s) => s.selectedRoundIdx);
  const isFullscreen = useStudioStore((s) => s.isFullscreen);

  const strats = useStudioStore((s) => s.strats);
  const activeStratId = useStudioStore((s) => s.activeStratId);
  const stratViewMode = useStudioStore((s) => s.stratViewMode);
  const setStratViewMode = useStudioStore((s) => s.setStratViewMode);
  const selectStrat = useStudioStore((s) => s.selectStrat);
  const updateActiveStrat = useStudioStore((s) => s.updateActiveStrat);

  const leftPanelOpen = useStudioStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useStudioStore((s) => s.rightPanelOpen);
  const setLeftPanelOpen = useStudioStore((s) => s.setLeftPanelOpen);
  const setRightPanelOpen = useStudioStore((s) => s.setRightPanelOpen);
  const setShortcutsOpen = useStudioStore((s) => s.setShortcutsOpen);
  const setExportModalOpen = useStudioStore((s) => s.setExportModalOpen);
  const setPendingNoteInsert = useStudioStore((s) => s.setPendingNoteInsert);
  const binOpen = useWorkspaceLayoutStore((s) => s.binOpen);
  const toggleBin = useWorkspaceLayoutStore((s) => s.toggleBin);


  const activeDemo = demos.find((d) => d.id === activeDemoId);
  const activeRound = activeDemo?.rounds[selectedRoundIdx];
  const activeStrat = strats.find((s) => s.id === activeStratId);
  const mapMeta = CS_MAPS[mapId];

  const floorLabel: Record<string, string> =
    lang === 'en'
      ? { split: 'Split', overlay: 'Overlay', upper: 'Upper', lower: 'Lower' }
      : { split: '双层并排', overlay: '叠层透视', upper: '仅上层', lower: '仅下层' };

  const calloutLabel: Record<string, string> =
    lang === 'en'
      ? { bilingual: 'Bilingual', en: 'EN Calls', zh: 'ZH Calls', off: 'No Calls' }
      : { bilingual: '双语报点', en: 'EN 报点', zh: '中文报点', off: '隐藏报点' };


  const en = lang === 'en';
  const tr = (zh: string, english: string) => en ? english : zh;
  const replay = mode === 'replay';
  const notes = mode === 'notes';
  const editable = mode === 'strat' && !activeStrat?.review;
  const present = mode === 'strat' && stratViewMode === 'present';
  const open = (next: Panel) => {
    setSearch('');
    setPanel(next);
    if (next) useStudioStore.getState().setIsPlaying(false);
  };
  const close = () => open(null);
  const changeMode = (target: StudioMode) => {
    if (target === mode) return;
    setMode(target);
    setLeftPanelOpen(window.innerWidth >= 1024 || (target === 'strat' && window.innerWidth >= 640));
    setRightPanelOpen(window.innerWidth >= 1024 || (target === 'strat' && !!activeStrat?.review));
  };
  const writeToNote = () => {
    const { stratCurrentTime } = useStudioStore.getState();
    if (mode === 'strat' && activeStrat) {
      setPendingNoteInsert({
        markdown: buildStratEmbedMarkdown(
          activeStrat,
          mapStyle,
          stratCurrentTime,
          !BUILTIN_STRAT_IDS.has(activeStrat.id)
        ),
        titleHint: activeStrat.title,
        map: activeStrat.map,
        customStrat: !BUILTIN_STRAT_IDS.has(activeStrat.id) ? activeStrat : undefined,
      });
    } else if (mode === 'replay' && activeDemo && activeRound) {
      setPendingNoteInsert({
        markdown: buildReplayEmbedMarkdown(activeDemo, activeRound.number, mapStyle),
        titleHint: `${activeDemo.title} R${activeRound.number}`,
        map: activeDemo.meta.map,
      });
    }
    setMode('notes');

    setLeftPanelOpen(window.innerWidth >= 1024);
  };
  const toggleLeft = () => {
    if (notes) useStudioStore.getState().setNotesSidebarTab('library');
    setLeftPanelOpen(!leftPanelOpen);
    if (!leftPanelOpen && window.innerWidth < 1024) setRightPanelOpen(false);
  };
  const toggleRight = () => {
    setRightPanelOpen(!rightPanelOpen);
    if (!rightPanelOpen && window.innerWidth < 1024) setLeftPanelOpen(false);
  };
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
      if (document.querySelector('dialog[open]') && panel !== 'tools') return;
      e.preventDefault();
      open(panel === 'tools' ? null : 'tools');
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [panel]);

  const switchStyle = () => setMapStyle(mapStyle === 'official' ? 'vector' : 'official');
  const switchTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  const switchLang = () => setLang(en ? 'zh' : 'en');
  const importFile = () => fileInputRef.current?.click();
  const newBoard = () => onNewBoard('manual');
  const showStats = () => setStatsDrawerOpen(!statsDrawerOpen);
  const exportCurrent = () => setExportModalOpen(true);
  const setMap = (id: MapId) => {
    if (editable && BUILTIN_STRAT_IDS.has(activeStratId)) {
      const template = strats.find(b => b.map === id && BUILTIN_STRAT_IDS.has(b.id));
      if (template) { selectStrat(template.id); return; }
    }
    setMapId(id);
    if (editable) updateActiveStrat(board => ({ ...board, map: id }));
  };
  const heat = { off: tr('关','Off'), kills: tr('击杀','Kills'), positions: tr('站位','Positions'), utility: tr('道具','Utility') };
  const layerCommands: Command[] = [
    { icon: Layers, label: tStudio(lang, mapStyle === 'vector' ? 'styleVector' : 'styleOfficial'), run: switchStyle, shortcut: 'M', words: '地图 雷达 map style' },
    { icon: Tag, label: calloutLabel[calloutLang], run: cycleCalloutLang, words: '报点 calls' },
    { icon: Eye, label: tr('视野范围','Field of view'), run: () => toggleLayer('showFov'), pressed: showFov, shortcut: 'F' },
    { icon: TrendingUp, label: tr('走位轨迹','Player trails'), run: () => toggleLayer('showTrails'), pressed: showTrails, shortcut: replay ? 'T' : undefined },
    { icon: Flame, label: tr('道具效果','Utility'), run: () => toggleLayer('showUtilities'), pressed: showUtilities, shortcut: replay ? 'U' : undefined },
    { icon: Ruler, label: tr('转点测距','Measure'), run: () => setRulerActive(!rulerActive), pressed: rulerActive, shortcut: 'G' },
  ];
  if (replay) layerCommands.push({ icon: Crosshair, label: tr('热力图','Heatmap') + ' · ' + heat[heatmapMode], run: cycleHeatmapMode, shortcut: 'H', pressed: heatmapMode !== 'off' });
  if (mapMeta.hasLower) layerCommands.push({ icon: Layers, label: floorLabel[floorMode], run: cycleFloorMode, shortcut: 'L', words: '楼层 floor' });

  const quick: Command[] = [
    { icon: Plus, label: tr('新建战术板','New board'), run: newBoard, words: '手动 出生点 CT T' },
    { icon: Clapperboard, label: tr('Demo 制板','Board from demo'), run: () => onNewBoard('demo'), words: '实战 讲解' },
    { icon: BookOpen, label: tr('笔记库', 'Note library'), run: () => {
      changeMode('notes');
      setLeftPanelOpen(true);
      useStudioStore.getState().setNotesSidebarTab('library');
    }, words: '战术笔记 删除笔记 笔记管理 删除 管理 notes delete' },
    { icon: FilePlus2, label: tr('新建笔记','New note'), run: () => {
      changeMode('notes');
      useStudioStore.getState().setNoteTemplatesOpen(true);
    }, words: '新建战术笔记 写笔记 模板 空白 防守 爆弹 template' },
    { icon: Library, label: tr('战术板管理','My boards'), run: () => open('boards'), words: '删除战术板 删板 复制 改名 范本 rename delete' },
    { icon: Library, label: tr('录像管理','Demo library'), run: () => open('demos'), words: 'demo 录像 删除录像 改名 上传管理 rename delete' },
    { icon: Crosshair, label: tr('道具库','Lineups'), run: () => open('lineups'), words: '烟雾弹 闪光弹 燃烧瓶 手雷 nade' },
    { icon: Radar, label: tr('多回合对照','Compare rounds') + ' · Scout', run: () => open('scout') },
    { icon: FolderOpen, label: tr('导入录像或战术板','Import a file'), run: importFile, words: '.dem json gz' },
  ];
  if (!notes) quick.push(
    { icon: SlidersHorizontal, label: tr('切换地图与图层', 'Map and layer settings'), run: () => open('layers'), words: '地图选择 map' },
    { icon: BookOpen, label: tr('写入笔记','Insert in notes'), run: writeToNote },
    { icon: Share2, label: tr('导出与分享','Export and share'), run: exportCurrent },
  );
  if (replay) quick.push({ icon: BarChart3, label: tr('对局数据','Statistics'), run: showStats, shortcut: 'Tab', words: '经济 KDA' });
  const settings: Command[] = [
    { icon: GraduationCap, label: tr('新手教程','Quick tour'), run: () => open('guide'), words: '入门 帮助 指南 快速上手 help tutorial' },
    { icon: LayoutGrid, label: tr('工作区布局与预设','Workspace layout & presets'), run: () => open('layout'), words: '布局 预设 浮动 停靠 adobe layout preset dock float' },
    { icon: Keyboard, label: tStudio(lang, 'shortcuts'), run: () => setShortcutsOpen(true), shortcut: '?' },
    { icon: Sun, label: tStudio(lang, 'toggleTheme'), run: switchTheme },
    { icon: Tag, label: tStudio(lang, 'toggleLang'), run: switchLang },
    { icon: Maximize2, label: tStudio(lang, isFullscreen ? 'exitFullscreen' : 'enterFullscreen'), run: requestHostFullscreen },
  ];
  const commands = [
    { title: tr('常用工具','Actions'), list: quick },
    { title: tr('地图与图层','Map and layers'), list: notes ? [] : layerCommands },
    { title: tr('帮助与偏好','Help and settings'), list: settings },
  ].filter((_, i) => panel !== 'layers' || i === 1).map(group => ({ ...group,
    list: group.list.filter(c => search.trim().toLowerCase().split(/\s+/).every(word =>
      [group.title, c.label, c.words, c.shortcut].join(' ').toLowerCase().includes(word))) }));
  const run = (command: Command) => {
    if (panel !== 'layers') close();
    command.run();
  };
  const mapSelect = <select aria-label={tr('地图','Map')} value={mapId} disabled={!replay && !editable} onChange={e => setMap(e.target.value as MapId)}>
    {MAP_LIST.map(m => <option key={m.id} value={m.id}>{m.name}{!en && ' · ' + m.zhName}</option>)}
  </select>;
  const guide = tr('新手教程', 'Quick tour');
  const tools = tr('查找工具','Tools');
  const panelLabel = notes ? tr('笔记栏','Sidebar') : tr('切换左侧面板','Toggle Left Panel');
  const left = <button onClick={toggleLeft} title={panelLabel} aria-label={panelLabel} aria-pressed={leftPanelOpen} data-testid="left-toggle">
    <PanelLeft/>{notes && <span>{panelLabel}</span>}</button>;

  return <>
    <header className="work-head" data-mode={mode} data-inline={!fromHub && window.self !== window.top}>
      <div className="work-nav">
        {fromHub && <a data-testid="hub-link" target="_top" href={en ? '/en/cs2/' : '/cs2/'} title={tr('返回战术库','Back to playbooks')}
          onClick={e => navigateHostWithTransition(en ? '/en/cs2/' : '/cs2/', e)}>
          <ArrowLeft/><span>{tr('战术库','Playbooks')}</span></a>}
        <nav aria-label={tr('工作区','Workspace')}>
          {modes.map(([key, Icon, label]) => <button key={key} data-testid={'mode-' + key + '-tab'} aria-pressed={key === mode}
            onClick={() => changeMode(key)}><Icon/>{tStudio(lang, label)}</button>)}
        </nav>
        {notes && left}
        <div className="work-space"/>
        <button className="work-tools" data-testid="mobile-more-btn" onClick={() => open('tools')} title={tools} aria-label={tools}>
          <Search/><span>{tools}</span><kbd>Ctrl K</kbd>
        </button>
        <button onClick={() => open('guide')} className="work-guide" data-testid="guide-btn" title={guide} aria-label={guide}><GraduationCap/><span>{guide}</span></button>
        <button className="work-layout hidden md:inline-flex" data-testid="workspace-layout-btn" onClick={() => open('layout')} title={tr('工作区布局与预设','Workspace layout & presets')} aria-label={tr('布局','Layout')}><LayoutGrid/><span>{tr('布局','Layout')}</span></button>
        <button className="work-lang" data-testid="lang-toggle-btn" onClick={switchLang} title={tStudio(lang, 'toggleLang')}>{tStudio(lang, 'langChip')}</button>
        <button className="work-theme" onClick={switchTheme} title={tStudio(lang, 'toggleTheme')}>{theme === 'dark' ? <Sun/> : <Moon/>}</button>
        <button className="work-full" data-testid="fullscreen-btn" onClick={requestHostFullscreen}
          title={tStudio(lang, isFullscreen ? 'exitFullscreen' : 'enterFullscreen')}>{isFullscreen ? <Minimize2/> : <Maximize2/>}</button>
        <input ref={fileInputRef} type="file" accept=".dem,.json,.gz" hidden onChange={e => {
          if (e.target.files?.length) { onImportFiles(e.target.files); e.target.value = ''; }
        }}/>
      </div>
      {!notes && <div className="work-context">
        {!present && left}
        {replay ? <>
          <button className="work-primary" data-testid="import-btn" onClick={importFile} title={tr('导入录像或战术板','Import demo or board')}><FolderOpen/>{tr('导入','Import')}</button>
          <button data-testid="demo-library" onClick={() => open('demos')}><Library/>{tr('管理','Manage')}</button>
          <select className="work-picker" aria-label={tr('选择录像','Select demo')} value={activeDemoId} onChange={e => selectDemo(e.target.value)}>
            {demos.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
            {STATIC_DEMO_CATALOG.filter(c => !demos.some(d => d.id === c.id)).map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          {activeDemo && activeRound && <div className="work-score font-mono-num">
            <b>{activeDemo.meta.teams.ct}</b><strong>{activeRound.score[0]}</strong>R{activeRound.number}<strong>{activeRound.score[1]}</strong><b>{activeDemo.meta.teams.t}</b>
          </div>}
        </> : <>
          <button className="work-primary" data-testid="new-strat-btn" onClick={newBoard}><Plus/>{tr('新建','New')}</button>
          <button data-testid="board-library" onClick={() => open('boards')}><Library/>{tr('管理','Manage')}</button>
          <select className="work-picker" aria-label={tr('选择战术板','Select board')} value={activeStratId} onChange={e => selectStrat(e.target.value)}>
            {strats.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
          {editable && <div className="work-segment" data-testid="strat-view-toggle">
            {(['edit','present'] as const).map(v => <button key={v} data-testid={'view-mode-' + v} aria-pressed={v === stratViewMode}
              onClick={() => setStratViewMode(v)}>{tStudio(lang, v === 'edit' ? 'editMode' : 'presentMode')}</button>)}
          </div>}
        </>}
        <div className="work-map"><img src={mapMeta.icon} alt=""/>{mapSelect}</div>
        <div className="work-space"/>
        <div className="work-style">
          <TacticalTooltip placement="bottom" title={tStudio(lang, 'mapStyleTitle')} shortcut="M">
            <button data-testid="map-style-btn" onClick={switchStyle}><Layers/><span>{tStudio(lang, mapStyle === 'vector' ? 'styleVector' : 'styleOfficial')}</span></button>
          </TacticalTooltip>
        </div>
        {mapMeta.hasLower && <button className="work-floor" onClick={cycleFloorMode}>{floorLabel[floorMode]}</button>}
        <button className="work-layers" data-testid="layers-btn" onClick={() => open('layers')} title={tr('地图与图层','Map and layers')}><SlidersHorizontal/><span>{tr('图层','Layers')}</span></button>
        {replay ? <>
          <button className="work-scout" data-testid="scout-btn" onClick={() => open('scout')}><Radar/>Scout</button>
          <button className="work-stats" data-testid="stats-drawer-btn" onClick={showStats} title={tr('对局数据','Match stats')}><BarChart3/><span>{tr('数据','Stats')}</span></button>
        </> : <>
          {editable && !present && (
            <button
              className="hidden lg:inline-flex"
              data-testid="topbar-bin-btn"
              aria-pressed={binOpen}
              onClick={toggleBin}
              title={tr('导演素材与动作箱','Director Asset Bin')}
            >
              <FolderKanban/><span>{tr('素材箱','Bin')}</span>
            </button>
          )}
          <button className="work-lineups" data-testid="lineups-btn" onClick={() => open('lineups')} title={tr('道具库','Lineups')}><Crosshair/><span>{tr('道具库','Lineups')}</span></button>
        </>}
        <button className="work-insert" data-testid="write-to-note-btn" onClick={writeToNote} title={tr('写入笔记','Insert in notes')}><BookOpen/><span>{tr('写入笔记','Insert in notes')}</span></button>
        <button className="work-export" onClick={exportCurrent} title={tr('导出与分享','Export and share')}><Share2/><span>{tr('导出','Export')}</span></button>
        {(!present || activeStrat?.review) && <button data-testid="right-toggle" onClick={toggleRight} aria-pressed={rightPanelOpen}
          title={tr('切换详情面板','Toggle details')}><PanelRight/></button>}
      </div>}
    </header>

    {panel === 'boards' && <BoardLibrary close={close} create={newBoard}/>}
    {panel === 'demos' && <DemoLibrary close={close} onImport={importFile}/>}
    {panel === 'layout' && <WorkspaceLayoutMenu close={close}/>}
    {panel === 'scout' && activeDemo && <React.Suspense fallback={null}><Scout demo={activeDemo} en={en} close={close}/></React.Suspense>}
    {panel === 'guide' && <StudioGuide close={close} change={changeMode}/>}
    {panel === 'lineups' && <StudioDialog title={tr('道具库', 'Lineups')} close={close} variant="work-catalog">
      <div className="dialog-copy"><LineupCatalog mapId={mapId} close={close} readOnly={!editable || present}/></div>
    </StudioDialog>}
    {(panel === 'tools' || panel === 'layers') && <StudioDialog title={panel === 'tools' ? tools : tr('地图与图层','Map and layers')} close={close} variant="work-palette">
      <div className="dialog-copy" data-testid="mobile-more-popover">
        {panel === 'layers' ? <div className="palette-map">{tr('地图','Map')}{mapSelect}</div> :
          <label className="studio-search"><Search size={16}/><input type="search" value={search} data-initial-focus
            placeholder={tr('搜索功能，如 删除、道具、热力图…', 'Search tools, e.g. delete, lineups, heatmap…')}
            onKeyDown={e => {
              const first = commands.find(g => g.list.length)?.list[0];
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && first) { e.preventDefault(); run(first); }
            }}
            onChange={e => setSearch(e.target.value)}/></label>}
        {!commands.some(g => g.list.length) && <div className="studio-empty">{tr('没有匹配的工具，试试更短的关键词。','Try a shorter search.')}</div>}
        {commands.map(g => g.list.length ? <section key={g.title}>
          {panel === 'tools' && <h3>{g.title}</h3>}
          <div className="palette-group">{g.list.map(c => <button key={c.label} aria-pressed={c.pressed} onClick={() => run(c)}>
            <c.icon size={16}/>{c.label}{c.shortcut && <kbd>{c.shortcut}</kbd>}
          </button>)}</div>
        </section> : null)}
      </div>
    </StudioDialog>}
  </>;
});
