import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Camera,
  Eraser,
  MapPin,
  MousePointer2,
  Palette,
  Pencil,
  Pentagon,
  Redo2,
  Route,
  Spline,
  Type,
  Undo2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { LineupCatalog } from './LineupCatalog';
import { MAP_FORMATIONS } from '../data/formations';
import { PRO_LINEUPS } from '../data/proLineups';
import { useStudioStore } from '../store/useStudioStore';
import type { GrenadeType } from '../types/replay';
import type { StratTool } from '../types/strat';
import { TacticalTooltip } from './TacticalTooltip';
import { GrenadeGlyph } from './icons/CsIcons';

interface StratToolbarProps {
  activeUtilityType: GrenadeType;
  setActiveUtilityType: (g: GrenadeType) => void;
  onSnapshotPng: () => void;
  onToggleRecordWebm: () => void;
  isOverlay?: boolean;
  panelWidth?: number;
  onClose?: () => void;
}

const COLORS = ['#F0B232', '#4DA6FF', '#E5484D', '#30A46C', '#E2E8F0'];

const UTIL_ITEMS: { id: GrenadeType; label: string; short: string; enShort: string; key: string; color: string; desc: string }[] = [
  { id: 'smoke', label: '投掷烟雾弹', short: '烟雾', enShort: 'Smoke', key: '1', color: '#CBD5E1', desc: '按住站位点拖向落点生成烟雾扩散' },
  { id: 'molotov', label: '投掷燃烧瓶', short: '燃烧', enShort: 'Fire', key: '2', color: '#FB923C', desc: '按住站位点拖向落点生成火焰蔓延' },
  { id: 'flash', label: '投掷闪光弹', short: '闪光', enShort: 'Flash', key: '3', color: '#FACC15', desc: '按住站位点拖向落点生成爆闪效果' },
  { id: 'he', label: '投掷高爆手雷', short: '高爆', enShort: 'HE', key: '4', color: '#F87171', desc: '按住站位点拖向落点生成爆炸瞬间' },
];

type PopoverKind = 'formations' | 'lineups' | 'colors' | null;

function computePopoverStyle(anchor: DOMRect | null, width: number, estimatedHeight: number): React.CSSProperties {
  if (!anchor) return { left: 16, top: 64 };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rightSpace = vw - anchor.right;
  const left =
    rightSpace >= width + 16
      ? anchor.right + 8
      : Math.max(8, anchor.left - width - 8);
  const top = Math.max(8, Math.min(vh - estimatedHeight - 12, anchor.top));
  return { position: 'fixed', left, top, width: Math.min(width, vw - 16), zIndex: 80 };
}

