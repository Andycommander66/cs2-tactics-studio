import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  GripHorizontal,
  GripVertical,
  LayoutGrid,
  Maximize2,
  Minimize2,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  PictureInPicture2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALLOWED_DOCKS,
  BUILTIN_WORKSPACE_PRESETS,
  useWorkspaceLayoutStore,
  type CanvasWidgetId,
  type PanelDockZone,
  type WorkspacePanelId,
} from '../store/useWorkspaceLayoutStore';
import { useStudioStore } from '../store/useStudioStore';
import { StudioDialog } from './StudioDialog';

interface PanelResizeHandleProps {
  axis: 'vertical' | 'horizontal';
  testId?: string;
  invert?: boolean;
  onDelta: (deltaPx: number) => void;
  onReset?: () => void;
  className?: string;
  title?: string;
}

export const PanelResizeHandle: React.FC<PanelResizeHandleProps> = ({
  axis,
  testId,
  invert = false,
  onDelta,
  onReset,
  className = '',
  title,
}) => {
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const pos = axis === 'vertical' ? e.clientX : e.clientY;
    startRef.current = pos;
    lastRef.current = pos;
    setDragging(true);
    document.body.style.cursor = axis === 'vertical' ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';

    const onMove = (pe: PointerEvent) => {
      if (startRef.current === null) return;
      const cur = axis === 'vertical' ? pe.clientX : pe.clientY;
      const diff = cur - lastRef.current;
      if (diff !== 0) {
        lastRef.current = cur;
        onDelta(invert ? -diff : diff);
      }
    };
    const onUp = () => {
      startRef.current = null;
      setDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      role="separator"
      aria-orientation={axis === 'vertical' ? 'vertical' : 'horizontal'}
      data-testid={testId}
      onPointerDown={handlePointerDown}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onReset?.();
      }}
      title={title || (axis === 'vertical' ? '拖拽调整面板宽度（双击恢复默认）' : '拖拽调整面板高度（双击恢复默认）')}
      className={`group shrink-0 relative z-20 flex items-center justify-center touch-none select-none transition-colors ${
        axis === 'vertical' ? 'w-1.5 cursor-col-resize' : 'h-1.5 cursor-row-resize'
      } ${className}`}
      style={{ backgroundColor: dragging ? 'var(--accent-dim)' : 'transparent' }}
    >
      <div
        className={`rounded-full transition-colors ${
          axis === 'vertical' ? 'w-[2px] h-full' : 'h-[2px] w-full'
        } ${
          dragging
            ? 'bg-[var(--accent)]'
            : 'bg-transparent group-hover:bg-[var(--accent)]/80'
        }`}
      />
    </div>
  );
};

interface AdobePanelHeaderProps {
  panelId: WorkspacePanelId;
  title: string;
  compact?: boolean;
  onClose?: () => void;
  testId?: string;
}

const DOCK_ICON: Record<PanelDockZone, React.FC<{ className?: string }>> = {
  left: PanelLeft,
  right: PanelRight,
  top: PanelTop,
  bottom: PanelBottom,
  float: PictureInPicture2,
};

const DOCK_TITLE: Record<PanelDockZone, string> = {
  left: '停靠到左侧',
  right: '停靠到右侧',
  top: '停靠到顶部',
  bottom: '停靠到底部',
  float: '浮动为独立窗口',
};

