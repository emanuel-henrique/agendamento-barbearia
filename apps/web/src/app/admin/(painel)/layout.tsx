'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, Contact, Eye, LifeBuoy, LogOut, Scissors, Settings, Users, Wallet, type LucideIcon } from 'lucide-react';
import { api, supportSession, tokenStore } from '@/lib/api';
import { brandStyle } from '@/lib/brand';
import type { Me, MeResponse } from '@/lib/types';
import { cx, initials, Spinner } from '@/components/ui';
import { ThemeToggle } from '@/components/theme-toggle';
import { AdminContext } from './admin-context';

interface NavItem {
  href: string;
  label: string;
  title: string;
  icon: LucideIcon;
  ownerOnly: boolean;
}

const NAV: NavItem[] = [
  { href: '/admin', label: 'Agenda', title: 'Agenda', icon: CalendarDays, ownerOnly: false },
  { href: '/admin/clientes', label: 'Clientes', title: 'Clientes e planos', icon: Contact, ownerOnly: true },
  { href: '/admin/servicos', label: 'Serviços', title: 'Serviços', icon: Scissors, ownerOnly: true },
  { href: '/admin/barbeiros', label: 'Equipe', title: 'Equipe', icon: Users, ownerOnly: true },
  { href: '/admin/caixa', label: 'Caixa', title: 'Caixa', icon: Wallet, ownerOnly: true },
  { href: '/admin/ajustes', label: 'Ajustes', title: 'Marca e Identidade', icon: Settings, ownerOnly: true },
];

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    if (!tokenStore.get()) {
      router.replace('/admin/login');
      return;
    }
    api<MeResponse>('/auth/me')
      .then((r) => {
        // Dono da plataforma não tem barbearia: vai para o painel dele
        if (r.user.role === 'PLATFORM' || !r.tenant) {
          router.replace('/plataforma');
          return;
        }
        setMe(r as Me);
      })
      .catch(() => {
        tokenStore.clear();
        router.replace('/admin/login');
      });
  }, [router]);

  const updateTenant = useCallback(
    (patch: Partial<Me['tenant']>) => setMe((m) => (m ? { ...m, tenant: { ...m.tenant, ...patch } } : m)),
    [],
  );

  if (!me) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 bg-page text-sm text-muted" role="status">
        <Spinner className="size-5" /> Carregando…
      </div>
    );
  }

  function logout() {
    if (me?.assisted) return leaveSupport();
    tokenStore.clear();
    router.replace('/admin/login');
  }

  function leaveSupport() {
    router.replace(supportSession.leave() ? '/plataforma' : '/admin/login');
  }

  const nav = NAV.filter((n) => !n.ownerOnly || me.user.role === 'OWNER');
  const current = nav.find((n) => n.href === pathname) ?? nav[0]!;
  const publicHref = `/${me.tenant.slug}`;

  return (
    <AdminContext.Provider value={{ me, updateTenant }}>
      {me.assisted && (
        <div className="relative z-50 flex items-center justify-center gap-3 bg-ink px-4 py-2 text-[13px] text-surface">
          <LifeBuoy className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            Acesso de suporte em <strong>{me.tenant.name}</strong>
          </span>
          <button
            onClick={leaveSupport}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface/15 px-3 py-1 font-semibold hover:bg-surface/25"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Voltar à plataforma
          </button>
        </div>
      )}
      <div data-brand-scope style={brandStyle(me.tenant.brandColor)} className="flex min-h-dvh flex-col bg-page md:flex-row">
        {/* Barra lateral (tablet e desktop) */}
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface p-4 md:flex">
          <div className="flex items-center gap-3 px-2 py-2">
            <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-chip bg-brand text-sm font-bold text-on-brand">
              {me.tenant.logoUrl ? <img src={me.tenant.logoUrl} alt="" className="size-full object-cover" /> : initials(me.tenant.name)}
            </span>
            <p className="truncate font-semibold">{me.tenant.name}</p>
          </div>
          <nav className="mt-6 flex flex-1 flex-col gap-1">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cx(
                  'flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-semibold transition-colors',
                  item.href === pathname ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-surface-muted hover:text-ink',
                )}
              >
                <item.icon className="size-5" aria-hidden />
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-col gap-1 border-t border-line pt-3">
            <ThemeToggle withLabel />
            <Link href={publicHref} target="_blank" className="flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-semibold text-muted hover:bg-surface-muted hover:text-ink">
              <Eye className="size-5" aria-hidden /> Ver minha página
            </Link>
            <button onClick={logout} className="flex items-center gap-3 rounded-control px-3 py-2.5 text-left text-sm font-semibold text-muted hover:bg-surface-muted hover:text-ink">
              <LogOut className="size-5" aria-hidden /> Sair
            </button>
          </div>
        </aside>

        {/* Barra superior (celular) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-5 md:hidden">
          <h1 className="min-w-0 truncate text-lg font-bold">{current.label}</h1>
          <div className="-mr-2 flex shrink-0 items-center">
            <ThemeToggle />
            <Link href={publicHref} target="_blank" aria-label="Ver minha página" className="flex size-11 items-center justify-center rounded-control text-ink">
              <Eye className="size-5" />
            </Link>
            <button onClick={logout} aria-label="Sair" className="flex size-11 items-center justify-center rounded-control text-ink">
              <LogOut className="size-5" />
            </button>
          </div>
        </header>

        <main className="w-full min-w-0 flex-1 px-5 pt-4 pb-24 md:px-8 md:pb-8">
          <div className="mx-auto w-full max-w-[720px]">
            <h1 className="hidden pt-4 pb-5 text-2xl font-bold md:block">{current.title}</h1>
            {children}
          </div>
        </main>

        {/* Navegação inferior (celular) */}
        <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
          {nav.map((item) => {
            const active = item.href === pathname;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cx(
                  'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold',
                  active ? 'text-brand' : 'text-muted',
                )}
              >
                <item.icon className="size-5" strokeWidth={active ? 2.4 : 2} aria-hidden />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </AdminContext.Provider>
  );
}
