import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { buttonClass } from '@/components/ui';

export default function NotFound() {
  return (
    <main data-ink-scope className="mx-auto flex min-h-dvh max-w-[440px] flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="mb-2 flex size-14 items-center justify-center rounded-full bg-surface-muted text-muted">
        <SearchX className="size-6" aria-hidden />
      </div>
      <h1 className="text-2xl font-bold">Barbearia não encontrada</h1>
      <p className="text-muted">Confira o link que você recebeu.</p>
      <Link href="/" className={buttonClass('primary', 'mt-4 w-full')}>
        Voltar ao início
      </Link>
    </main>
  );
}
