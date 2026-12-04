'use client';

import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { getThemePref, setThemePref, type ThemePref } from '@/lib/theme';
import { cx } from './ui';

const NEXT: Record<ThemePref, ThemePref> = { system: 'light', light: 'dark', dark: 'system' };
const LABEL: Record<ThemePref, string> = { system: 'Tema do sistema', light: 'Tema claro', dark: 'Tema escuro' };
const ICON = { system: Monitor, light: Sun, dark: Moon };

/** Alterna entre sistema → claro → escuro. `withLabel` mostra o nome ao lado do ícone. */
export function ThemeToggle({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  // Começa em "system" no servidor e lê a escolha real depois de montar
  const [pref, setPref] = useState<ThemePref>('system');

  useEffect(() => {
    setPref(getThemePref());
    const sync = () => setPref(getThemePref());
    window.addEventListener('themechange', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('themechange', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const Icon = ICON[pref];
  return (
    <button
      type="button"
      onClick={() => setThemePref(NEXT[pref])}
      aria-label={`${LABEL[pref]} (toque para trocar)`}
      title={LABEL[pref]}
      className={cx(
        'flex items-center gap-3 rounded-control text-sm font-semibold transition-colors',
        withLabel ? 'px-3 py-2.5 text-muted hover:bg-surface-muted hover:text-ink' : 'size-11 justify-center text-ink hover:bg-surface-muted',
        className,
      )}
    >
      <Icon className="size-5" aria-hidden />
      {withLabel && LABEL[pref]}
    </button>
  );
}