export const AdobePanelHeader: React.FC<AdobePanelHeaderProps> = ({
  panelId,
  title,
  compact = false,
  onClose,
  testId,
}) => {
  const dock = useWorkspaceLayoutStore((s) => s.panels[panelId].dock);
  const maximized = useWorkspaceLayoutStore((s) => s.maximizedPanel === panelId);
  const setPanelDock = useWorkspaceLayoutStore((s) => s.setPanelDock);
  const setDraggingPanel = useWorkspaceLayoutStore((s) => s.setDraggingPanel);
  const toggleMaximizePanel = useWorkspaceLayoutStore((s) => s.toggleMaximizePanel);
  const allowed = ALLOWED_DOCKS[panelId];

  const handleGripPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || dock === 'float') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let started = false;
    const onMove = (pe: PointerEvent) => {
      if (!started && Math.hypot(pe.clientX - sx, pe.clientY - sy) > 10) {
        started = true;
        setDraggingPanel(panelId);
      }
    };
    const onUp = (pe: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (started) {
        const zoneEl = document.elementFromPoint(pe.clientX, pe.clientY)?.closest('[data-dock-zone]');
        const targetZone = zoneEl?.getAttribute('data-dock-zone') as PanelDockZone | null;
        if (targetZone && allowed.includes(targetZone)) {
          if (targetZone === 'float') {
            setPanelDock(panelId, 'float', { x: Math.max(12, pe.clientX - 120), y: Math.max(12, pe.clientY - 16) });
          } else {
            setPanelDock(panelId, targetZone);
          }
        } else {
          setDraggingPanel(null);
        }
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      data-testid={testId || `panel-header-${panelId}`}
      onPointerDown={handleGripPointerDown}
      className={`h-6 shrink-0 px-1.5 border-b flex items-center justify-between gap-1 select-none ${
        dock === 'float' ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'
      }`}
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
      title="拖拽到工作区边缘重新停靠，或点击右侧按钮切换停靠/浮动"
    >
      <div className="flex items-center gap-1 min-w-0 text-[10px] font-bold tracking-wide text-[var(--text-secondary)]">
        <GripHorizontal className="w-3 h-3 opacity-65 shrink-0" />
        {!compact && <span className="truncate">{title}</span>}
      </div>
      <div className="flex items-center gap-0.5 shrink-0">
        {!compact &&
          allowed.map((z) => {
            if (z === dock && dock !== 'float') return null;
            const Icon = DOCK_ICON[z];
            const isActive = dock === z;
            return (
              <button
                key={z}
                type="button"
                data-testid={`panel-dock-${panelId}-${z}`}
                onClick={() => {
                  if (z === 'float' && dock === 'float') {
                    setPanelDock(panelId, allowed[0]);
                  } else {
                    setPanelDock(panelId, z);
                  }
                }}
                className={`w-4 h-4 rounded-xs flex items-center justify-center transition-colors ${
                  isActive
                    ? 'bg-[var(--accent-dim)] text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
                title={isActive && z === 'float' ? '恢复停靠' : DOCK_TITLE[z]}
              >
                <Icon className="w-2.5 h-2.5" />
              </button>
            );
          })}
        {compact && (
          <button
            type="button"
            data-testid={`panel-dock-${panelId}-toggle`}
            onClick={() => setPanelDock(panelId, dock === 'float' ? 'left' : 'float')}
            className="w-4 h-4 rounded-xs flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={dock === 'float' ? '停靠' : '浮动窗口'}
          >
            <PictureInPicture2 className="w-2.5 h-2.5" />
          </button>
        )}
        <button
          type="button"
          data-testid={`panel-max-${panelId}`}
          onClick={() => toggleMaximizePanel(panelId)}
          className={`w-4 h-4 rounded-xs flex items-center justify-center transition-colors ${
            maximized
              ? 'bg-[var(--accent-dim)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
          title={maximized ? '还原面板 (~)' : '最大化面板 (~)'}
        >
          {maximized ? <Minimize2 className="w-2.5 h-2.5" /> : <Maximize2 className="w-2.5 h-2.5" />}
        </button>
        {onClose && (
          <button
            type="button"
            data-testid={`panel-close-${panelId}`}
            onClick={onClose}
            className="w-4 h-4 rounded-xs flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-dim)]"
            title="关闭/隐藏面板"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        )}
      </div>
    </div>
  );
};

interface FloatingPanelWindowProps {
  panelId: WorkspacePanelId;
  title: string;
  boundsRef: React.RefObject<HTMLDivElement | null>;
  onClose?: () => void;
  children: React.ReactNode;
}

export const FloatingPanelWindow: React.FC<FloatingPanelWindowProps> = ({
  panelId,
  title,
  boundsRef,
  onClose,
  children,
}) => {
  const layout = useWorkspaceLayoutStore((s) => s.panels[panelId]);
  const setPanelFloatRect = useWorkspaceLayoutStore((s) => s.setPanelFloatRect);
  const bringPanelToFront = useWorkspaceLayoutStore((s) => s.bringPanelToFront);
  const setPanelDock = useWorkspaceLayoutStore((s) => s.setPanelDock);
  const allowed = ALLOWED_DOCKS[panelId];
  const [snapHint, setSnapHint] = useState<PanelDockZone | null>(null);

  const fr = layout.floatRect;

  const getBounds = () => {
    const r = boundsRef.current?.getBoundingClientRect();
    return { w: r?.width || window.innerWidth, h: r?.height || window.innerHeight - 80 };
  };

  const clampedX = Math.max(0, Math.min(fr.x, Math.max(0, (boundsRef.current?.clientWidth || window.innerWidth) - 80)));
  const clampedY = Math.max(0, Math.min(fr.y, Math.max(0, (boundsRef.current?.clientHeight || window.innerHeight - 80) - 48)));

  const startMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    bringPanelToFront(panelId);
    const sx = e.clientX;
    const sy = e.clientY;
    const base = { ...fr };
    const b = getBounds();
    const containerRect = boundsRef.current?.getBoundingClientRect();
    let candidateDock: PanelDockZone | null = null;

    const onMove = (pe: PointerEvent) => {
      const nx = Math.max(0, Math.min(b.w - 80, base.x + (pe.clientX - sx)));
      const ny = Math.max(0, Math.min(b.h - 48, base.y + (pe.clientY - sy)));
      setPanelFloatRect(panelId, { x: nx, y: ny });

      if (containerRect) {
        const relX = pe.clientX - containerRect.left;
        const relY = pe.clientY - containerRect.top;
        candidateDock = null;
        if (relX <= 22 && allowed.includes('left')) candidateDock = 'left';
        else if (relX >= containerRect.width - 22 && allowed.includes('right')) candidateDock = 'right';
        else if (relY <= 18 && allowed.includes('top')) candidateDock = 'top';
        else if (relY >= containerRect.height - 20 && allowed.includes('bottom')) candidateDock = 'bottom';
        setSnapHint(candidateDock);
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (candidateDock) {
        setPanelDock(panelId, candidateDock);
      }
      setSnapHint(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startResize = (dir: string) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    bringPanelToFront(panelId);
    const sx = e.clientX;
    const sy = e.clientY;
    const base = { ...fr };

    const onMove = (pe: PointerEvent) => {
      const dx = pe.clientX - sx;
      const dy = pe.clientY - sy;
      let { x, y, w, h } = base;
      const minW = panelId === 'timeline' ? 400 : Math.max(58, layout.minSize);
      const minH = panelId === 'timeline' ? 120 : 180;
      if (dir.includes('e')) w = Math.max(minW, base.w + dx);
      if (dir.includes('s')) h = Math.max(minH, base.h + dy);
      if (dir.includes('w')) {
        const nextW = Math.max(minW, base.w - dx);
        x = Math.max(0, base.x + (base.w - nextW));
        w = nextW;
      }
      if (dir.includes('n')) {
        const nextH = Math.max(minH, base.h - dy);
        y = Math.max(0, base.y + (base.h - nextH));
        h = nextH;
      }
      setPanelFloatRect(panelId, { x, y, w, h });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      data-testid={`floating-panel-${panelId}`}
      onPointerDown={() => bringPanelToFront(panelId)}
      style={{
        left: clampedX,
        top: clampedY,
        width: fr.w,
        height: fr.h,
        zIndex: layout.zOrder,
        backgroundColor: 'var(--bg-panel)',
        borderColor: snapHint ? 'var(--accent)' : 'var(--border-strong)',
      }}
      className="absolute rounded-lg border shadow-2xl flex flex-col overflow-hidden"
    >
      <div onPointerDown={startMove}>
        <AdobePanelHeader panelId={panelId} title={title} compact={fr.w < 135} onClose={onClose} />
      </div>
      {snapHint && (
        <div className="px-2 py-0.5 text-[10px] font-semibold bg-[var(--accent)] text-white text-center shrink-0">
          松开以停靠到{snapHint === 'left' ? '左侧' : snapHint === 'right' ? '右侧' : snapHint === 'top' ? '顶部' : '底部'}
        </div>
      )}
      <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">{children}</div>
      {/* 8-direction resize handles */}
      <div onPointerDown={startResize('e')} className="absolute top-2 bottom-2 -right-0.5 w-1.5 cursor-ew-resize" />
      <div onPointerDown={startResize('w')} className="absolute top-2 bottom-2 -left-0.5 w-1.5 cursor-ew-resize" />
      <div onPointerDown={startResize('s')} className="absolute left-2 right-2 -bottom-0.5 h-1.5 cursor-ns-resize" />
      <div onPointerDown={startResize('n')} className="absolute left-2 right-2 -top-0.5 h-1.5 cursor-ns-resize" />
      <div onPointerDown={startResize('se')} className="absolute right-0 bottom-0 w-3 h-3 cursor-nwse-resize" />
      <div onPointerDown={startResize('sw')} className="absolute left-0 bottom-0 w-3 h-3 cursor-nesw-resize" />
      <div onPointerDown={startResize('ne')} className="absolute right-0 top-0 w-3 h-3 cursor-nesw-resize" />
      <div onPointerDown={startResize('nw')} className="absolute left-0 top-0 w-3 h-3 cursor-nwse-resize" />
    </div>
  );
};

export const WorkspaceDropZoneOverlay: React.FC = () => {
  const draggingPanel = useWorkspaceLayoutStore((s) => s.draggingPanel);
  if (!draggingPanel) return null;
  const allowed = ALLOWED_DOCKS[draggingPanel];
  return (
    <div className="absolute inset-0 z-50 pointer-events-auto flex items-center justify-center bg-black/25">
      {allowed.includes('left') && (
        <div
          data-dock-zone="left"
          className="absolute left-2 top-2 bottom-2 w-24 rounded-lg border-2 border-dashed border-[var(--accent)] bg-[var(--accent-dim)] flex items-center justify-center text-xs font-bold text-[var(--accent)]"
        >
          停靠左侧
        </div>
      )}
      {allowed.includes('right') && (
        <div
          data-dock-zone="right"
          className="absolute right-2 top-2 bottom-2 w-24 rounded-lg border-2 border-dashed border-[var(--accent)] bg-[var(--accent-dim)] flex items-center justify-center text-xs font-bold text-[var(--accent)]"
        >
          停靠右侧
        </div>
      )}
      {allowed.includes('top') && (
        <div
          data-dock-zone="top"
          className="absolute top-2 left-28 right-28 h-20 rounded-lg border-2 border-dashed border-[var(--accent)] bg-[var(--accent-dim)] flex items-center justify-center text-xs font-bold text-[var(--accent)]"
        >
          停靠顶部
        </div>
      )}
      {allowed.includes('bottom') && (
        <div
          data-dock-zone="bottom"
          className="absolute bottom-2 left-28 right-28 h-20 rounded-lg border-2 border-dashed border-[var(--accent)] bg-[var(--accent-dim)] flex items-center justify-center text-xs font-bold text-[var(--accent)]"
        >
          停靠底部
        </div>
      )}
      <div
        data-dock-zone="float"
        className="w-40 h-24 rounded-lg border-2 border-dashed border-[#38BDF8] bg-[#38BDF8]/15 flex items-center justify-center text-xs font-bold text-[#7DD3FC]"
      >
        浮动为独立窗口
      </div>
    </div>
  );
};

interface DraggableHudWidgetProps {
  id: CanvasWidgetId;
  className?: string;
  style?: React.CSSProperties;
  resizableWidth?: boolean;
  gripPosition?: 'left' | 'top';
  children: React.ReactNode;
}

export const DraggableHudWidget: React.FC<DraggableHudWidgetProps> = ({
  id,
  className = '',
  style,
  resizableWidth = false,
  gripPosition = 'left',
  children,
}) => {
  const widget = useWorkspaceLayoutStore((s) => s.canvasWidgets[id]);
  const setCanvasWidget = useWorkspaceLayoutStore((s) => s.setCanvasWidget);
  const resetCanvasWidget = useWorkspaceLayoutStore((s) => s.resetCanvasWidget);
  const [dragging, setDragging] = useState(false);
  const dx = widget?.dx ?? 0;
  const dy = widget?.dy ?? 0;

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX;
    const sy = e.clientY;
    const baseDx = dx;
    const baseDy = dy;
    setDragging(true);

    const onMove = (pe: PointerEvent) => {
      setCanvasWidget(id, {
        dx: Math.max(-900, Math.min(900, baseDx + (pe.clientX - sx))),
        dy: Math.max(-600, Math.min(600, baseDy + (pe.clientY - sy))),
      });
    };
    const onUp = () => {
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startWidthResize = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX;
    const baseW = widget?.width || 260;
    const onMove = (pe: PointerEvent) => {
      setCanvasWidget(id, { width: Math.max(180, Math.min(520, baseW + (pe.clientX - sx))) });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const mergedTransform = style?.transform
    ? `${style.transform} translate(${dx}px, ${dy}px)`
    : dx || dy
      ? `translate(${dx}px, ${dy}px)`
      : undefined;

  return (
    <div
      data-testid={`hud-widget-${id}`}
      className={`${className} group/hud ${dragging ? 'ring-1 ring-[var(--accent)] rounded-md' : ''}`}
      style={{
        ...style,
        transform: mergedTransform,
        ...(resizableWidth && widget?.width ? { width: widget.width, maxWidth: 'min(90vw, 520px)' } : {}),
      }}
    >
      <div className="relative pointer-events-auto">
        <button
          type="button"
          data-testid={`hud-grip-${id}`}
          onPointerDown={startDrag}
          onDoubleClick={(e) => {
            e.stopPropagation();
            resetCanvasWidget(id);
          }}
          title="拖拽自由摆放组件（双击回到默认位置）"
          className={`absolute z-30 flex items-center justify-center rounded-xs transition-opacity cursor-move text-slate-300 bg-black/75 border border-white/15 hover:text-white ${
            dragging ? 'opacity-100' : 'opacity-0 group-hover/hud:opacity-90 focus:opacity-100'
          } ${
            gripPosition === 'top'
              ? '-top-2.5 left-1/2 -translate-x-1/2 h-3.5 px-1.5'
              : '-left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-5'
          }`}
        >
          {gripPosition === 'top' ? (
            <GripHorizontal className="w-2.5 h-2.5" />
          ) : (
            <GripVertical className="w-2.5 h-2.5" />
          )}
        </button>
        {children}
        {resizableWidth && (
          <div
            onPointerDown={startWidthResize}
            title="拖拽调整宽度"
            className="absolute right-0 top-1 bottom-1 w-2 cursor-ew-resize opacity-0 group-hover/hud:opacity-100 hover:bg-[var(--accent)]/40 rounded-r"
          />
        )}
      </div>
    </div>
  );
};

function MiniPresetIcon({ id }: { id: string }) {
  if (id === 'director') {
    return (
      <svg viewBox="0 0 48 32" className="w-11 h-7 shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-app)]">
        <rect x="2" y="2" width="6" height="17" rx="1" fill="var(--text-muted)" opacity="0.55" />
        <rect x="9" y="2" width="9" height="17" rx="1" fill="var(--accent)" opacity="0.7" />
        <rect x="19" y="2" width="19" height="17" rx="1" fill="var(--ct)" opacity="0.2" />
        <rect x="39" y="2" width="7" height="17" rx="1" fill="var(--text-muted)" opacity="0.55" />
        <rect x="2" y="20" width="44" height="10" rx="1" fill="var(--t)" opacity="0.65" />
      </svg>
    );
  }
  if (id === 'canvas_focus') {
    return (
      <svg viewBox="0 0 48 32" className="w-11 h-7 shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-app)]">
        <rect x="2" y="2" width="5" height="22" rx="1" fill="var(--text-muted)" opacity="0.55" />
        <rect x="8" y="2" width="38" height="22" rx="1" fill="var(--ct)" opacity="0.32" />
        <rect x="2" y="25" width="44" height="5" rx="1" fill="var(--t)" opacity="0.5" />
      </svg>
    );
  }
  if (id === 'floating_desk') {
    return (
      <svg viewBox="0 0 48 32" className="w-11 h-7 shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-app)]">
        <rect x="2" y="2" width="44" height="19" rx="1" fill="var(--ct)" opacity="0.18" />
        <rect x="4" y="4" width="8" height="13" rx="1" fill="var(--accent)" opacity="0.85" />
        <rect x="34" y="4" width="10" height="14" rx="1" fill="var(--text-secondary)" opacity="0.85" />
        <rect x="2" y="22" width="44" height="8" rx="1" fill="var(--t)" opacity="0.6" />
      </svg>
    );
  }
  if (id === 'mirrored') {
    return (
      <svg viewBox="0 0 48 32" className="w-11 h-7 shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-app)]">
        <rect x="2" y="2" width="10" height="20" rx="1" fill="var(--text-muted)" opacity="0.6" />
        <rect x="13" y="2" width="26" height="20" rx="1" fill="var(--ct)" opacity="0.22" />
        <rect x="40" y="2" width="6" height="20" rx="1" fill="var(--accent)" opacity="0.7" />
        <rect x="2" y="23" width="44" height="7" rx="1" fill="var(--t)" opacity="0.55" />
      </svg>
    );
  }
  if (id === 'touch_tablet') {
    return (
      <svg viewBox="0 0 48 32" className="w-11 h-7 shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-app)]">
        <rect x="2" y="2" width="44" height="17" rx="1" fill="var(--ct)" opacity="0.28" />
        <rect x="2" y="20" width="44" height="4" rx="1" fill="var(--accent)" opacity="0.8" />
        <rect x="2" y="25" width="44" height="5" rx="1" fill="var(--t)" opacity="0.65" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 32" className="w-11 h-7 shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-app)]">
      <rect x="2" y="2" width="6" height="20" rx="1" fill="var(--accent)" opacity="0.7" />
      <rect x="9" y="2" width="27" height="20" rx="1" fill="var(--ct)" opacity="0.22" />
      <rect x="37" y="2" width="9" height="20" rx="1" fill="var(--text-muted)" opacity="0.6" />
      <rect x="2" y="23" width="44" height="7" rx="1" fill="var(--t)" opacity="0.55" />
    </svg>
  );
}

export const WorkspaceLayoutMenu: React.FC<{ close: () => void }> = ({ close }) => {
  const en = useStudioStore((s) => s.lang === 'en');
  const activePresetId = useWorkspaceLayoutStore((s) => s.activePresetId);
  const customPresets = useWorkspaceLayoutStore((s) => s.customPresets);
  const panels = useWorkspaceLayoutStore((s) => s.panels);
  const binOpen = useWorkspaceLayoutStore((s) => s.binOpen);
  const applyPreset = useWorkspaceLayoutStore((s) => s.applyPreset);
  const setPanelDock = useWorkspaceLayoutStore((s) => s.setPanelDock);
  const setBinOpen = useWorkspaceLayoutStore((s) => s.setBinOpen);
  const saveCustomPreset = useWorkspaceLayoutStore((s) => s.saveCustomPreset);
  const deleteCustomPreset = useWorkspaceLayoutStore((s) => s.deleteCustomPreset);
  const resetCurrentPreset = useWorkspaceLayoutStore((s) => s.resetCurrentPreset);
  const resetAllCanvasWidgets = useWorkspaceLayoutStore((s) => s.resetAllCanvasWidgets);
  const [name, setName] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const panelLabels: Record<WorkspacePanelId, string> = en
    ? { tools: 'Tools / CT HUD', bin: 'Asset Bin', inspector: 'Inspector / T HUD', timeline: 'Timeline' }
    : { tools: '工具栏 / CT 栏', bin: '导演素材箱', inspector: '属性栏 / T 栏', timeline: '多轨时间轴' };

  return (
    <StudioDialog
      title={en ? 'Workspace Layout (Adobe Dock)' : '工作区布局（自由停靠与预设）'}
      close={close}
      variant="work-palette"
    >
      <div className="dialog-copy flex flex-col gap-4" data-testid="workspace-layout-menu">
        <section>
          <div className="flex items-center justify-between mb-2">
            <h3 className="!m-0 flex items-center gap-1.5">
              <LayoutGrid size={14} /> {en ? 'Built-in presets' : '预设布局'}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  resetAllCanvasWidgets();
                }}
                className="text-[11px] px-2 py-1 border border-[var(--border-default)]"
              >
                {en ? 'Reset HUDs' : '还原画布浮层'}
              </button>
              <button
                type="button"
                data-testid="workspace-reset-btn"
                onClick={() => {
                  resetCurrentPreset();
                }}
                className="text-[11px] px-2 py-1 border border-[var(--border-default)] flex items-center gap-1"
              >
                <RotateCcw size={12} /> {en ? 'Reset' : '重置当前布局'}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {BUILTIN_WORKSPACE_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`layout-preset-${preset.id}`}
                  aria-pressed={active}
                  onClick={() => applyPreset(preset.id)}
                  className={`!justify-start text-left p-2.5 border rounded-lg gap-2.5 ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                      : 'border-[var(--border-default)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <MiniPresetIcon id={preset.id} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-xs font-bold text-[var(--text-primary)]">
                      {en ? preset.enName : preset.name}
                      {active && <Check size={12} className="text-[var(--accent)]" />}
                    </span>
                    <span className="block text-[10px] text-[var(--text-secondary)] leading-snug mt-0.5 whitespace-normal">
                      {en ? preset.enDesc : preset.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h3 className="!m-0 !mb-2">{en ? 'Panel docking' : '面板停靠位置'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {(['tools', 'bin', 'inspector', 'timeline'] as WorkspacePanelId[]).map((pid) => (
              <div
                key={pid}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs"
              >
                <span className="font-medium truncate flex items-center gap-1.5">
                  {pid === 'bin' && (
                    <input
                      type="checkbox"
                      checked={binOpen}
                      onChange={(e) => setBinOpen(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                  )}
                  {panelLabels[pid]}
                </span>
                <div className="flex items-center gap-0.5 shrink-0">
                  {ALLOWED_DOCKS[pid].map((z) => {
                    const Icon = DOCK_ICON[z];
                    return (
                      <button
                        key={z}
                        type="button"
                        onClick={() => setPanelDock(pid, z)}
                        aria-pressed={panels[pid].dock === z}
                        className="!min-h-6 !px-1.5 border border-[var(--border-subtle)]"
                        title={DOCK_TITLE[z]}
                      >
                        <Icon className="w-3 h-3" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="!m-0 !mb-2">{en ? 'Save custom preset' : '保存自定义布局预设'}</h3>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (saveCustomPreset(name)) setName('');
            }}
          >
            <input
              data-testid="workspace-save-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={en ? 'Preset name (e.g. Dual Monitor)' : '输入预设名称，如：双屏复盘'}
              className="flex-1 h-8 px-2.5 rounded border border-[var(--border-default)] bg-[var(--bg-app)] text-xs outline-none"
            />
            <button
              type="submit"
              data-testid="workspace-save-btn"
              disabled={!name.trim()}
              className="btn-primary !min-h-8 text-xs disabled:opacity-40"
            >
              <Plus size={13} /> {en ? 'Save' : '保存当前布局'}
            </button>
          </form>
          {customPresets.length > 0 && (
            <div className="mt-2 flex flex-col gap-1">
              {customPresets.map((cp) => (
                <div
                  key={cp.id}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs"
                >
                  <button
                    type="button"
                    onClick={() => applyPreset(cp.id)}
                    className="flex-1 !justify-start !min-h-7 text-left font-medium"
                  >
                    {cp.name}
                    {activePresetId === cp.id && <Check size={12} className="text-[var(--accent)]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCustomPreset(cp.id)}
                    className="!min-h-7 !px-1.5 text-[var(--danger)]"
                    title="删除预设"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </StudioDialog>
  );
};
