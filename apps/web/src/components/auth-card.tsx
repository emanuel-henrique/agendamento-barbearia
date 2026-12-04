import type { ReactNode } from 'react';
import { ThemeToggle } from './theme-toggle';

/** Layout das telas de acesso: cartão branco sobre fundo cinza, botão em "tinta". */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main data-ink-scope className="relative flex min-h-dvh items-center justify-center bg-page px-4 py-14 sm:px-5">
      <ThemeToggle className="absolute top-3 right-3" />
      <div className="w-full max-w-[440px] rounded-sheet bg-surface px-5 py-8 shadow-[var(--shadow-card)] sm:px-8">
        <h1 className="text-center text-2xl font-bold">{title}</h1>
        <p className="mt-1.5 text-center text-sm text-muted">{subtitle}</p>
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </main>
  );
}
