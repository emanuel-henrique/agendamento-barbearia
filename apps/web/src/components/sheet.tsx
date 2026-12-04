'use client';

import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Bottom sheet no celular, diálogo centralizado no desktop.
 * Como é renderizado em portal (fora do [data-brand-scope] da página),
 * recebe `style` para repassar a cor da marca (--brand).
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  style,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  style?: React.CSSProperties;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div data-brand-scope style={style} className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <button aria-label="Fechar" onClick={onClose} className="absolute inset-0 bg-black/45 animate-[fade-in_150ms_ease-out]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[92dvh] w-full flex-col rounded-t-sheet bg-surface shadow-2xl animate-[sheet-up_200ms_ease-out] md:max-w-[480px] md:rounded-sheet"
      >
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line md:hidden" />
        <header className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Fechar" className="-mr-2 flex size-11 items-center justify-center rounded-control text-muted hover:bg-surface-muted">
            <X className="size-5" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
