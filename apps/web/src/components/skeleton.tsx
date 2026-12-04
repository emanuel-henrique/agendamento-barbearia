import { cx } from './ui';

/** Bloco cinza pulsando; use para imitar o formato do conteúdo que vai chegar */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden className={cx('block animate-pulse rounded-md bg-surface-muted', className)} />;
}

/**
 * Lista carregando: um cartão com linhas (avatar + duas linhas de texto),
 * no mesmo formato das listas reais (cartão único com divisórias).
 */
export function SkeletonList({ rows = 4, avatar = true, className }: { rows?: number; avatar?: boolean; className?: string }) {
  return (
    <div role="status" aria-label="Carregando" className={cx('overflow-hidden rounded-card bg-surface border border-line', className)}>
      <ul className="divide-y divide-line">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-3.5">
            {avatar && <Bone className="size-11 shrink-0 rounded-chip" />}
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Bone className={cx('h-4', ['w-2/5', 'w-1/2', 'w-1/3', 'w-3/5'][i % 4])} />
              <Bone className={cx('h-3', ['w-3/5', 'w-2/5', 'w-1/2', 'w-1/3'][i % 4])} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cartões carregando (título + linhas), na altura aproximada do conteúdo */
export function SkeletonCard({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden className={cx('flex flex-col gap-3 rounded-card bg-surface p-5 border border-line', className)}>
      <Bone className="h-5 w-1/3" />
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} className={cx('h-3.5', i % 2 ? 'w-3/4' : 'w-full')} />
      ))}
    </div>
  );
}
