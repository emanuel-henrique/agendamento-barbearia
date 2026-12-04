import type { ReactNode } from 'react';

/** Layout das telas de acesso: cartão branco sobre fundo cinza, botão em "tinta". */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main data-ink-scope className="flex min-h-dvh items-center justify-center bg-surface-muted px-5 py-10">
      <div className="w-full max-w-[440px] rounded-sheet bg-surface px-6 py-8 shadow-[0_8px_30px_rgba(0,0,0,0.06)] sm:px-8">
        <h1 className="text-center text-2xl font-bold">{title}</h1>
        <p className="mt-1.5 text-center text-sm text-muted">{subtitle}</p>
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </main>
  );
}
