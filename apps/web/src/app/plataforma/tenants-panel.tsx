'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, ExternalLink, LifeBuoy, MessageCircle, PlayCircle, Search, Store } from 'lucide-react';
import { api, supportSession } from '@/lib/api';
import { formatPhone, formatPrice } from '@/lib/format';
import { Sheet } from '@/components/sheet';
import { Button, Card, Chip, EmptyState, ErrorText, cx, initials, inputClass } from '@/components/ui';
import { INK_STYLE, formatDate, timeAgo, whatsappHref } from './util';

type StatusFilter = 'all' | 'active' | 'suspended';

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  brandColor: string;
  suspendedAt: string | null;
  createdAt: string;
  appointmentsLast30Days: number;
  lastLoginAt: string | null;
}

interface TenantDetail {
  tenant: {
    id: string;
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
    brandColor: string;
    suspendedAt: string | null;
    platformNotes: string | null;
    createdAt: string;
    users: { id: string; name: string; email: string; role: 'OWNER' | 'BARBER'; lastLoginAt: string | null }[];
    invite: { clientName: string | null; usedAt: string | null } | null;
  };
  stats: {
    services: number;
    barbers: number;
    barbersWithHours: number;
    appointmentsTotal: number;
    appointmentsLast30Days: number;
    revenueLast30DaysCents: number;
    lastAppointmentAt: string | null;
  };
}

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'active', label: 'Ativas' },
  { id: 'suspended', label: 'Suspensas' },
];

