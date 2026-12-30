import { useEffect, useId, useState, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

interface Props {
  title: string;
  close: () => void;
  children: ReactNode;
  variant?: string;
  busy?: boolean;
}

export function StudioDialog({ title, close, children, variant = '', busy }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const en = useStudioStore(s => s.lang === 'en');
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => el.close();
  }, []);
  return <dialog ref={ref} className={'studio-dialog ' + variant} aria-labelledby={id}
    onCancel={e => { e.preventDefault(); e.stopPropagation(); if (!busy) close(); }}
    onClick={e => { if (e.target === e.currentTarget && !busy) close(); }}>
    <div className="dialog-shell">
      <div className="dialog-heading">
        <h2 id={id}>{title}</h2>
        <button onClick={close} disabled={busy} aria-label={en ? 'Close' : '关闭'}><X size={18}/></button>
      </div>
      {children}
    </div>
  </dialog>;
}

export function ConfirmDelete({ name, scope, confirm, close }: {
  name: string; scope: string; confirm: () => Promise<string | void>; close: () => void;
}) {
  const en = useStudioStore(s => s.lang === 'en');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const failure = await confirm();
      if (failure) setError(failure);
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  };
  return <StudioDialog title={en ? 'Confirm deletion' : '确认删除'} close={close} variant="confirm-delete" busy={busy}>
    <div className="dialog-copy"><strong>{name}</strong><p>{scope}</p>{error && <p role="alert">{error}</p>}</div>
    <div className="dialog-actions">
      <button disabled={busy} data-initial-focus onClick={close}>{en ? 'Cancel' : '取消'}</button>
      <button className="btn-danger" data-testid="confirm-delete" disabled={busy} onClick={run}>{busy ? '…' : en ? 'Delete' : '确认删除'}</button>
    </div>
  </StudioDialog>;
}
