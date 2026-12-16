import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TacticalTooltipProps {
  title: string;
  shortcut?: string;
  desc?: string;
  placement?: 'right' | 'bottom' | 'top' | 'left';
  delayMs?: number;
  children: React.ReactNode;
}

export const TacticalTooltip: React.FC<TacticalTooltipProps> = ({
  title,
  shortcut,
  desc,
  placement = 'right',
  delayMs = 55,
  children,
}) => {
  const triggerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; actualPlacement: string } | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const show = () => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const pad = 8;
      let left = r.right + pad;
      let top = r.top + r.height / 2;
      let actual = placement;

      if (placement === 'right') {
        if (r.right + 220 > window.innerWidth) {
          left = r.left - pad;
          actual = 'left';
        }
      } else if (placement === 'left') {
        left = r.left - pad;
      } else if (placement === 'bottom') {
        left = Math.max(120, Math.min(window.innerWidth - 120, r.left + r.width / 2));
        top = r.bottom + pad;
        if (top + 64 > window.innerHeight) {
          top = r.top - pad;
          actual = 'top';
        }
      } else if (placement === 'top') {
        left = Math.max(120, Math.min(window.innerWidth - 120, r.left + r.width / 2));
        top = r.top - pad;
      }

      top = Math.max(24, Math.min(window.innerHeight - 24, top));
      setPos({ left, top, actualPlacement: actual });
    }, delayMs);
  };

  const hide = () => {
    clearTimer();
    setPos(null);
  };

  useEffect(() => {
    return () => clearTimer();
  }, []);

  let transform = 'translateY(-50%)';
  if (pos?.actualPlacement === 'left') transform = 'translate(-100%, -50%)';
  else if (pos?.actualPlacement === 'bottom') transform = 'translate(-50%, 0)';
  else if (pos?.actualPlacement === 'top') transform = 'translate(-50%, -100%)';

  return (
    <div
      ref={triggerRef}
      className="inline-flex items-center justify-center"
      onMouseEnter={show}
      onMouseLeave={hide}
      onPointerDown={hide}
      onBlur={hide}
    >
      {children}
      {pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            data-testid="tactical-tooltip"
            className="fixed z-[9999] pointer-events-none px-2.5 py-1.5 rounded border shadow-2xl max-w-[240px]"
            style={{
              left: pos.left,
              top: pos.top,
              transform,
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold leading-tight whitespace-nowrap">{title}</span>
              {shortcut && (
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-panel)] border border-[var(--border-default)] font-mono-num text-[10px] font-bold text-[#F0B232] leading-none shrink-0">
                  {shortcut}
                </kbd>
              )}
            </div>
            {desc && (
              <div className="mt-0.5 text-[10px] leading-snug text-[var(--text-secondary)]">
                {desc}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
