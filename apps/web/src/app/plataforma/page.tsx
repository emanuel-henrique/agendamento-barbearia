'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LayoutDashboard, Link2, LogOut, Store, type LucideIcon } from 'lucide-react';
import { api, supportSession, tokenStore } from '@/lib/api';
import type { MeResponse } from '@/lib/types';
import { cx, Spinner } from '@/components/ui';
import { ThemeToggle } from '@/components/theme-toggle';
import { OverviewPanel } from './overview-panel';
import { TenantsPanel } from './tenants-panel';
import { InvitesPanel } from './invites-panel';
import type { PlatformTab } from './util';

const MODULES: { id: PlatformTab; label: string; icon: LucideIcon; description: string }[] = [
  {
    id: 'visao-geral',
    label: 'Visão geral',
    icon: LayoutDashboard,
    description: 'Como a plataforma está hoje: barbearias, movimento e o que precisa de atenção.',
  },
  {
    id: 'barbearias',
    label: 'Barbearias',
    icon: Store,
    description: 'Busque barbearias, veja detalhes e entre no painel de cada uma.',
  },
  {
    id: 'convites',
    label: 'Convites',
    icon: Link2,
    description: 'Gere links de cadastro para novas barbearias e acompanhe o uso.',
  },
];

export default function PlataformaPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [tab, setTab] = useState<PlatformTab>('visao-geral');
  // Ao voltar de "Barbearias" para a lista, abre direto uma barbearia (vinda da visão geral)
  const [focusTenant, setFocusTenant] = useState<string | null>(null);

  useEffect(() => {
    if (!tokenStore.get()) {
      router.replace('/admin/login');
      return;
    }
    api<MeResponse>('/auth/me')
      .then((r) => {
        if (r.user.role !== 'PLATFORM') {
          router.replace('/admin');
          return;
        }
        setMe(r);
      })
      .catch(() => {
        tokenStore.clear();
        router.replace('/admin/login');
      });
  }, [router]);

  if (!me) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 bg-page text-sm text-muted" role="status">
        <Spinner className="size-5" /> Carregando…
      </div>
    );
  }

  function logout() {
    supportSession.clear();
    tokenStore.clear();
    router.replace('/admin/login');
  }

  const goTo = (next: PlatformTab, tenantId?: string) => {
    setTab(next);
    setFocusTenant(tenantId ?? null);
    window.scrollTo({ top: 0 });
  };

  const current = MODULES.find((m) => m.id === tab) ?? MODULES[0]!;

  return (
    <div data-ink-scope className="flex min-h-dvh flex-col bg-page md:flex-row">
      {/* Barra lateral (tablet e desktop) */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface p-4 md:flex">
        <div className="flex items-center gap-3 px-2 py-2">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-chip bg-brand text-on-brand">
            <LayoutDashboard className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold">Plataforma</p>
            <p className="truncate text-xs text-muted">{me.user.email}</p>
          </div>
        </div>
        <nav className="mt-6 flex flex-1 flex-col gap-1">
          {MODULES.map((item) => (
            <button
              key={item.id}
              onClick={() => goTo(item.id)}
              aria-current={item.id === tab ? 'page' : undefined}
              className={cx(
                'flex items-center gap-3 rounded-control px-3 py-2.5 text-left text-sm font-semibold transition-colors',
                item.id === tab ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-surface-muted hover:text-ink',
              )}
            >
              <item.icon className="size-5" aria-hidden />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <ThemeToggle withLabel />
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left text-sm font-semibold text-muted hover:bg-surface-muted hover:text-ink">
            <LogOut className="size-5" aria-hidden /> Sair
          </button>
        </div>
      </aside>

      {/* Barra superior (celular) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-5 md:hidden">
        <h1 className="min-w-0 truncate text-lg font-bold">{current.label}</h1>
        <div className="-mr-2 flex shrink-0 items-center">
          <ThemeToggle />
          <button onClick={logout} aria-label="Sair" className="flex size-11 items-center justify-center rounded-control text-ink">
            <LogOut className="size-5" />
          </button>
        </div>
      </header>

      <main className="w-full min-w-0 flex-1 px-5 pt-4 pb-24 md:px-8 md:pb-8">
        <div className="mx-auto w-full max-w-[960px]">
          <div className="pb-5 md:pt-4">
            <h1 className="hidden text-2xl font-bold md:block">{current.label}</h1>
            <p className="text-sm text-muted md:mt-1">{current.description}</p>
          </div>
          {tab === 'visao-geral' && <OverviewPanel onNavigate={goTo} />}
          {tab === 'barbearias' && <TenantsPanel initialTenantId={focusTenant} />}
          {tab === 'convites' && <InvitesPanel />}
        </div>
      </main>

      {/* Navegação inferior (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {MODULES.map((item) => {
          const active = item.id === tab;
          return (
            <button
              key={item.id}
              onClick={() => goTo(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold',
                active ? 'text-brand' : 'text-muted',
              )}
            >
              <item.icon className="size-5" strokeWidth={active ? 2.4 : 2} aria-hidden />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
