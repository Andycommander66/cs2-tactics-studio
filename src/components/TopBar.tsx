import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Crosshair,
  Radar,
  Clapperboard,
  Waypoints,
  Eye,
  Flame,
  FolderOpen,
  HelpCircle,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Ruler,
  Share2,
  Sun,
  Tag,
  TrendingUp,
} from 'lucide-react';
import { CS_MAPS, MAP_LIST } from '../data/maps';
import { useStudioStore } from '../store/useStudioStore';
import { requestHostFullscreen } from '../bridge/mkdocsBridge';
import type { MapId } from '../types/map';
import { TacticalTooltip } from './TacticalTooltip';
import { STATIC_DEMO_CATALOG } from '../data/demoCatalog';
import {
  buildReplayEmbedMarkdown,
  buildStratEmbedMarkdown,
} from '../utils/embedSnippet';
import { BUILTIN_STRAT_IDS } from '../store/useStudioStore';
import { tStudio } from '../i18n/studioI18n';
import { useViewport } from '../hooks/useViewport';

interface TopBarProps {
  onNewBoard: () => void;
  onImportFiles: (files: FileList | File[]) => void;
}

const Scout = React.lazy(() => import('./Scout'));
const fromHub = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('hub') === '1';

export const TopBar: React.FC<TopBarProps> = ({ onImportFiles, onNewBoard }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const { isCompact, isTabletOrSmaller } = useViewport();

  useEffect(() => {
    if (!moreOpen) return;
    const onDocDown = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDocDown);
    return () => window.removeEventListener('pointerdown', onDocDown);
  }, [moreOpen]);

  const [scoutOpen, setScoutOpen] = useState(false);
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
  const stratCurrentTime = useStudioStore((s) => s.stratCurrentTime);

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

  // Fullscreen can still be a narrow tablet or a split-screen window.
  const fsTextClass = 'hidden 2xl:inline';

  return (
    <header
      className="studio-topbar shrink-0 flex items-center justify-between gap-1 xl:gap-1.5 px-1 sm:px-1.5 xl:px-2.5 border-b z-30 overflow-visible studio-sheen relative"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {/* Left: Brand + Mode + Source Selector */}
      <div className="studio-source flex items-center gap-1 xl:gap-1.5">
        {!(mode === 'strat' && stratViewMode === 'present') && <button
          onClick={() => {
            const next = !leftPanelOpen;
            setLeftPanelOpen(next);
            if (next && isCompact) setRightPanelOpen(false);
          }}
          className="h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1 xl:px-1.5 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] shrink-0"
          title={lang === 'en' ? 'Toggle Left Panel' : '切换左侧面板'}
        >
          {leftPanelOpen ? (
            <PanelLeftClose className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          ) : (
            <PanelLeftOpen className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          )}
        </button>}

        {fromHub ? (
          <a href={lang === 'en' ? '/en/cs2/' : '/cs2/'} target="_top"
            className="shrink-0 px-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            data-testid="hub-link">
            ← CS2<span className="hidden sm:inline">{lang === 'en' ? ' Hub' : ' 总览'}</span>
          </a>
        ) : (
          <div className={`${isFullscreen ? 'flex' : 'hidden 2xl:flex'} items-center gap-1.5 pr-2 border-r border-[var(--border-subtle)] shrink-0 whitespace-nowrap`}>
            <div className="w-2 h-2 rounded-xs bg-[#F0B232]" />
            <span className="font-display text-xs font-bold tracking-wider uppercase text-[var(--text-primary)]">
              CS2 TAC
            </span>
          </div>
        )}

        {/* Mode Tabs — ALWAYS visible across all viewports including 390px mobile */}
        <div
          className="studio-modes flex items-center p-0.5 rounded border shrink-0 whitespace-nowrap"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            aria-pressed={mode === 'replay'}
            onClick={() => setMode('replay')}
            className={`h-[calc(var(--ctl-h)-4px)] px-1.5 sm:px-2.5 rounded-xs text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
              mode === 'replay'
                ? 'bg-[#4DA6FF] text-[#0B0E13]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Clapperboard size={14} aria-hidden="true" className="hidden min-[1600px]:inline-block mr-1" />{tStudio(lang, 'modeReplay')}
          </button>
          <button
            aria-pressed={mode === 'strat'}
            onClick={() => {
              setMode('strat');
              if (window.innerWidth >= 1024 && useStudioStore.getState().stratViewMode === 'edit') {
                setLeftPanelOpen(true);
              }
            }}
            className={`h-[calc(var(--ctl-h)-4px)] px-1.5 sm:px-2.5 rounded-xs text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
              mode === 'strat'
                ? 'bg-[#F0B232] text-[#0B0E13]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Waypoints size={14} aria-hidden="true" className="hidden min-[1600px]:inline-block mr-1" />{tStudio(lang, 'modeStrat')}
          </button>
          <button
            aria-pressed={mode === 'notes'}
            data-testid="mode-notes-tab"
            onClick={() => {
              setMode('notes');
              if (window.innerWidth >= 1024) setLeftPanelOpen(true);
            }}
            className={`inline-flex items-center h-[calc(var(--ctl-h)-4px)] px-1.5 sm:px-2.5 rounded-xs text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
              mode === 'notes'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookOpen size={14} aria-hidden="true" className="hidden min-[1600px]:inline-block mr-1" />{tStudio(lang, 'modeNotes')}
          </button>
        </div>

        {/* Demo / Strat Picker */}
        {mode === 'replay' ? (
          <select
            value={activeDemoId}
            onChange={(e) => selectDemo(e.target.value)}
            className={`h-[var(--ctl-h)] ${isFullscreen ? 'max-w-[230px]' : 'max-w-[74px] sm:max-w-[116px] md:max-w-[140px] lg:max-w-[165px] 2xl:max-w-[210px]'} px-1 sm:px-2 rounded border text-[11px] sm:text-xs font-medium truncate outline-none shrink-1 min-w-0`}
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            title={lang === 'en' ? 'Switch Demo Match' : '切换对局 Demo'}
          >
            {demos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
            {STATIC_DEMO_CATALOG.filter((c) => !demos.some((d) => d.id === c.id)).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        ) : mode === 'strat' ? (
          <select
            value={activeStratId}
            onChange={(e) => selectStrat(e.target.value)}
            className={`h-[var(--ctl-h)] ${isFullscreen ? 'max-w-[220px]' : 'max-w-[74px] sm:max-w-[116px] md:max-w-[135px] lg:max-w-[160px] 2xl:max-w-[205px]'} px-1 sm:px-2 rounded border text-[11px] sm:text-xs font-medium truncate outline-none shrink-1 min-w-0`}
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            title={lang === 'en' ? 'Switch Strat Template' : '切换战术模板'}
          >
            {strats.map((st) => (
              <option key={st.id} value={st.id}>
                {st.review ? '▶ ' : ''}{st.title}
              </option>
            ))}
          </select>
        ) : null}

        {mode === 'strat' && (
          <button
            data-testid="new-strat-btn"
            onClick={() => onNewBoard()}
            className="flex h-[var(--ctl-h)] px-1.5 sm:px-2.5 items-center gap-1.5 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-xs font-medium whitespace-nowrap text-[var(--text-primary)]"
            title={lang === 'en' ? 'New board · Manual or demo' : '新建战术板 · 手动布置或 Demo 制板'}
          >
            <Plus className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            <span className={'hidden sm:inline ' + fsTextClass}>{tStudio(lang, 'newStrat')}</span>
          </button>
        )}

        {/* Edit / Present Segmented Toggle (Strat Mode) */}
        {mode === 'strat' && !activeStrat?.review && (
          <div
            data-testid="strat-view-toggle"
            className="hidden sm:flex items-center p-0.5 rounded border shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              data-testid="view-mode-edit"
              onClick={() => setStratViewMode('edit')}
              className={`h-[calc(var(--ctl-h)-4px)] px-2.5 rounded-xs text-[11px] font-semibold transition-colors ${
                stratViewMode === 'edit'
                  ? 'bg-[#4DA6FF] text-[#0B0E13]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title={lang === 'en' ? 'Edit Mode' : '编排模式：显示工具栏、控制点与详情面板'}
            >
              {tStudio(lang, 'editMode')}
            </button>
            <button
              data-testid="view-mode-present"
              onClick={() => setStratViewMode('present')}
              className={`h-[calc(var(--ctl-h)-4px)] px-2.5 rounded-xs text-[11px] font-semibold transition-colors ${
                stratViewMode === 'present'
                  ? 'bg-[#30A46C] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title={lang === 'en' ? 'Present Mode' : '演示模式：隐藏编辑控件，专注战术讲解与播放'}
            >
              {tStudio(lang, 'presentMode')}
            </button>
          </div>
        )}

        <button
          onClick={() => fileInputRef.current?.click()}
          className="hidden md:flex h-[var(--ctl-h)] px-2.5 items-center gap-1.5 rounded border text-xs font-medium whitespace-nowrap shrink-0 hover:bg-[var(--bg-hover)] transition-colors"
          style={{
            borderColor: 'var(--border-default)',
            color: 'var(--text-primary)',
          }}
          title="导入 .dem / .cstec.json(.gz) / .strat.json"
        >
          <FolderOpen className="w-[var(--ctl-icon)] h-[var(--ctl-icon)] text-[#F0B232]" />
          <span className={fsTextClass}>{tStudio(lang, 'openFile')}</span>
          {!isFullscreen && <span className="studio-import-label hidden lg:inline 2xl:hidden">{tStudio(lang, 'importShort')}</span>}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".dem,.json,.gz"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              onImportFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
      </div>

        {/* Center: Compact OB Match Scoreboard (Replay) or Map Picker (Replay/Strat) */}
      {mode !== 'notes' && (
      <div className="studio-match hidden lg:flex items-center gap-2 shrink-0 whitespace-nowrap">
        {mode === 'replay' && activeDemo && activeRound ? (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 rounded border font-mono-num text-xs shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-default)',
            }}
          >
            <span title={activeDemo.meta.teams.ct} className="studio-team font-bold text-[var(--ct)]">{activeDemo.meta.teams.ct}</span>
            <span className="px-1.5 py-0.5 rounded-xs bg-[var(--ct-dim)] text-[var(--ct)] font-bold">
              {activeRound.score[0]}
            </span>
            <span className="text-[var(--text-muted)] text-[11px]">R{activeRound.number}</span>
            <span className="px-1.5 py-0.5 rounded-xs bg-[var(--t-dim)] text-[var(--t)] font-bold">
              {activeRound.score[1]}
            </span>
            <span title={activeDemo.meta.teams.t} className="studio-team font-bold text-[var(--t)]">{activeDemo.meta.teams.t}</span>
          </div>
        ) : null}

        <div className="flex items-center gap-1.5 shrink-0">
          {mapMeta.icon ? (
            <img
              src={mapMeta.icon}
              alt={mapMeta.name}
              className="w-5 h-5 rounded-xs object-contain shrink-0"
            />
          ) : (
            <MapIcon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          )}
          <select
            value={mapId} disabled={mode === 'strat' && !!activeStrat?.review}
            onChange={(e) => {
              const nextMap = e.target.value as MapId;
              setMapId(nextMap);
              if (mode === 'strat') {
                updateActiveStrat((s) => ({ ...s, map: nextMap }));
              }
            }}
            className={`h-[var(--ctl-h)] ${isFullscreen ? 'max-w-[200px]' : 'max-w-[100px] md:max-w-[130px] xl:max-w-[165px] 2xl:max-w-none'} px-1.5 md:px-2.5 rounded border text-xs font-semibold outline-none shrink-0`}
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
          >
            {MAP_LIST.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.zhName}
              </option>
            ))}
          </select>
        </div>
      </div>
      )}

      {/* Right: Map Style, Multi-Level, Layers, Export, Theme, Fullscreen */}
      <div className="studio-actions flex items-center gap-1 xl:gap-1.5 shrink-0 whitespace-nowrap">
        {mode !== 'notes' && (
          <>
            <TacticalTooltip
              placement="bottom"
              title={lang === 'en' ? 'Insert Into Notes Studio' : '一键写入战术笔记'}
              desc={lang === 'en' ? 'Embed current replay round or strat into Markdown note' : '将当前复盘回合或战术板直接插入 Markdown 笔记'}
            >
              <button
                data-testid="write-to-note-btn"
                onClick={() => {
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
                  setLeftPanelOpen(true);
                }}
                className={`h-[var(--ctl-h)] px-2.5 ${isFullscreen ? 'flex' : 'hidden lg:flex'} items-center gap-1.5 rounded border text-xs font-medium whitespace-nowrap border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]`}
              >
                <BookOpen className="w-[var(--ctl-icon)] h-[var(--ctl-icon)] text-[var(--accent)] shrink-0" />
                <span className={fsTextClass}>{tStudio(lang, 'writeNote')}</span>
              </button>
            </TacticalTooltip>
        {/* Official vs Minimalist Vector Style Toggle */}
        <TacticalTooltip
          placement="bottom"
          title={tStudio(lang, 'mapStyleTitle')}
          shortcut="M"
          desc={tStudio(lang, 'mapStyleDesc')}
        >
          <button
            data-testid="map-style-btn"
            onClick={() => setMapStyle(mapStyle === 'official' ? 'vector' : 'official')}
            className={`hidden md:flex h-[var(--ctl-h)] px-1.5 md:px-2.5 items-center gap-1.5 rounded border text-xs font-medium whitespace-nowrap transition-colors ${
              mapStyle === 'vector'
                ? 'bg-[#4DA6FF]/20 border-[#4DA6FF]/60 text-[#93C5FD]'
                : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Layers className="w-[var(--ctl-icon)] h-[var(--ctl-icon)] shrink-0" />
            <span className={fsTextClass}>
              {mapStyle === 'vector' ? tStudio(lang, 'styleVector') : tStudio(lang, 'styleOfficial')}
            </span>
          </button>
        </TacticalTooltip>

        {/* Multi-level floor switcher */}
        {mapMeta.hasLower && (
          <TacticalTooltip
            placement="bottom"
            title={lang === 'en' ? 'Multi-Floor View' : '多层楼层视角'}
            shortcut="L"
            desc={lang === 'en' ? 'Split / Overlay / Upper / Lower' : '并排 / 叠层 / 上层 / 下层'}
          >
            <button
              onClick={cycleFloorMode}
              className="hidden md:flex h-[var(--ctl-h)] px-1.5 md:px-2.5 items-center gap-1 rounded border text-xs font-semibold whitespace-nowrap bg-[#F0B232]/15 border-[#F0B232]/50 text-[#F0B232] hover:bg-[#F0B232]/25"
            >
              <span>{floorLabel[floorMode]}</span>
            </button>
          </TacticalTooltip>
        )}

        {/* Callout Lang */}
        <TacticalTooltip
          placement="bottom"
          title={lang === 'en' ? 'Callout Language' : '报点语言'}
          shortcut="C"
          desc={lang === 'en' ? 'Bilingual / English / Chinese / Hidden' : '双语 / 英文 / 中文 / 隐藏'}
        >
          <button
            onClick={cycleCalloutLang}
            className="hidden md:flex h-[var(--ctl-h)] px-1.5 md:px-2.5 items-center gap-1.5 rounded border text-xs font-medium whitespace-nowrap border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Tag className="w-[var(--ctl-icon)] h-[var(--ctl-icon)] shrink-0" />
            <span className={fsTextClass}>{calloutLabel[calloutLang]}</span>
          </button>
        </TacticalTooltip>

        {/* Layer Quick Toggles */}
        <div className="hidden md:flex items-center gap-1 px-1.5 border-l border-[var(--border-subtle)]">
          <TacticalTooltip placement="bottom" title="视野锥 (FOV)" shortcut="F">
            <button
              onClick={() => toggleLayer('showFov')}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 flex items-center justify-center rounded text-xs ${
                showFov ? 'bg-[var(--bg-active)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Eye className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="bottom" title="移动轨迹" shortcut="T">
            <button
              onClick={() => toggleLayer('showTrails')}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 flex items-center justify-center rounded text-xs ${
                showTrails ? 'bg-[var(--bg-active)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <TrendingUp className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="bottom" title="三模式热力图" shortcut="H" desc="关闭 → 击杀 → 站位 → 道具">
            <button
              data-testid="heatmap-mode-btn"
              onClick={cycleHeatmapMode}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-2 rounded text-[11px] flex items-center justify-center gap-1 ${
                heatmapMode !== 'off'
                  ? 'bg-[#E5484D]/25 text-[#F87171]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Crosshair className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
              {heatmapMode !== 'off' && (
                <span className={`${fsTextClass} font-semibold`}>
                  {heatmapMode === 'kills' ? '击杀' : heatmapMode === 'positions' ? '站位' : '道具'}
                </span>
              )}
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="bottom" title="道具效果图层" shortcut="U">
            <button
              onClick={() => toggleLayer('showUtilities')}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 flex items-center justify-center rounded text-xs ${
                showUtilities ? 'bg-[var(--bg-active)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Flame className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip placement="bottom" title="2D 转点测距尺" shortcut="G" desc="地图拖拽测算距离与跑刀/步枪耗时">
            <button
              data-testid="ruler-btn"
              onClick={() => setRulerActive(!rulerActive)}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 flex items-center justify-center rounded text-xs ${
                rulerActive
                  ? 'bg-[#38BDF8]/25 text-[#38BDF8]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Ruler className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
        </div>

            {mode === 'replay' && activeDemo && (
              <>
                <button title="CS-Scout" data-testid="scout-btn" onClick={() => {
                  useStudioStore.getState().setIsPlaying(false);
                  setScoutOpen(true);
                }} className="hidden md:flex items-center gap-1 h-[var(--ctl-h)] px-1.5 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-xs">
                  <Radar className="w-4 h-4 text-sky-400" /><span className={fsTextClass}>Scout</span>
                </button>
                {scoutOpen && (
                  <React.Suspense fallback={null}>
                    <Scout demo={activeDemo} en={lang === 'en'} close={() => setScoutOpen(false)} />
                  </React.Suspense>
                )}
              </>
            )}
            {mode === 'replay' && (
              <TacticalTooltip
                placement="bottom"
                title={lang === 'en' ? 'Match Analytics' : '对局数据分析'}
                shortcut="Tab"
                desc={lang === 'en' ? 'Team KDA / ADR / Round Economy' : '全队 KDA / ADR / 回合经济波次'}
              >
                <button
                  data-testid="stats-drawer-btn"
                  onClick={() => setStatsDrawerOpen(!statsDrawerOpen)}
                  className={`hidden md:flex h-[var(--ctl-h)] px-1.5 md:px-2.5 items-center gap-1.5 rounded border text-xs font-medium whitespace-nowrap ${
                    statsDrawerOpen
                      ? 'bg-[#F0B232]/20 border-[#F0B232]/60 text-[#F0B232]'
                      : 'border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <BarChart3 className="w-[var(--ctl-icon)] h-[var(--ctl-icon)] text-[#F0B232]" />
                  <span className={fsTextClass}>{tStudio(lang, 'stats')}</span>
                </button>
              </TacticalTooltip>
            )}

            {/* Share / Export */}
            <TacticalTooltip placement="bottom" title={tStudio(lang, 'exportEmbed')}>
              <button
                onClick={() => setExportModalOpen(true)}
                className="hidden md:flex h-[var(--ctl-h)] px-1.5 md:px-2.5 items-center gap-1.5 rounded border border-[var(--border-default)] text-xs font-medium whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Share2 className="w-[var(--ctl-icon)] h-[var(--ctl-icon)] shrink-0" />
                <span className={fsTextClass}>{tStudio(lang, 'exportEmbed')}</span>
                {!isFullscreen && <span className="studio-export-label hidden lg:inline 2xl:hidden">{tStudio(lang, 'exportShort')}</span>}
              </button>
            </TacticalTooltip>
          </>
        )}

        {/* Theme & Language Switch (desktop/tablet inline; mobile in ⋯ overflow) */}
        <TacticalTooltip placement="bottom" title={tStudio(lang, 'toggleLang')}>
          <button
            data-testid="lang-toggle-btn"
            onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
            className="hidden sm:flex h-[var(--ctl-h)] px-1.5 items-center justify-center rounded border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] font-mono-num text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {tStudio(lang, 'langChip')}
          </button>
        </TacticalTooltip>

        <TacticalTooltip placement="bottom" title={tStudio(lang, 'toggleTheme')}>
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="hidden sm:flex h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
          >
            {theme === 'dark' ? (
              <Sun className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            ) : (
              <Moon className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            )}
          </button>
        </TacticalTooltip>

        <TacticalTooltip placement="bottom" title={tStudio(lang, 'shortcuts')} shortcut="?">
          <button
            onClick={() => setShortcutsOpen(true)}
            className="hidden md:flex h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1 xl:px-1.5 items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
          >
            <HelpCircle className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          </button>
        </TacticalTooltip>

        <TacticalTooltip placement="bottom" title={isFullscreen ? tStudio(lang, 'exitFullscreen') : tStudio(lang, 'enterFullscreen')}>
          <button
            data-testid="fullscreen-btn"
            onClick={requestHostFullscreen}
            className={`hidden sm:flex h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 md:px-2 items-center justify-center gap-1.5 rounded border text-xs font-semibold transition-colors ${
              isFullscreen
                ? 'bg-[#F0B232]/20 border-[#F0B232]/60 text-[#F0B232]'
                : 'border-transparent hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]'
            }`}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
                <span className={fsTextClass}>{tStudio(lang, 'exitFullscreen')}</span>
              </>
            ) : (
              <Maximize2 className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            )}
          </button>
        </TacticalTooltip>

        {/* Mobile / Compact Overflow Menu (visible whenever viewport < 1024px) */}
        {isTabletOrSmaller && (
          <div className="relative shrink-0" ref={moreRef}>
            <button
              type="button"
              data-testid="mobile-more-btn"
              onClick={() => setMoreOpen((v) => !v)}
              className={`h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1.5 flex items-center justify-center rounded border text-xs transition-colors ${
                moreOpen
                  ? 'bg-[var(--accent-dim)] border-[var(--accent)] text-[var(--accent)]'
                  : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
              title={tStudio(lang, 'mobileMore')}
              aria-label={tStudio(lang, 'mobileMore')}
            >
              <MoreHorizontal className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>

            {moreOpen && (
              <div
                data-testid="mobile-more-popover"
                className="fixed right-2 top-[calc(var(--tb-h)+4px)] w-[min(320px,calc(100vw-16px))] max-h-[calc(100dvh-var(--tb-h)-16px)] overflow-y-auto tactical-scroll rounded-lg border p-2.5 shadow-2xl z-50 flex flex-col gap-2.5 text-xs whitespace-normal"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                {mode !== 'notes' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        {lang === 'en' ? 'Map' : '当前地图'}
                      </span>
                      <select
                        value={mapId} disabled={mode === 'strat' && !!activeStrat?.review}
                        onChange={(e) => {
                          const nextMap = e.target.value as MapId;
                          setMapId(nextMap);
                          if (mode === 'strat') {
                            updateActiveStrat((s) => ({ ...s, map: nextMap }));
                          }
                        }}
                        className="h-8 px-2 rounded border text-xs font-semibold flex-1 max-w-[190px] outline-none"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {MAP_LIST.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} · {m.zhName}
                          </option>
                        ))}
                      </select>
                    </div>

                    {mode === 'strat' && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onNewBoard();
                            setMoreOpen(false);
                          }}
                          className="h-8 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[#F0B232] font-semibold flex items-center justify-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> {tStudio(lang, 'newStrat')}
                        </button>
                        <button
                          type="button" hidden={!!activeStrat?.review}
                          onClick={() => {
                            setStratViewMode('edit');
                            setMoreOpen(false);
                          }}
                          className={`h-8 rounded font-semibold ${
                            stratViewMode === 'edit'
                              ? 'bg-[#4DA6FF] text-[#0B0E13]'
                              : 'border border-[var(--border-default)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {tStudio(lang, 'editMode')}
                        </button>
                        <button
                          type="button" hidden={!!activeStrat?.review}
                          onClick={() => {
                            setStratViewMode('present');
                            setMoreOpen(false);
                          }}
                          className={`h-8 rounded font-semibold ${
                            stratViewMode === 'present'
                              ? 'bg-[#30A46C] text-white'
                              : 'border border-[var(--border-default)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {tStudio(lang, 'presentMode')}
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMapStyle(mapStyle === 'official' ? 'vector' : 'official');
                        }}
                        className="h-8 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] flex items-center justify-center gap-1.5 font-medium"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>{mapStyle === 'vector' ? tStudio(lang, 'styleVector') : tStudio(lang, 'styleOfficial')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={cycleCalloutLang}
                        className="h-8 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] flex items-center justify-center gap-1.5 font-medium"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>{calloutLabel[calloutLang]}</span>
                      </button>
                      {mapMeta.hasLower && (
                        <button
                          type="button"
                          onClick={cycleFloorMode}
                          className="col-span-2 h-8 px-2 rounded border border-[#F0B232]/50 bg-[#F0B232]/15 text-[#F0B232] font-semibold"
                        >
                          {floorLabel[floorMode]}
                        </button>
                      )}
                    </div>

                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                        {lang === 'en' ? 'Tactical Layers' : '图层与工具'}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleLayer('showFov')}
                          className={`h-8 rounded border text-[11px] font-medium flex items-center justify-center gap-1 ${
                            showFov
                              ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" /> FOV
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayer('showTrails')}
                          className={`h-8 rounded border text-[11px] font-medium flex items-center justify-center gap-1 ${
                            showTrails
                              ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          <TrendingUp className="w-3.5 h-3.5" /> {lang === 'en' ? 'Trails' : '轨迹'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayer('showUtilities')}
                          className={`h-8 rounded border text-[11px] font-medium flex items-center justify-center gap-1 ${
                            showUtilities
                              ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Flame className="w-3.5 h-3.5" /> {lang === 'en' ? 'Util' : '道具'}
                        </button>
                        <button
                          type="button"
                          onClick={cycleHeatmapMode}
                          className={`h-8 rounded border text-[11px] font-medium flex items-center justify-center gap-1 ${
                            heatmapMode !== 'off'
                              ? 'bg-[#E5484D]/25 border-[#E5484D]/50 text-[#F87171]'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Crosshair className="w-3.5 h-3.5" /> {lang === 'en' ? 'Heat' : '热力'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRulerActive(!rulerActive);
                            setMoreOpen(false);
                          }}
                          className={`h-8 rounded border text-[11px] font-medium flex items-center justify-center gap-1 ${
                            rulerActive
                              ? 'bg-[#38BDF8]/25 border-[#38BDF8]/50 text-[#38BDF8]'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Ruler className="w-3.5 h-3.5" /> {lang === 'en' ? 'Ruler' : '测距'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreOpen(false);
                            fileInputRef.current?.click();
                          }}
                          className="h-8 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[11px] font-medium flex items-center justify-center gap-1"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-[#F0B232]" /> {tStudio(lang, 'importShort')}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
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
                          setMoreOpen(false);
                        }}
                        className="h-8 px-2 rounded border border-[var(--accent)]/40 bg-[var(--accent-dim)] text-[var(--accent)] font-semibold flex items-center justify-center gap-1"
                      >
                        <BookOpen className="w-3.5 h-3.5" /> {tStudio(lang, 'writeNote')}
                      </button>
                      {mode === 'replay' && activeDemo && (
                        <button className="h-8 rounded border border-[var(--border-default)]" onClick={() => {
                          useStudioStore.getState().setIsPlaying(false);
                          setMoreOpen(false);
                          setScoutOpen(true);
                        }}>CS-Scout</button>
                      )}
                      {mode === 'replay' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setStatsDrawerOpen(true);
                            setMoreOpen(false);
                          }}
                          className="h-8 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-semibold flex items-center justify-center gap-1"
                        >
                          <BarChart3 className="w-3.5 h-3.5 text-[#F0B232]" /> {tStudio(lang, 'stats')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setExportModalOpen(true);
                            setMoreOpen(false);
                          }}
                          className="h-8 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-semibold flex items-center justify-center gap-1"
                        >
                          <Share2 className="w-3.5 h-3.5" /> {tStudio(lang, 'exportShort')}
                        </button>
                      )}
                    </div>
                  </>
                )}

                <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
                    className="h-8 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-mono-num font-bold"
                  >
                    {tStudio(lang, 'langChip')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                    className="h-8 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] flex items-center justify-center"
                    title={tStudio(lang, 'toggleTheme')}
                  >
                    {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShortcutsOpen(true);
                      setMoreOpen(false);
                    }}
                    className="h-8 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] flex items-center justify-center"
                    title={tStudio(lang, 'shortcuts')}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      requestHostFullscreen();
                      setMoreOpen(false);
                    }}
                    className="h-8 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] flex items-center justify-center"
                    title={tStudio(lang, 'enterFullscreen')}
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {mode === 'replay' && (
                  <button
                    type="button"
                    onClick={() => {
                      setExportModalOpen(true);
                      setMoreOpen(false);
                    }}
                    className="h-8 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-medium flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" /> {tStudio(lang, 'exportEmbed')}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {!(mode === 'strat' && stratViewMode === 'present' && !activeStrat?.review) &&
        <TacticalTooltip placement="bottom" title={lang === 'en' ? 'Toggle Right Panel' : '切换右侧详情面板'}>
          <button
            onClick={() => {
              const next = !rightPanelOpen;
              setRightPanelOpen(next);
              if (next && isCompact) setLeftPanelOpen(false);
            }}
            className="h-[var(--ctl-h)] min-w-[var(--ctl-h)] px-1 xl:px-1.5 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
          >
            {rightPanelOpen ? (
              <PanelRightClose className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            ) : (
              <PanelRightOpen className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            )}
          </button>
        </TacticalTooltip>}
      </div>
    </header>
  );
};