export const StratToolbar: React.FC<StratToolbarProps> = ({
  activeUtilityType,
  setActiveUtilityType,
  onSnapshotPng,
  onToggleRecordWebm,
  isOverlay = false,
  panelWidth,
  onClose,
}) => {
  const mapId = useStudioStore((s) => s.mapId);
  const stratTool = useStudioStore((s) => s.stratTool);
  const setStratTool = useStudioStore((s) => s.setStratTool);
  const drawColor = useStudioStore((s) => s.drawColor);
  const setDrawColor = useStudioStore((s) => s.setDrawColor);
  const undoStrat = useStudioStore((s) => s.undoStrat);
  const redoStrat = useStudioStore((s) => s.redoStrat);
  const canUndo = useStudioStore((s) => s.stratUndoStack.length > 0);
  const canRedo = useStudioStore((s) => s.stratRedoStack.length > 0);
  const applyFormation = useStudioStore((s) => s.applyFormation);
  const insertProLineup = useStudioStore((s) => s.insertProLineup);
  const isRecordingVideo = useStudioStore((s) => s.isRecordingVideo);
  const en = useStudioStore((s) => s.lang === 'en');

  const [popover, setPopover] = useState<PopoverKind>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [catalog, setCatalog] = useState(false);

  const rootRef = useRef<HTMLElement>(null);
  const formations = MAP_FORMATIONS[mapId] || [];
  const proLineups = PRO_LINEUPS[mapId] || [];

  useEffect(() => {
    if (!popover) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-toolbar-popover]') || rootRef.current?.contains(target)) return;
      setPopover(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [popover]);

  const openPopover = (kind: PopoverKind, e: React.MouseEvent<HTMLButtonElement>) => {
    if (popover === kind) {
      setPopover(null);
      return;
    }
    setAnchorRect(e.currentTarget.getBoundingClientRect());
    setPopover(kind);
  };

  // Dynamic column calculation strictly driven by panelWidth — never breaks under extreme resize!
  const cols =
    panelWidth === undefined
      ? 1
      : panelWidth < 88
        ? 1
        : panelWidth < 152
          ? 2
          : panelWidth < 212
            ? 3
            : 4;
  const showLabels = cols >= 2;

  const toolItems: {
    id: StratTool;
    short: string;
    enShort: string;
    label: string;
    desc: string;
    keyHint: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'select', short: '选择', enShort: 'Select', label: '选择 / 框选操控', desc: '点选或框选队员与道具，拖拽移动及旋转朝向', keyHint: 'V', icon: <MousePointer2 className="w-4 h-4" /> },
    { id: 'waypoint', short: '走位', enShort: 'Route', label: '走位路线', desc: '点击地图添加路线点，自动沿通道绕开墙体', keyHint: 'W', icon: <Route className="w-4 h-4" /> },
    { id: 'lineup', short: '瞄点', enShort: 'Aim', label: '道具瞄点说明卡', desc: '按住站位点拖向落点生成永久瞄点参考卡', keyHint: 'U', icon: <MapPin className="w-4 h-4" /> },
    { id: 'arrow', short: '箭头', enShort: 'Arrow', label: '进攻实线箭头', desc: '拖拽绘制主攻或夹击推进方向箭头', keyHint: 'A', icon: <ArrowUpRight className="w-4 h-4" /> },
    { id: 'dashed', short: '转点', enShort: 'Rotate', label: '虚线转点路径', desc: '拖拽绘制假打转点、绕后或联动路线', keyHint: 'D', icon: <Spline className="w-4 h-4" /> },
    { id: 'pen', short: '画笔', enShort: 'Pen', label: '自由战术画笔', desc: '手绘区域分割或临时战术路线草图', keyHint: 'P', icon: <Pencil className="w-4 h-4" /> },
    { id: 'zone', short: '区域', enShort: 'Area', label: '控图区域多边形', desc: '逐点点击勾勒控图或交叉火力域，双击闭合', keyHint: 'Z', icon: <Pentagon className="w-4 h-4" /> },
    { id: 'text', short: '文字', enShort: 'Text', label: '地图文字标注', desc: '点击画布添加简短地名或执行要领备注', keyHint: 'T', icon: <Type className="w-4 h-4" /> },
    { id: 'eraser', short: '擦除', enShort: 'Erase', label: '点击擦除对象', desc: '点击擦除手绘标注、箭头、多边形或道具', keyHint: 'E', icon: <Eraser className="w-4 h-4" /> },
  ];

  const renderToolBtn = (t: (typeof toolItems)[number]) => {
    const active = stratTool === t.id;
    return (
      <TacticalTooltip key={t.id} title={t.label} shortcut={t.keyHint} desc={t.desc}>
        <button
          type="button"
          data-testid={`tool-${t.id}`}
          aria-label={en ? t.enShort : t.label}
          aria-pressed={active}
          onClick={() => setStratTool(active ? 'select' : t.id)}
          className={`w-full rounded-md relative flex flex-col items-center justify-center transition-colors border ${
            showLabels ? 'h-11 gap-0.5 px-1' : 'h-9'
          } ${
            active
              ? 'bg-[#F0B232] text-[#0B0E13] border-[#F0B232] font-bold'
              : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          {t.icon}
          {showLabels && (
            <span className="text-[11px] font-medium leading-none whitespace-nowrap">
              {en ? t.enShort : t.short}
            </span>
          )}
          {!showLabels && (
            <span className={`absolute bottom-0.5 right-1 font-mono-num text-[8px] leading-none ${active ? 'text-[#0B0E13]/85 font-bold' : 'text-[var(--text-muted)]'}`}>
              {t.keyHint}
            </span>
          )}
        </button>
      </TacticalTooltip>
    );
  };

  const renderUtilBtn = (u: (typeof UTIL_ITEMS)[number]) => {
    const active = stratTool === 'utility' && activeUtilityType === u.id;
    return (
      <TacticalTooltip key={u.id} title={u.label} shortcut={u.key} desc={u.desc}>
        <button
          type="button"
          data-testid={`tool-util-${u.id}`}
          aria-pressed={active}
          aria-label={en ? u.id : u.label}
          onClick={() => {
            setActiveUtilityType(u.id);
            setStratTool('utility');
          }}
          className={`w-full rounded-md relative flex flex-col items-center justify-center transition-colors border ${
            showLabels ? 'h-11 gap-0.5 px-1' : 'h-9'
          } ${
            active
              ? 'bg-[#F0B232] text-[#0B0E13] border-[#F0B232] font-bold'
              : 'border-transparent hover:bg-[var(--bg-hover)]'
          }`}
          style={!active ? { color: u.color } : undefined}
        >
          <GrenadeGlyph type={u.id} className="h-4" />
          {showLabels && (
            <span className={`text-[11px] font-medium leading-none whitespace-nowrap ${active ? 'text-[#0B0E13]' : 'text-[var(--text-secondary)]'}`}>
              {en ? u.enShort : u.short}
            </span>
          )}
          {!showLabels && (
            <span className={`absolute bottom-0.5 right-1 font-mono-num text-[8px] leading-none ${active ? 'text-[#0B0E13]/85 font-bold' : 'text-[var(--text-muted)]'}`}>
              {u.key}
            </span>
          )}
        </button>
      </TacticalTooltip>
    );
  };

  const coreTools = toolItems.filter((x) => x.id === 'select' || x.id === 'waypoint');
  const lineupTool = toolItems.find((x) => x.id === 'lineup')!;
  const drawTools = toolItems.filter((x) => !['select', 'waypoint', 'lineup'].includes(x.id));

  return (
    <aside
      ref={rootRef}
      data-testid="strat-toolbar"
      data-cols={cols}
      className={`${
        isOverlay
          ? 'w-[var(--rail-w)] absolute inset-y-0 left-0 z-40 shadow-2xl border-r'
          : 'w-full h-full min-w-0 flex-1'
      } flex flex-col overflow-y-auto overflow-x-hidden tactical-scroll p-1.5 gap-2 select-none`}
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {isOverlay && onClose && (
        <button
          type="button"
          onClick={onClose}
          className="w-full h-6 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
          aria-label="Close tools drawer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Section 1: 5-Player Formation & Pro Lineup Library */}
      <div
        className="grid gap-1 w-full shrink-0"
        style={{ gridTemplateColumns: cols >= 2 ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' }}
      >
        <TacticalTooltip title="一键 5 人布阵" desc="按当前地图快速摆放 CT/T 默认站位">
          <button
            type="button"
            data-testid="formation-menu-btn"
            onClick={(e) => openPopover('formations', e)}
            className={`w-full h-8 rounded-md flex items-center justify-center gap-1 transition-colors border whitespace-nowrap px-1 ${
              popover === 'formations'
                ? 'bg-[#F0B232] text-[#0B0E13] border-[#F0B232] font-bold'
                : 'bg-[var(--bg-elevated)] border-[var(--border-default)] text-[#F0B232] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            {showLabels && <span className="text-[11px] font-semibold">{en ? 'Setup' : '布阵'}</span>}
          </button>
        </TacticalTooltip>

        <TacticalTooltip title="职业实用道具库" desc="一键插入标准瞄点卡或动画爆弹道具">
          <button
            type="button"
            data-testid="pro-lineups-btn"
            onClick={(e) => openPopover('lineups', e)}
            className={`w-full h-8 rounded-md flex items-center justify-center gap-1 transition-colors border whitespace-nowrap px-1 ${
              popover === 'lineups'
                ? 'bg-[#38BDF8] text-[#0B0E13] border-[#38BDF8] font-bold'
                : 'bg-[var(--bg-elevated)] border-[var(--border-default)] text-[#38BDF8] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            {showLabels && <span className="text-[11px] font-semibold">{en ? 'Nades' : '道具'}</span>}
          </button>
        </TacticalTooltip>
      </div>

      {/* Section 2: Unified Core + Grenades Group (fixes detached grenade row!) */}
      <div className="flex flex-col gap-1 w-full shrink-0 border-t border-[var(--border-subtle)] pt-1.5">
        {showLabels && (
          <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {en ? 'Core & Nades' : '编排与道具'}
          </div>
        )}
        <div
          className="grid gap-1 w-full"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {coreTools.map(renderToolBtn)}
          {UTIL_ITEMS.map(renderUtilBtn)}
          {renderToolBtn(lineupTool)}
        </div>
      </div>

      {/* Section 3: Tactical Annotation Tools */}
      <div className="flex flex-col gap-1 w-full shrink-0 border-t border-[var(--border-subtle)] pt-1.5">
        {showLabels && (
          <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {en ? 'Annotations' : '战术标绘'}
          </div>
        )}
        <div
          className="grid gap-1 w-full"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {drawTools.map(renderToolBtn)}
        </div>
      </div>

      {/* Section 4: Adaptive Color / Undo / Redo / Snapshot / Record Strip */}
      <div className="mt-auto pt-1.5 border-t border-[var(--border-subtle)] shrink-0 w-full">
        <div
          className="grid gap-1 w-full"
          style={{
            gridTemplateColumns:
              cols >= 3
                ? 'repeat(5, minmax(0, 1fr))'
                : cols === 2
                  ? 'repeat(3, minmax(0, 1fr))'
                  : 'minmax(0, 1fr)',
          }}
        >
          <TacticalTooltip title="标注颜色" desc="调整箭头、画笔、区域及文字颜色">
            <button
              type="button"
              onClick={(e) => openPopover('colors', e)}
              className="w-full h-8 rounded-md border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-hover)]"
            >
              <span
                className="w-4 h-4 rounded-full border border-white/60 flex items-center justify-center"
                style={{ backgroundColor: drawColor }}
              >
                <Palette className="w-2.5 h-2.5 text-[#0B0E13] opacity-70" />
              </span>
            </button>
          </TacticalTooltip>

          <TacticalTooltip title="撤销" shortcut="Ctrl+Z">
            <button
              type="button"
              data-testid="undo-btn"
              onClick={undoStrat}
              disabled={!canUndo}
              className="w-full h-8 rounded-md border border-[var(--border-subtle)] flex items-center justify-center disabled:opacity-30 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
          </TacticalTooltip>

          <TacticalTooltip title="重做" shortcut="Ctrl+Shift+Z">
            <button
              type="button"
              data-testid="redo-btn"
              onClick={redoStrat}
              disabled={!canRedo}
              className="w-full h-8 rounded-md border border-[var(--border-subtle)] flex items-center justify-center disabled:opacity-30 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </TacticalTooltip>

          <TacticalTooltip title="导出高清截图" desc="将当前战术板画面保存为 PNG 图片">
            <button
              type="button"
              onClick={onSnapshotPng}
              className="w-full h-8 rounded-md border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[#4DA6FF]"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          </TacticalTooltip>

          <TacticalTooltip title={isRecordingVideo ? '停止并保存录像' : '录制战术动画'} desc="导出高清 WebM 动态战术视频">
            <button
              type="button"
              onClick={onToggleRecordWebm}
              className={`w-full h-8 rounded-md border flex items-center justify-center transition-colors ${
                isRecordingVideo
                  ? 'bg-[#E5484D] border-[#E5484D] text-white'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
            </button>
          </TacticalTooltip>
        </div>
      </div>

      {/* Fixed Viewport-Clamped Popovers (never clipped by scroll containers!) */}
      {popover === 'formations' && (
        <div
          data-testid="formation-popover"
          data-toolbar-popover="1"
          style={{
            ...computePopoverStyle(anchorRect, 224, 260),
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          }}
          className="rounded-lg border p-1.5 shadow-2xl flex flex-col gap-1 max-h-[75dvh] overflow-y-auto tactical-scroll"
        >
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            一键摆放 5 人默认布阵
          </div>
          {formations.map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`formation-preset-${f.side.toLowerCase()}`}
              onClick={() => {
                applyFormation(f.id);
                setPopover(null);
              }}
              className="px-2.5 py-1.5 rounded text-left text-xs flex items-center justify-between hover:bg-[var(--bg-hover)] transition-colors"
            >
              <span className="font-medium text-[var(--text-primary)]">{f.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-xs font-mono-num text-[10px] font-bold ${
                  f.side === 'CT'
                    ? 'bg-[var(--ct-dim)] text-[var(--ct)]'
                    : 'bg-[var(--t-dim)] text-[var(--t)]'
                }`}
              >
                {f.side}
              </span>
            </button>
          ))}
        </div>
      )}

      {popover === 'lineups' && (
        <div
          data-testid="pro-lineups-popover"
          data-toolbar-popover="1"
          style={{
            ...computePopoverStyle(anchorRect, 320, 420),
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          }}
          className="max-h-[min(68dvh,520px)] overflow-y-auto tactical-scroll rounded-lg border p-2 shadow-2xl flex flex-col gap-1.5"
        >
          <div className="flex gap-1 shrink-0 text-xs sticky -top-2 bg-[var(--bg-panel)] py-1">
            <button
              type="button"
              className={`flex-1 rounded py-1 ${!catalog ? 'bg-[var(--bg-hover)] font-bold' : ''}`}
              onClick={() => setCatalog(false)}
            >
              {en ? 'Presets' : '精选道具'}
            </button>
            <button
              type="button"
              data-testid="catalog-btn"
              className={`flex-1 rounded py-1 ${catalog ? 'bg-[var(--bg-hover)] font-bold' : ''}`}
              onClick={() => setCatalog(true)}
            >
              CS2Tricks
            </button>
            <button
              type="button"
              className="px-1"
              aria-label="Close"
              onClick={() => setPopover(null)}
            >
              <X size={14} />
            </button>
          </div>
          {catalog ? (
            <LineupCatalog key={mapId} mapId={mapId} close={() => setPopover(null)} />
          ) : (
            <>
              <div className="px-1 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                地图实用道具点位库 ({proLineups.length})
              </div>
              {proLineups.map((item) => (
                <div
                  key={item.id}
                  className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col gap-1.5"
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {item.title}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] line-clamp-2">
                    {item.note}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`insert-lineup-${item.id}`}
                      onClick={() => {
                        insertProLineup(item, false);
                        setPopover(null);
                      }}
                      className="flex-1 h-6 rounded bg-[#F0B232]/20 hover:bg-[#F0B232]/30 text-[#FCD34D] text-[10px] font-semibold"
                    >
                      + 插入瞄点卡
                    </button>
                    <button
                      type="button"
                      data-testid={`insert-util-${item.id}`}
                      onClick={() => {
                        insertProLineup(item, true);
                        setPopover(null);
                      }}
                      className="flex-1 h-6 rounded bg-[#38BDF8]/20 hover:bg-[#38BDF8]/30 text-[#7DD3FC] text-[10px] font-semibold"
                    >
                      + 设为动画道具
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {popover === 'colors' && (
        <div
          data-toolbar-popover="1"
          style={{
            ...computePopoverStyle(anchorRect, 152, 46),
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          }}
          className="p-2 rounded-lg border shadow-2xl flex items-center justify-between gap-1.5"
        >
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setDrawColor(c);
                setPopover(null);
              }}
              className={`w-5 h-5 rounded-full border-2 ${
                drawColor === c ? 'border-white scale-110' : 'border-transparent'
              }`}
              style={{ backgroundColor: c }}
              title={c}
            />
          ))}
        </div>
      )}
    </aside>
  );
};