export function TenantsPanel({ initialTenantId }: { initialTenantId: string | null }) {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pageSize: number; tenants: TenantRow[] } | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(initialTenantId);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const load = useCallback(() => {
    const qs = new URLSearchParams({ status, page: String(page) });
    if (debounced) qs.set('q', debounced);
    api<{ total: number; pageSize: number; tenants: TenantRow[] }>(`/platform/tenants?${qs}`)
      .then((r) => {
        setData(r);
        setError('');
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar'));
  }, [status, page, debounced]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            className={cx(inputClass, 'pl-10')}
            placeholder="Buscar por nome, endereço, e-mail ou telefone"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar barbearia"
          />
        </label>
        <div className="flex gap-2" role="group" aria-label="Situação">
          {FILTERS.map((f) => (
            <Chip
              key={f.id}
              selected={status === f.id}
              onClick={() => {
                setStatus(f.id);
                setPage(1);
              }}
              className="h-10 px-4"
            >
              {f.label}
            </Chip>
          ))}
        </div>
      </Card>

      <ErrorText>{error}</ErrorText>

      {!data && !error && Array.from({ length: 4 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-card bg-surface" />)}

      {data && data.tenants.length === 0 && (
        <Card>
          <EmptyState icon={<Store className="size-5" />} title={debounced ? 'Nada encontrado' : 'Nenhuma barbearia ainda'}>
            {debounced ? 'Tente buscar por outro termo.' : 'Gere um convite para cadastrar a primeira.'}
          </EmptyState>
        </Card>
      )}

      {data && data.tenants.length > 0 && (
        <>
          <p className="text-[13px] text-muted">
            {data.total} {data.total === 1 ? 'barbearia' : 'barbearias'}
          </p>
          <Card className="px-0 py-0">
            <ul className="divide-y divide-line">
              {data.tenants.map((t) => (
                <li key={t.id} className="flex items-center gap-2 pr-3">
                  <button
                    onClick={() => setOpenId(t.id)}
                    aria-label={`Abrir detalhes de ${t.name}`}
                    className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-muted/60"
                  >
                    <span
                      className={cx('flex size-11 shrink-0 items-center justify-center rounded-chip text-sm font-bold text-white', t.suspendedAt && 'opacity-50')}
                      style={{ background: t.brandColor }}
                    >
                      {initials(t.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cx('truncate font-semibold', t.suspendedAt && 'text-muted')}>{t.name}</span>
                        {t.suspendedAt && (
                          <span className="shrink-0 rounded-tag bg-danger-soft px-1.5 py-0.5 text-[11px] font-semibold text-danger">Suspensa</span>
                        )}
                      </span>
                      <span className="block truncate text-[13px] text-muted">
                        /{t.slug} · {t.appointmentsLast30Days} agend. em 30 dias · acesso {timeAgo(t.lastLoginAt)}
                      </span>
                    </span>
                  </button>
                  <a
                    href={`/${t.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Ver página de ${t.name}`}
                    title="Ver página"
                    className="hidden size-9 shrink-0 items-center justify-center rounded-control text-muted hover:bg-surface-muted hover:text-ink sm:flex"
                  >
                    <ExternalLink className="size-4" />
                  </a>
                  {t.phone && (
                    <a
                      href={whatsappHref(t.phone)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`WhatsApp de ${t.name}`}
                      title="WhatsApp"
                      className="flex size-9 shrink-0 items-center justify-center rounded-control text-whatsapp hover:bg-surface-muted"
                    >
                      <MessageCircle className="size-4" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 text-sm">
              <Button variant="secondary" className="h-10" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Anterior
              </Button>
              <span className="text-muted">
                {page} de {totalPages}
              </span>
              <Button variant="secondary" className="h-10" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Próxima
              </Button>
            </div>
          )}
        </>
      )}

      {openId && <TenantSheet id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  );
}

function TenantSheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const router = useRouter();
  const [detail, setDetail] = useState<TenantDetail | null>(null);
  const [notes, setNotes] = useState('');
  const [notesSaved, setNotesSaved] = useState(false);
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<TenantDetail>(`/platform/tenants/${id}`)
      .then((d) => {
        setDetail(d);
        setNotes(d.tenant.platformNotes ?? '');
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar'));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleSuspended() {
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      await api(`/platform/tenants/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ suspended: !detail.tenant.suspendedAt }),
      });
      setConfirmSuspend(false);
      load();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao atualizar');
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes() {
    setError('');
    try {
      await api(`/platform/tenants/${id}/notes`, { method: 'PUT', body: JSON.stringify({ notes }) });
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar');
    }
  }

  async function enterPanel() {
    setBusy(true);
    setError('');
    try {
      const { token } = await api<{ token: string }>(`/platform/tenants/${id}/access`, { method: 'POST' });
      supportSession.enter(token);
      router.push('/admin');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao entrar no painel');
      setBusy(false);
    }
  }

  const t = detail?.tenant;
  const s = detail?.stats;

  return (
    <Sheet open onClose={onClose} title={t?.name ?? 'Barbearia'} style={INK_STYLE}>
      {!detail && !error && <div className="h-48 animate-pulse rounded-card bg-surface-muted" />}
      {t && s && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-logo text-lg font-bold text-white" style={{ background: t.brandColor }}>
              {initials(t.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-muted">/{t.slug}</p>
              <p className="text-[13px] text-muted">Cadastro em {formatDate(t.createdAt)}</p>
              {t.suspendedAt ? (
                <span className="mt-1 inline-block rounded-tag bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
                  Suspensa desde {formatDate(t.suspendedAt)}
                </span>
              ) : (
                <span className="mt-1 inline-block rounded-tag bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">Ativa</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Agend. 30 dias" value={s.appointmentsLast30Days} />
            <Stat label="Movimento 30 dias" value={formatPrice(s.revenueLast30DaysCents)} />
            <Stat label="Agend. no total" value={s.appointmentsTotal} />
          </div>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Configuração</h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              <Check ok={s.services > 0} label={`${s.services} ${s.services === 1 ? 'serviço ativo' : 'serviços ativos'}`} />
              <Check ok={s.barbers > 0} label={`${s.barbers} ${s.barbers === 1 ? 'barbeiro ativo' : 'barbeiros ativos'}`} />
              <Check
                ok={s.barbers > 0 && s.barbersWithHours === s.barbers}
                label={`${s.barbersWithHours} de ${s.barbers} com expediente definido`}
              />
              <Check
                ok={!!s.lastAppointmentAt}
                label={s.lastAppointmentAt ? `Último agendamento ${timeAgo(s.lastAppointmentAt)}` : 'Nenhum agendamento ainda'}
              />
            </ul>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Contato</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {t.users.map((u) => (
                <li key={u.id} className="rounded-control bg-surface-muted px-3 py-2">
                  <p className="font-medium">
                    {u.name} <span className="text-xs font-normal text-muted">· {u.role === 'OWNER' ? 'dono' : 'barbeiro'}</span>
                  </p>
                  <p className="truncate text-[13px] text-muted">{u.email}</p>
                  <p className="text-xs text-muted">Último acesso: {timeAgo(u.lastLoginAt)}</p>
                </li>
              ))}
              {t.phone && (
                <li>
                  <a href={whatsappHref(t.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-whatsapp">
                    <MessageCircle className="size-4" aria-hidden /> {formatPhone(t.phone)}
                  </a>
                </li>
              )}
              {t.address && <li className="text-[13px] text-muted">{t.address}</li>}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Ações</h3>
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={enterPanel} disabled={busy} className="col-span-2">
                <LifeBuoy className="size-5" aria-hidden /> Entrar no painel (suporte)
              </Button>
              <a
                href={`/${t.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-control bg-surface-muted text-sm font-semibold hover:bg-line"
              >
                <ExternalLink className="size-4" aria-hidden /> Ver página
              </a>
              {t.suspendedAt ? (
                <Button variant="secondary" onClick={toggleSuspended} disabled={busy}>
                  <PlayCircle className="size-4" aria-hidden /> Reativar
                </Button>
              ) : confirmSuspend ? (
                <Button variant="danger" onClick={toggleSuspended} disabled={busy}>
                  <Ban className="size-4" aria-hidden /> Confirmar
                </Button>
              ) : (
                <Button variant="danger" onClick={() => setConfirmSuspend(true)}>
                  <Ban className="size-4" aria-hidden /> Suspender
                </Button>
              )}
            </div>
            {confirmSuspend && !t.suspendedAt && (
              <p className="mt-2 text-xs text-danger">A página de agendamento e o painel desta barbearia saem do ar até você reativar.</p>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Notas internas</h3>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Só você vê estas notas."
              className="w-full rounded-control border border-transparent bg-surface-muted px-3 py-2.5 text-sm outline-none focus:border-brand"
            />
            <Button variant="secondary" onClick={saveNotes} className="mt-2 h-10 w-full">
              {notesSaved ? 'Notas salvas ✓' : 'Salvar notas'}
            </Button>
          </section>
        </div>
      )}
      <div className="mt-4">
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-control bg-surface-muted px-2 py-3">
      <p className="text-lg leading-tight font-bold">{value}</p>
      <p className="mt-0.5 text-[11px] text-muted">{label}</p>
    </div>
  );
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={cx('size-2 shrink-0 rounded-full', ok ? 'bg-success' : 'bg-warning')} aria-hidden />
      <span className={ok ? '' : 'text-warning'}>{label}</span>
    </li>
  );
}
