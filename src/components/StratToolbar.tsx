import React, { useState } from 'react';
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
  onClose?: () => void;
}

const COLORS = ['#F0B232', '#4DA6FF', '#E5484D', '#30A46C', '#E2E8F0'];

const UTIL_ITEMS: { id: GrenadeType; label: string; key: string; color: string; icon: React.ReactNode }[] = [
  { id: 'smoke', label: '烟雾弹', key: '1', color: '#CBD5E1', icon: <GrenadeGlyph type="smoke" className="h-[var(--ctl-icon)]" /> },
  { id: 'molotov', label: '燃烧瓶', key: '2', color: '#FB923C', icon: <GrenadeGlyph type="molotov" className="h-[var(--ctl-icon)]" /> },
  { id: 'flash', label: '闪光弹', key: '3', color: '#FACC15', icon: <GrenadeGlyph type="flash" className="h-[var(--ctl-icon)]" /> },
  { id: 'he', label: '高爆手雷', key: '4', color: '#F87171', icon: <GrenadeGlyph type="he" className="h-[var(--ctl-icon)]" /> },
];

export const StratToolbar: React.FC<StratToolbarProps> = ({
  activeUtilityType,
  setActiveUtilityType,
  onSnapshotPng,
  onToggleRecordWebm,
  isOverlay = false,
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

  const [formationsOpen, setFormationsOpen] = useState(false);
  const [catalog, setCatalog] = useState(false);
  const en = useStudioStore(s => s.lang === 'en');
  const [lineupsLibOpen, setLineupsLibOpen] = useState(false);
  const [colorsOpen, setColorsOpen] = useState(false);

  const formations = MAP_FORMATIONS[mapId] || [];
  const proLineups = PRO_LINEUPS[mapId] || [];

  const labels: Partial<Record<StratTool, string>> = en
    ? { select: 'Select', waypoint: 'Route', lineup: 'Aim', arrow: 'Arrow', dashed: 'Rotate', pen: 'Pen', zone: 'Area', text: 'Text', eraser: 'Erase' }
    : { select: '选择', waypoint: '走位', lineup: '瞄点', arrow: '箭头', dashed: '转点', pen: '画笔', zone: '区域', text: '文字', eraser: '擦除' };
  const mainTools: { id: StratTool; label: string; desc: string; icon: React.ReactNode; keyHint: string }[] = [
    { id: 'select', label: '选择 / 框选操控', desc: '点选或框选队员与道具，拖拽移动及旋转朝向', icon: <MousePointer2 className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'V' },
    { id: 'waypoint', label: '走位路线', desc: '点击地图添加路线点，自动沿通道绕开墙体', icon: <Route className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'W' },
    { id: 'lineup', label: '道具瞄点说明卡', desc: '按住站位点拖向落点生成永久瞄点参考卡', icon: <MapPin className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'U' },
    { id: 'arrow', label: '进攻实线箭头', desc: '拖拽绘制主攻或夹击推进方向箭头', icon: <ArrowUpRight className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'A' },
    { id: 'dashed', label: '虚线转点路径', desc: '拖拽绘制假打转点、绕后或联动路线', icon: <Spline className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'D' },
    { id: 'pen', label: '自由战术画笔', desc: '手绘区域分割或临时战术路线草图', icon: <Pencil className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'P' },
    { id: 'zone', label: '控图区域多边形', desc: '逐点点击勾勒控图或交叉火力域，双击闭合', icon: <Pentagon className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'Z' },
    { id: 'text', label: '地图文字标注', desc: '点击画布添加简短地名或执行要领备注', icon: <Type className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'T' },
    { id: 'eraser', label: '点击擦除对象', desc: '点击擦除手绘标注、箭头、多边形或道具', icon: <Eraser className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />, keyHint: 'E' },
  ];

  return (
    <aside
      data-testid="strat-toolbar"
      className={`${
        isOverlay
          ? 'w-[var(--rail-w)] absolute inset-y-0 left-0 z-40 shadow-2xl'
          : 'w-[var(--rail-w)] shrink-0 relative z-20'
      } flex flex-col items-center border-r py-2 gap-1.5 select-none`}
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {isOverlay && onClose && (
        <button
          type="button"
          onClick={onClose}
          className="w-[var(--rail-btn)] h-6 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          aria-label="Close tools drawer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {/* 1-Click 5-Player Formation Preset Button */}
      <div className="relative">
        <TacticalTooltip title="一键 5 人布阵" desc="按当前地图快速摆放 CT/T 默认站位">
          <button
            data-testid="formation-menu-btn"
            onClick={() => {
              setFormationsOpen((v) => !v);
              setLineupsLibOpen(false);
              setColorsOpen(false);
            }}
            className={`w-[var(--rail-btn)] h-[var(--rail-btn)] rounded flex flex-col items-center justify-center transition-colors border ${
              formationsOpen
                ? 'bg-[#F0B232] text-[#0B0E13] border-[#F0B232]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-default)] text-[#F0B232] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Users className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" /><span className="tool-name">{en ? "Setup" : "布阵"}</span>
          </button>
        </TacticalTooltip>

        {formationsOpen && (
          <div
            data-testid="formation-popover"
            className="absolute left-12 top-0 w-52 max-w-[calc(100vw-68px)] rounded border p-1.5 shadow-2xl z-50 flex flex-col gap-1"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              一键摆放 5 人默认布阵
            </div>
            {formations.map((f) => (
              <button
                key={f.id}
                data-testid={`formation-preset-${f.side.toLowerCase()}`}
                onClick={() => {
                  applyFormation(f.id);
                  setFormationsOpen(false);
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
      </div>

      {/* Pro Lineups Quick Library */}
      <div className="relative">
        <TacticalTooltip title="职业实用道具库" desc="一键插入标准瞄点卡或动画爆弹道具">
          <button
            data-testid="pro-lineups-btn"
            onClick={() => {
              setLineupsLibOpen((v) => !v);
              setFormationsOpen(false);
              setColorsOpen(false);
            }}
            className={`w-[var(--rail-btn)] h-[var(--rail-btn)] rounded flex flex-col items-center justify-center transition-colors border ${
              lineupsLibOpen
                ? 'bg-[#38BDF8] text-[#0B0E13] border-[#38BDF8]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-default)] text-[#38BDF8] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <BookOpen className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" /><span className="tool-name">{en ? "Nades" : "道具"}</span>
          </button>
        </TacticalTooltip>

        {lineupsLibOpen && (
          <div
            data-testid="pro-lineups-popover"
            className="absolute left-12 top-0 w-80 max-w-[calc(100vw-68px)] max-h-[min(54dvh,520px)] overflow-y-auto tactical-scroll rounded border p-2 shadow-2xl z-50 flex flex-col gap-1.5"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex gap-1 shrink-0 text-xs sticky -top-2 bg-[var(--bg-panel)] py-1">
              <button className={`flex-1 rounded py-1 ${!catalog ? 'bg-[var(--bg-hover)] font-bold' : ''}`}
                onClick={() => setCatalog(false)}>{en ? 'Presets' : '精选道具'}</button>
              <button data-testid="catalog-btn" className={`flex-1 rounded py-1 ${catalog ? 'bg-[var(--bg-hover)] font-bold' : ''}`}
                onClick={() => setCatalog(true)}>CS2Tricks</button>
              <button className="px-1" aria-label="Close" onClick={() => setLineupsLibOpen(false)}><X size={14} /></button>
            </div>
            {catalog ? <LineupCatalog key={mapId} mapId={mapId} close={() => setLineupsLibOpen(false)} /> : (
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
                        data-testid={`insert-lineup-${item.id}`}
                        onClick={() => {
                          insertProLineup(item, false);
                          setLineupsLibOpen(false);
                        }}
                        className="flex-1 h-6 rounded bg-[#F0B232]/20 hover:bg-[#F0B232]/30 text-[#FCD34D] text-[10px] font-semibold"
                      >
                        + 插入瞄点卡
                      </button>
                      <button
                        data-testid={`insert-util-${item.id}`}
                        onClick={() => {
                          insertProLineup(item, true);
                          setLineupsLibOpen(false);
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
      </div>

      <div className="w-6 h-px bg-[var(--border-subtle)] my-0.5" />

      {/* Direct Utility Throw Group (1-4 shortcuts) */}
      <div className="rail-utilities flex flex-col items-center gap-1">
        {UTIL_ITEMS.map((u) => {
          const active = stratTool === 'utility' && activeUtilityType === u.id;
          return (
            <TacticalTooltip
              key={u.id}
              title={`投掷 ${u.label}`}
              shortcut={u.key}
              desc="按住站位点拖向落点生成实时动画道具"
            >
              <button
                aria-pressed={active} aria-label={en ? u.id : u.label}
                data-testid={`tool-util-${u.id}`}
                onClick={() => {
                  setActiveUtilityType(u.id);
                  setStratTool('utility');
                }}
                className={`w-[var(--rail-btn)] h-[var(--rail-btn)] rounded relative flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-[#F0B232] text-[#0B0E13] font-bold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
                style={!active ? { color: u.color } : undefined}
              >
                {u.icon}<span className="tool-name">{en ? (u.id === 'molotov' ? 'Fire' : u.id) : u.label.slice(0, 2)}</span>
                <span
                  className={`absolute bottom-0.5 right-1 font-mono-num text-[9px] leading-none ${
                    active ? 'text-[#0B0E13]/85 font-bold' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {u.key}
                </span>
              </button>
            </TacticalTooltip>
          );
        })}
      </div>

      <div className="w-6 h-px bg-[var(--border-subtle)] my-0.5" />

      {/* Drawing & Manipulation Tools */}
      <div className="rail-tools flex-1 overflow-y-auto tactical-scroll flex flex-col items-center gap-1 py-0.5">
        {mainTools.map((t) => {
          const active = stratTool === t.id;
          return (
            <TacticalTooltip key={t.id} title={t.label} shortcut={t.keyHint} desc={t.desc}>
              <button
                data-testid={`tool-${t.id}`}
                aria-label={en ? labels[t.id] : t.label}
                aria-pressed={active}
                onClick={() => setStratTool(active ? 'select' : t.id)}
                className={`w-[var(--rail-btn)] h-[var(--rail-btn)] rounded relative flex items-center justify-center shrink-0 transition-colors ${
                  active
                    ? 'bg-[#F0B232] text-[#0B0E13]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.icon}<span className="tool-name">{labels[t.id]}</span>
                <span
                  className={`absolute bottom-0.5 right-1 font-mono-num text-[9px] leading-none ${
                    active ? 'text-[#0B0E13]/85 font-bold' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {t.keyHint}
                </span>
              </button>
            </TacticalTooltip>
          );
        })}
      </div>

      {/* Bottom Controls: Color, Undo/Redo, Snapshot/Record */}
      <div className="pt-1.5 border-t border-[var(--border-subtle)] flex flex-col items-center gap-1 shrink-0">
        <div className="relative">
          <TacticalTooltip title="标注颜色" desc="调整箭头、画笔、区域及文字颜色">
            <button
              onClick={() => {
                setColorsOpen((v) => !v);
                setFormationsOpen(false);
              }}
              className="w-9 h-8 rounded flex items-center justify-center hover:bg-[var(--bg-hover)]"
            >
              <span
                className="w-4 h-4 rounded-full border border-white/60 flex items-center justify-center"
                style={{ backgroundColor: drawColor }}
              >
                <Palette className="w-2.5 h-2.5 text-[#0B0E13] opacity-70" />
              </span>
            </button>
          </TacticalTooltip>
          {colorsOpen && (
            <div
              className="absolute left-12 bottom-0 p-2 rounded border shadow-2xl z-50 flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
              }}
            >
              {COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    setDrawColor(c);
                    setColorsOpen(false);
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
        </div>

        <div className="rail-actions flex flex-col gap-1">
          <TacticalTooltip title="撤销" shortcut="Ctrl+Z">
            <button
              data-testid="undo-btn"
              onClick={undoStrat}
              disabled={!canUndo}
              className="w-[var(--rail-btn)] h-[calc(var(--rail-btn)-6px)] rounded border border-[var(--border-subtle)] flex items-center justify-center disabled:opacity-30 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <Undo2 className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
          <TacticalTooltip title="重做" shortcut="Ctrl+Shift+Z">
            <button
              data-testid="redo-btn"
              onClick={redoStrat}
              disabled={!canRedo}
              className="w-[var(--rail-btn)] h-[calc(var(--rail-btn)-6px)] rounded border border-[var(--border-subtle)] flex items-center justify-center disabled:opacity-30 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <Redo2 className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
            </button>
          </TacticalTooltip>
        </div>

        <TacticalTooltip title="导出高清截图" desc="将当前战术板画面保存为 PNG 图片">
          <button
            onClick={onSnapshotPng}
            className="w-[var(--rail-btn)] h-[calc(var(--rail-btn)-6px)] rounded border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[#4DA6FF]"
          >
            <Camera className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          </button>
        </TacticalTooltip>

        <TacticalTooltip title={isRecordingVideo ? '停止并保存录像' : '录制战术动画'} desc="导出高清 WebM 动态战术视频">
          <button
            onClick={onToggleRecordWebm}
            className={`w-[var(--rail-btn)] h-[calc(var(--rail-btn)-6px)] rounded border flex items-center justify-center transition-colors ${
              isRecordingVideo
                ? 'bg-[#E5484D] border-[#E5484D] text-white'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Video className="w-[var(--ctl-icon)] h-[var(--ctl-icon)]" />
          </button>
        </TacticalTooltip>
      </div>
    </aside>
  );
};
