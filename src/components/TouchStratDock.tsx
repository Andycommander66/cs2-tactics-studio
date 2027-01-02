import React, { useState } from 'react';
import {
  ArrowUpRight,
  Eraser,
  FolderKanban,
  MapPin,
  MousePointer2,
  Pencil,
  Redo2,
  Route,
  SlidersHorizontal,
  Type,
  Undo2,
  Users,
} from 'lucide-react';
import { MAP_FORMATIONS } from '../data/formations';
import { useStudioStore } from '../store/useStudioStore';
import { useWorkspaceLayoutStore } from '../store/useWorkspaceLayoutStore';
import type { GrenadeType } from '../types/replay';
import type { StratTool } from '../types/strat';
import { GrenadeGlyph } from './icons/CsIcons';

interface TouchStratDockProps {
  activeUtilityType: GrenadeType;
  setActiveUtilityType: (g: GrenadeType) => void;
}

export const TouchStratDock: React.FC<TouchStratDockProps> = ({
  activeUtilityType,
  setActiveUtilityType,
}) => {
  const mapId = useStudioStore((s) => s.mapId);
  const stratTool = useStudioStore((s) => s.stratTool);
  const setStratTool = useStudioStore((s) => s.setStratTool);
  const undoStrat = useStudioStore((s) => s.undoStrat);
  const redoStrat = useStudioStore((s) => s.redoStrat);
  const canUndo = useStudioStore((s) => s.stratUndoStack.length > 0);
  const canRedo = useStudioStore((s) => s.stratRedoStack.length > 0);
  const applyFormation = useStudioStore((s) => s.applyFormation);
  const rightPanelOpen = useStudioStore((s) => s.rightPanelOpen);
  const setRightPanelOpen = useStudioStore((s) => s.setRightPanelOpen);
  const binOpen = useWorkspaceLayoutStore((s) => s.binOpen);
  const setBinOpen = useWorkspaceLayoutStore((s) => s.setBinOpen);
  const [setupOpen, setSetupOpen] = useState(false);

  const formations = MAP_FORMATIONS[mapId] || [];

  const tools: { id: StratTool; label: string; icon: React.ReactNode }[] = [
    { id: 'select', label: '选择', icon: <MousePointer2 className="w-4 h-4" /> },
    { id: 'waypoint', label: '走位', icon: <Route className="w-4 h-4" /> },
    { id: 'lineup', label: '瞄点', icon: <MapPin className="w-4 h-4" /> },
    { id: 'arrow', label: '箭头', icon: <ArrowUpRight className="w-4 h-4" /> },
    { id: 'pen', label: '画笔', icon: <Pencil className="w-4 h-4" /> },
    { id: 'text', label: '文字', icon: <Type className="w-4 h-4" /> },
    { id: 'eraser', label: '擦除', icon: <Eraser className="w-4 h-4" /> },
  ];

  const utils: { id: GrenadeType; label: string; color: string }[] = [
    { id: 'smoke', label: '烟', color: '#CBD5E1' },
    { id: 'molotov', label: '火', color: '#FB923C' },
    { id: 'flash', label: '闪', color: '#FACC15' },
    { id: 'he', label: '雷', color: '#F87171' },
  ];

  return (
    <div
      data-testid="touch-strat-dock"
      className="relative shrink-0 h-11 px-1.5 border-t flex items-center gap-1 overflow-x-auto tactical-scroll select-none z-25"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {/* Core select / waypoint */}
      {tools.slice(0, 2).map((t) => {
        const active = stratTool === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => setStratTool(t.id)}
            className={`h-8 px-2.5 rounded-md border flex items-center gap-1 text-[11.5px] font-semibold shrink-0 whitespace-nowrap ${
              active
                ? 'bg-[#F0B232] border-[#F0B232] text-[#0B0E13]'
                : 'border-transparent bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        );
      })}

      {/* Grenades grouped right next to core tools */}
      {utils.map((u) => {
        const active = stratTool === 'utility' && activeUtilityType === u.id;
        return (
          <button
            key={u.id}
            type="button"
            onClick={() => {
              setActiveUtilityType(u.id);
              setStratTool('utility');
            }}
            className={`h-8 px-2 rounded-md border flex items-center gap-1 text-[11.5px] font-semibold shrink-0 whitespace-nowrap ${
              active
                ? 'bg-[#F0B232] border-[#F0B232] text-[#0B0E13]'
                : 'border-transparent bg-[var(--bg-elevated)]'
            }`}
            style={!active ? { color: u.color } : undefined}
          >
            <GrenadeGlyph type={u.id} className="h-3.5" />
            <span className={active ? 'text-[#0B0E13]' : 'text-[var(--text-primary)]'}>{u.label}</span>
          </button>
        );
      })}

      {/* Drawing tools */}
      {tools.slice(2).map((t) => {
        const active = stratTool === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => setStratTool(active ? 'select' : t.id)}
            className={`h-8 px-2 rounded-md border flex items-center gap-1 text-[11.5px] font-medium shrink-0 whitespace-nowrap ${
              active
                ? 'bg-[#F0B232] border-[#F0B232] text-[#0B0E13] font-bold'
                : 'border-transparent bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        );
      })}

      <span className="w-px h-5 bg-[var(--border-subtle)] mx-0.5 shrink-0" />

      {/* Setup / Bin / Inspector Half-Sheet toggles / Undo / Redo */}
      <button
        type="button"
        onClick={() => setSetupOpen((v) => !v)}
        className={`h-8 px-2 rounded-md border flex items-center gap-1 text-[11.5px] font-semibold shrink-0 whitespace-nowrap ${
          setupOpen
            ? 'bg-[#F0B232] border-[#F0B232] text-[#0B0E13]'
            : 'border-[var(--border-default)] text-[#F0B232]'
        }`}
      >
        <Users className="w-3.5 h-3.5" /> 布阵
      </button>

      <button
        type="button"
        data-testid="touch-bin-btn"
        onClick={() => {
          const next = !binOpen;
          setBinOpen(next);
          if (next) setRightPanelOpen(false);
        }}
        className={`h-8 px-2 rounded-md border flex items-center gap-1 text-[11.5px] font-semibold shrink-0 whitespace-nowrap ${
          binOpen
            ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
            : 'border-[var(--border-default)] text-[var(--text-primary)]'
        }`}
      >
        <FolderKanban className="w-3.5 h-3.5" /> 素材
      </button>

      <button
        type="button"
        data-testid="touch-inspector-btn"
        onClick={() => {
          const next = !rightPanelOpen;
          setRightPanelOpen(next);
          if (next) setBinOpen(false);
        }}
        className={`h-8 px-2 rounded-md border flex items-center gap-1 text-[11.5px] font-semibold shrink-0 whitespace-nowrap ${
          rightPanelOpen
            ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
            : 'border-[var(--border-default)] text-[var(--text-primary)]'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" /> 属性
      </button>

      <button
        type="button"
        disabled={!canUndo}
        onClick={undoStrat}
        className="h-8 w-8 rounded-md border border-[var(--border-default)] flex items-center justify-center shrink-0 disabled:opacity-30 text-[var(--text-secondary)]"
        aria-label="撤销"
      >
        <Undo2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={redoStrat}
        className="h-8 w-8 rounded-md border border-[var(--border-default)] flex items-center justify-center shrink-0 disabled:opacity-30 text-[var(--text-secondary)]"
        aria-label="重做"
      >
        <Redo2 className="w-3.5 h-3.5" />
      </button>

      {setupOpen && (
        <div
          className="fixed bottom-28 left-3 right-3 max-w-xs mx-auto p-2 rounded-xl border shadow-2xl z-50 flex flex-col gap-1"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
        >
          <div className="px-2 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">一键 5 人布阵</div>
          {formations.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                applyFormation(f.id);
                setSetupOpen(false);
              }}
              className="px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between hover:bg-[var(--bg-hover)]"
            >
              <span className="font-semibold">{f.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-xs font-mono-num text-[10px] font-bold ${
                  f.side === 'CT' ? 'bg-[var(--ct-dim)] text-[var(--ct)]' : 'bg-[var(--t-dim)] text-[var(--t)]'
                }`}
              >
                {f.side}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
