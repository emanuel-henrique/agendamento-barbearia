'use client';

import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, CalendarClock, Contact, CreditCard, Merge, MessageCircle, Pause, Pencil, Play, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { api } from '@/lib/api';
import { brandStyle } from '@/lib/brand';
import { formatPhone, formatPrice, maskPhone, parsePrice, ymd } from '@/lib/format';
import type { AppointmentStatus, Service } from '@/lib/types';
import { Sheet } from '@/components/sheet';
import { PhoneInput } from '@/components/phone-input';
import { Button, Card, Chip, EmptyState, ErrorText, Field, Input, cx, initials, inputClass } from '@/components/ui';
import { SkeletonList } from '@/components/skeleton';
import { useMe } from '../admin-context';

// ---------- Tipos ----------

interface Plan {
  id: string;
  name: string;
  priceCents: number;
  cutsPerCycle: number | null;
  serviceIds: string[];
  active: boolean;
  activeSubscribers: number;
}

interface CustomerRow {
  id: string;
  name: string;
  phone: string | null;
  lastVisitAt: string | null;
  visits: number;
  plan: { name: string; status: 'ACTIVE' | 'PAUSED' } | null;
}

interface SubscriptionInfo {
  id: string;
  status: 'ACTIVE' | 'PAUSED';
  startedAt: string;
  priceCents: number;
  plan: { id: string; name: string; cutsPerCycle: number | null; serviceIds: string[] };
  cycle: { start: string; end: string };
  used: number;
  remaining: number | null;
  paidThisCycle: { id: string; amountCents: number; paidAt: string; method: string | null } | null;
}

interface CustomerDetail {
  customer: { id: string; name: string; phone: string | null; createdAt: string };
  stats: { visits: number; spentCents: number; upcoming: number };
  subscription: SubscriptionInfo | null;
  history: {
    id: string;
    startsAt: string;
    status: AppointmentStatus;
    priceCents: number;
    subscriptionId: string | null;
    service: { name: string };
    barber: { name: string };
  }[];
  payments: { id: string; amountCents: number; paidAt: string; cycleStart: string; method: string | null }[];
}

const STATUS_LABEL: Record<AppointmentStatus, { label: string; className: string }> = {
  SCHEDULED: { label: 'Agendado', className: 'text-brand' },
  CONFIRMED: { label: 'Confirmado', className: 'text-brand' },
  COMPLETED: { label: 'Concluído', className: 'text-success' },
  CANCELED: { label: 'Cancelado', className: 'text-muted' },
  NO_SHOW: { label: 'Faltou', className: 'text-danger' },
};

const METHODS = [
  { id: 'pix', label: 'Pix' },
  { id: 'dinheiro', label: 'Dinheiro' },
  { id: 'cartao', label: 'Cartão' },
] as const;

const cutsLabel = (n: number | null) => (n == null ? 'Ilimitado' : `${n} ${n === 1 ? 'atendimento' : 'atendimentos'} por mês`);

/** "2026-12-04" → "04/12" */
const shortDate = (isoDate: string) => `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;

// ---------- Página ----------

export default function ClientesPage() {
  const [tab, setTab] = useState<'clientes' | 'planos'>('clientes');
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [services, setServices] = useState<Service[]>([]);

  const loadPlans = useCallback(() => {
    api<{ plans: Plan[] }>('/admin/plans')
      .then((r) => setPlans(r.plans))
      .catch(() => setPlans([]));
  }, []);

  useEffect(() => {
    loadPlans();
    api<{ services: Service[] }>('/admin/services')
      .then((r) => setServices(r.services))
      .catch(() => {});
  }, [loadPlans]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2" role="tablist" aria-label="Seções">
        <Chip selected={tab === 'clientes'} onClick={() => setTab('clientes')} className="h-10 px-4" role="tab" aria-selected={tab === 'clientes'}>
          Clientes
        </Chip>
        <Chip selected={tab === 'planos'} onClick={() => setTab('planos')} className="h-10 px-4" role="tab" aria-selected={tab === 'planos'}>
          Planos mensais
        </Chip>
      </div>

      {tab === 'clientes' ? (
        <CustomersTab plans={plans ?? []} onGoToPlans={() => setTab('planos')} onChanged={loadPlans} />
      ) : (
        <PlansTab plans={plans} services={services} onChanged={loadPlans} />
      )}
    </div>
  );
}

// ---------- Aba Clientes ----------

function CustomersTab({ plans, onGoToPlans, onChanged }: { plans: Plan[]; onGoToPlans: () => void; onChanged: () => void }) {
  const { tenant } = useMe();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<'all' | 'plan'>('all');
  const [data, setData] = useState<{ total: number; customers: CustomerRow[] } | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const load = useCallback(() => {
    const qs = new URLSearchParams({ filter });
    if (debounced) qs.set('q', debounced);
    api<{ total: number; customers: CustomerRow[] }>(`/admin/customers/directory?${qs}`)
      .then((r) => {
        setData(r);
        setError('');
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar'));
  }, [filter, debounced]);

  useEffect(() => {
    load();
  }, [load]);

  const tz = tenant.timezone;

  return (
    <>
      <Button onClick={() => setCreating(true)} className="w-full sm:w-auto sm:self-start">
        <UserPlus className="size-5" aria-hidden /> Novo cliente
      </Button>

      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            className={cx(inputClass, 'pl-10')}
            placeholder="Buscar por nome ou telefone"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar cliente"
          />
        </label>
        <div className="flex gap-2">
          <Chip selected={filter === 'all'} onClick={() => setFilter('all')} className="h-10 px-4">
            Todos
          </Chip>
          <Chip selected={filter === 'plan'} onClick={() => setFilter('plan')} className="h-10 px-4 whitespace-nowrap">
            Com plano
          </Chip>
        </div>
      </Card>

      <ErrorText>{error}</ErrorText>

      {!data && !error && <SkeletonList rows={5} />}

      {data?.customers.length === 0 && (
        <Card>
          <EmptyState icon={<Contact className="size-5" />} title={debounced || filter === 'plan' ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'}>
            {filter === 'plan' ? 'Abra um cliente e toque em “Assinar plano”.' : 'Os clientes aparecem aqui quando agendam.'}
          </EmptyState>
        </Card>
      )}

      {data && data.customers.length > 0 && (
        <Card className="px-0 py-0">
          <ul className="divide-y divide-line">
            {data.customers.map((c) => (
              <li key={c.id}>
                <button onClick={() => setOpenId(c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-muted/60">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-bold">
                    {initials(c.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold">{c.name}</span>
                      {c.plan && (
                        <span
                          className={cx(
                            'shrink-0 rounded-tag px-1.5 py-0.5 text-[11px] font-semibold',
                            c.plan.status === 'ACTIVE' ? 'bg-ink text-surface' : 'bg-surface-muted text-muted',
                          )}
                        >
                          {c.plan.status === 'ACTIVE' ? c.plan.name : 'Plano pausado'}
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-[13px] text-muted">
                      {c.phone ? formatPhone(c.phone) : 'Sem telefone'} ·{' '}
                      {c.lastVisitAt
                        ? `última visita ${new Date(c.lastVisitAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: tz })}`
                        : 'sem visitas'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data && data.total > data.customers.length && (
        <p className="text-center text-xs text-muted">Mostrando {data.customers.length} de {data.total}. Use a busca para encontrar outros.</p>
      )}

      {creating && (
        <NewCustomerSheet
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            load();
            setOpenId(id);
          }}
        />
      )}

      {openId && (
        <CustomerSheet
          id={openId}
          plans={plans}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            load();
            onChanged();
          }}
          onGoToPlans={() => {
            setOpenId(null);
            onGoToPlans();
          }}
        />
      )}
    </>
  );
}

function NewCustomerSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { tenant } = useMe();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api<{ customer: { id: string } }>('/admin/customers', { method: 'POST', body: JSON.stringify({ name, phone }) });
      onCreated(r.customer.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar');
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Novo cliente" style={brandStyle(tenant.brandColor)}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Input label="Nome" placeholder="Nome do cliente" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} autoFocus />
        <PhoneInput
          label="WhatsApp"
          hint="Necessário para assinar plano: é por ele que o cliente é reconhecido ao agendar"
          value={phone}
          onChange={setPhone}
          autoComplete="off"
        />
        <ErrorText>{error}</ErrorText>
        <Button loading={busy}>{busy ? 'Salvando…' : 'Cadastrar cliente'}</Button>
      </form>
    </Sheet>
  );
}

function CustomerSheet({
  id,
  plans,
  onClose,
  onChanged,
  onGoToPlans,
}: {
  id: string;
  plans: Plan[];
  onClose: () => void;
  onChanged: () => void;
  onGoToPlans: () => void;
}) {
  const { tenant } = useMe();
  const tz = tenant.timezone;
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState('');
  // Ação em andamento na ficha (para o spinner no botão certo)
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const busy = busyAction !== null;
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [planId, setPlanId] = useState('');
  const [startedAt, setStartedAt] = useState(() => ymd(new Date(), tz));
  const [method, setMethod] = useState<(typeof METHODS)[number]['id']>('pix');
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = useCallback(() => {
    api<CustomerDetail>(`/admin/customers/${id}`)
      .then((d) => {
        setDetail(d);
        setForm({ name: d.customer.name, phone: d.customer.phone ? maskPhone(d.customer.phone) : '' });
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar'));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const activePlans = plans.filter((p) => p.active);
  useEffect(() => {
    const first = plans.find((p) => p.active);
    if (!planId && first) setPlanId(first.id);
  }, [plans, planId]);

  /** Executa uma ação, recarrega a ficha e avisa a lista */
  async function run(key: string, action: () => Promise<unknown>) {
    setBusyAction(key);
    setError('');
    try {
      await action();
      load();
      onChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo deu errado');
      return false;
    } finally {
      setBusyAction(null);
    }
  }

  const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: tz });
  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: tz });

  const c = detail?.customer;
  const sub = detail?.subscription;

  return (
    <Sheet open onClose={onClose} title={c?.name ?? 'Cliente'} style={brandStyle(tenant.brandColor)}>
      {!detail && !error && <div className="h-48 animate-pulse rounded-card bg-surface-muted" />}
      {c && detail && (
        <div className="flex flex-col gap-5">
          {/* Dados */}
          {editing ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run('edit', () => api(`/admin/customers/${id}`, { method: 'PUT', body: JSON.stringify(form) }))) setEditing(false);
              }}
              className="flex flex-col gap-3"
            >
              <Input label="Nome" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required minLength={2} />
              <PhoneInput label="WhatsApp" value={form.phone} onChange={(phone) => setForm((f) => ({ ...f, phone }))} autoComplete="off" />
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="secondary" className="h-10" onClick={() => setEditing(false)}>
                  Cancelar
                </Button>
                <Button loading={busyAction === 'edit'} className="h-10 text-sm">
                  Salvar
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                {c.phone ? (
                  <a
                    href={`https://wa.me/55${c.phone.replace(/^55/, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-whatsapp"
                  >
                    <MessageCircle className="size-4" aria-hidden /> {formatPhone(c.phone)}
                  </a>
                ) : (
                  <p className="text-sm text-warning">Sem WhatsApp cadastrado</p>
                )}
                <p className="mt-1 text-[13px] text-muted">
                  {detail.stats.visits} {detail.stats.visits === 1 ? 'visita concluída' : 'visitas concluídas'} · {formatPrice(detail.stats.spentCents)} em
                  atendimentos
                </p>
              </div>
              <button
                onClick={() => setEditing(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control bg-surface-muted px-3 text-xs font-semibold hover:bg-line"
              >
                <Pencil className="size-3.5" aria-hidden /> Editar
              </button>
            </div>
          )}

          {/* Plano */}
          <section>
            <h3 className="mb-2 text-sm font-semibold">Plano mensal</h3>
            {sub ? (
              <div className="rounded-card border border-line p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <BadgeCheck className="size-4 shrink-0 text-brand" aria-hidden />
                      <span className="truncate">{sub.plan.name}</span>
                    </p>
                    <p className="text-[13px] text-muted">
                      {formatPrice(sub.priceCents)}/mês · desde {fmtDay(sub.startedAt)}
                    </p>
                  </div>
                  <span
                    className={cx(
                      'shrink-0 rounded-tag px-2 py-1 text-xs leading-none font-semibold',
                      sub.status === 'ACTIVE' ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning',
                    )}
                  >
                    {sub.status === 'ACTIVE' ? 'Ativo' : 'Pausado'}
                  </span>
                </div>

                {/* Uso no ciclo */}
                <div className="mt-4">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      <CalendarClock className="size-4" aria-hidden /> Ciclo {shortDate(sub.cycle.start)} a {shortDate(sub.cycle.end)}
                    </span>
                    <strong className="tabular-nums">
                      {sub.plan.cutsPerCycle == null ? `${sub.used} usados` : `${sub.used} de ${sub.plan.cutsPerCycle}`}
                    </strong>
                  </div>
                  {sub.plan.cutsPerCycle != null && (
                    <div className="mt-2 flex gap-1" aria-hidden>
                      {Array.from({ length: sub.plan.cutsPerCycle }, (_, i) => (
                        <span key={i} className={cx('h-2 flex-1 rounded-full', i < sub.used ? 'bg-brand' : 'bg-surface-muted')} />
                      ))}
                    </div>
                  )}
                  <p className="mt-1.5 text-xs text-muted">
                    {sub.remaining == null
                      ? 'Atendimentos ilimitados nos serviços do plano.'
                      : sub.remaining > 0
                        ? `Restam ${sub.remaining} neste ciclo. Depois disso, cobra o preço normal.`
                        : 'Cota do ciclo esgotada: os próximos agendamentos saem com preço normal.'}
                  </p>
                </div>

                {/* Mensalidade */}
                <div className="mt-4 border-t border-line pt-3">
                  {sub.paidThisCycle ? (
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-success">
                        <strong>Mensalidade paga</strong> em {fmtDay(sub.paidThisCycle.paidAt)} · {formatPrice(sub.paidThisCycle.amountCents)}
                      </span>
                      <button
                        onClick={() => run('undo-pay', () => api(`/admin/subscriptions/payments/${sub.paidThisCycle!.id}`, { method: 'DELETE' }))}
                        disabled={busy}
                        className="shrink-0 text-xs font-semibold text-muted hover:underline"
                      >
                        {busyAction === 'undo-pay' ? 'Desfazendo…' : 'Desfazer'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-warning">Mensalidade deste ciclo pendente</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {METHODS.map((m) => (
                          <Chip key={m.id} selected={method === m.id} onClick={() => setMethod(m.id)} className="h-9 px-3">
                            {m.label}
                          </Chip>
                        ))}
                      </div>
                      <Button
                        className="mt-2 h-10 w-full text-sm"
                        disabled={busy}
                        loading={busyAction === 'pay'}
                        onClick={() => run('pay', () => api(`/admin/subscriptions/${sub.id}/payments`, { method: 'POST', body: JSON.stringify({ method }) }))}
                      >
                        <CreditCard className="size-4" aria-hidden /> Registrar pagamento de {formatPrice(sub.priceCents)}
                      </Button>
                    </>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    variant="secondary"
                    className="h-10"
                    disabled={busy}
                    loading={busyAction === 'pause'}
                    onClick={() =>
                      run('pause', () =>
                        api(`/admin/subscriptions/${sub.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: sub.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' }),
                        }),
                      )
                    }
                  >
                    {sub.status === 'ACTIVE' ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                    {sub.status === 'ACTIVE' ? 'Pausar' : 'Reativar'}
                  </Button>
                  <Button
                    variant="danger"
                    className="h-10"
                    disabled={busy}
                    loading={busyAction === 'cancel'}
                    onClick={() => {
                      if (!confirmCancel) return setConfirmCancel(true);
                      setConfirmCancel(false);
                      run('cancel', () => api(`/admin/subscriptions/${sub.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'CANCELED' }) }));
                    }}
                  >
                    <X className="size-4" aria-hidden /> {confirmCancel ? 'Confirmar' : 'Cancelar plano'}
                  </Button>
                </div>
                {sub.status === 'PAUSED' && <p className="mt-2 text-xs text-muted">Pausado: os agendamentos saem com preço normal até reativar.</p>}
              </div>
            ) : activePlans.length === 0 ? (
              <div className="rounded-card bg-surface-muted p-4 text-sm text-muted">
                Nenhum plano criado ainda.{' '}
                <button onClick={onGoToPlans} className="font-semibold text-ink underline underline-offset-2">
                  Criar um plano
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run('subscribe', () => api('/admin/subscriptions', { method: 'POST', body: JSON.stringify({ customerId: id, planId, startedAt }) }));
                }}
                className="flex flex-col gap-3 rounded-card bg-surface-muted p-4"
              >
                <Field label="Plano">
                  <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={cx(inputClass, 'bg-surface')}>
                    {activePlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {formatPrice(p.priceCents)}/mês · {cutsLabel(p.cutsPerCycle)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Começa em" hint="O ciclo renova todo mês neste dia">
                  <input type="date" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} className={cx(inputClass, 'bg-surface')} required />
                </Field>
                {!c.phone && <p className="text-xs text-warning">Cadastre o WhatsApp do cliente (em Editar) para o plano ser reconhecido quando ele agendar.</p>}
                <Button disabled={!c.phone} loading={busyAction === 'subscribe'} className="h-11 text-sm">
                  <BadgeCheck className="size-4" aria-hidden /> Assinar plano
                </Button>
              </form>
            )}
          </section>

          {/* Histórico */}
          <section>
            <h3 className="mb-2 text-sm font-semibold">Últimos atendimentos</h3>
            {detail.history.length === 0 ? (
              <p className="text-sm text-muted">Nenhum atendimento ainda.</p>
            ) : (
              <ul className="divide-y divide-line rounded-card border border-line">
                {detail.history.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="w-14 shrink-0 text-center">
                      <p className="text-sm font-semibold tabular-nums">{fmtDay(h.startsAt).slice(0, 5)}</p>
                      <p className="text-[11px] text-muted tabular-nums">{fmtTime(h.startsAt)}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{h.service.name}</p>
                      <p className="truncate text-xs text-muted">
                        {h.barber.name} · <span className={STATUS_LABEL[h.status].className}>{STATUS_LABEL[h.status].label}</span>
                      </p>
                    </div>
                    {h.subscriptionId ? (
                      <span className="shrink-0 rounded-tag bg-ink px-1.5 py-0.5 text-[11px] font-semibold text-surface">Plano</span>
                    ) : (
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{formatPrice(h.priceCents)}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {detail.payments.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Mensalidades recebidas</h3>
              <ul className="flex flex-col gap-1 text-sm">
                {detail.payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span className="text-muted">
                      {fmtDay(p.paidAt)}
                      {p.method ? ` · ${METHODS.find((m) => m.id === p.method)?.label ?? p.method}` : ''}
                    </span>
                    <span className="font-semibold tabular-nums">{formatPrice(p.amountCents)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Manutenção do cadastro */}
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <MergeSection
              customer={c}
              onMerged={() => {
                load();
                onChanged();
              }}
            />
            <DeleteCustomer
              customer={c}
              visits={detail.stats.visits}
              upcoming={detail.stats.upcoming}
              hasPlan={!!sub}
              hasPayments={detail.payments.length > 0}
              onDeleted={() => {
                onChanged();
                onClose();
              }}
            />
          </div>
        </div>
      )}
      <div className="mt-4">
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}

/** Exclusão do cliente com confirmação; explica o que acontece com o histórico */
function DeleteCustomer({
  customer,
  visits,
  upcoming,
  hasPlan,
  hasPayments,
  onDeleted,
}: {
  customer: { id: string; name: string };
  visits: number;
  upcoming: number;
  hasPlan: boolean;
  hasPayments: boolean;
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keepsHistory = visits > 0 || hasPayments;

  async function remove() {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/customers/${customer.id}`, { method: 'DELETE' });
      onDeleted();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao excluir');
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button onClick={() => setConfirming(true)} className="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-danger hover:underline">
        <Trash2 className="size-4" aria-hidden /> Excluir cliente
      </button>
    );
  }

  const effects = [
    upcoming > 0 && `${upcoming} ${upcoming === 1 ? 'agendamento marcado sai' : 'agendamentos marcados saem'} da agenda`,
    hasPlan && 'o plano é cancelado',
    keepsHistory
      ? `${visits === 1 ? 'a visita concluída continua' : visits > 1 ? `as ${visits} visitas concluídas continuam` : 'as mensalidades pagas continuam'} no caixa como “Cliente excluído”, sem nome nem WhatsApp`
      : 'todo o histórico dele é apagado',
  ].filter(Boolean) as string[];

  return (
    <section className="flex flex-col gap-3 rounded-card border border-danger/40 bg-danger-soft p-4">
      <div>
        <h3 className="text-sm font-semibold text-danger">Excluir {customer.name}?</h3>
        <ul className="mt-1.5 list-disc pl-4 text-xs text-ink">
          {effects.map((e) => (
            <li key={e}>{e.charAt(0).toUpperCase() + e.slice(1)}.</li>
          ))}
          <li>Não dá para desfazer.</li>
        </ul>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" className="h-10 bg-surface" onClick={() => setConfirming(false)} disabled={busy}>
          Voltar
        </Button>
        <Button type="button" className="h-10 bg-danger text-sm text-white" loading={busy} onClick={remove}>
          <Trash2 className="size-4" aria-hidden /> Excluir
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

/**
 * Junta um cadastro repetido da mesma pessoa neste (ex.: marcado no balcão sem
 * WhatsApp e depois pelo próprio cliente). Atendimentos e plano vêm para cá.
 */
function MergeSection({ customer, onMerged }: { customer: { id: string; name: string; phone: string | null }; onMerged: () => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{ id: string; name: string; phone: string | null }[]>([]);
  const [chosen, setChosen] = useState<{ id: string; name: string; phone: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Ao abrir, já sugere quem tem o mesmo primeiro nome
  useEffect(() => {
    if (open) setQ(customer.name.split(' ')[0] ?? '');
  }, [open, customer.name]);

  useEffect(() => {
    if (!open || q.trim().length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => {
      api<{ customers: { id: string; name: string; phone: string | null }[] }>(`/admin/customers?q=${encodeURIComponent(q.trim())}`)
        .then((r) => setResults(r.customers.filter((x) => x.id !== customer.id)))
        .catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, open, customer.id]);

  async function merge() {
    if (!chosen) return;
    setBusy(true);
    setError('');
    try {
      await api(`/admin/customers/${customer.id}/merge`, { method: 'POST', body: JSON.stringify({ fromId: chosen.id }) });
      setOpen(false);
      setChosen(null);
      onMerged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao juntar');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-muted hover:text-ink">
        <Merge className="size-4" aria-hidden /> Cadastro repetido? Juntar com outro
      </button>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line p-4">
      <div>
        <h3 className="text-sm font-semibold">Juntar cadastro repetido</h3>
        <p className="mt-0.5 text-xs text-muted">
          Os atendimentos e o plano do outro cadastro passam para <strong className="text-ink">{customer.name}</strong>, e o outro deixa de existir.
        </p>
      </div>
      {chosen ? (
        <>
          <div className="rounded-control bg-surface-muted px-3 py-2.5 text-sm">
            Trazer <strong>{chosen.name}</strong>
            {chosen.phone ? ` · ${formatPhone(chosen.phone)}` : ' · sem WhatsApp'} para este cadastro?
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" className="h-10" onClick={() => setChosen(null)} disabled={busy}>
              Voltar
            </Button>
            <Button className="h-10 text-sm" loading={busy} onClick={merge}>
              Juntar
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input className={cx(inputClass, 'pl-10')} placeholder="Nome ou telefone do outro cadastro" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          </div>
          {results.length > 0 ? (
            <ul className="divide-y divide-line rounded-card border border-line">
              {results.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setChosen(r)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-muted">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                    <span className="shrink-0 text-xs text-muted">{r.phone ? formatPhone(r.phone) : 'sem WhatsApp'}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            q.trim().length >= 2 && <p className="text-xs text-muted">Nenhum outro cadastro encontrado.</p>
          )}
          <Button type="button" variant="secondary" className="h-10" onClick={() => setOpen(false)}>
            Fechar
          </Button>
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

// ---------- Aba Planos ----------

function PlansTab({ plans, services, onChanged }: { plans: Plan[] | null; services: Service[]; onChanged: () => void }) {
  const { tenant } = useMe();
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const names = new Map(services.map((s) => [s.id, s.name]));

  return (
    <>
      <Button onClick={() => setEditing('new')} className="w-full sm:w-auto sm:self-start">
        <Plus className="size-5" aria-hidden /> Novo plano
      </Button>

      {plans === null && Array.from({ length: 2 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-card bg-surface" />)}

      {plans?.length === 0 && (
        <Card>
          <EmptyState icon={<BadgeCheck className="size-5" />} title="Nenhum plano ainda">
            Crie um plano mensal (ex.: “Corte ilimitado” ou “4 cortes por mês”) e assine para seus clientes fiéis.
          </EmptyState>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {plans?.map((p) => (
          <Card key={p.id} className={cx('flex flex-col gap-2', !p.active && 'opacity-60')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[17px] font-semibold">{p.name}</p>
                <p className="text-[13px] text-muted">{cutsLabel(p.cutsPerCycle)}</p>
              </div>
              <p className="shrink-0 text-right">
                <span className="text-lg font-bold tabular-nums">{formatPrice(p.priceCents)}</span>
                <span className="block text-xs text-muted">por mês</span>
              </p>
            </div>
            <p className="text-[13px]">
              <span className="text-muted">Cobre: </span>
              {p.serviceIds.map((id) => names.get(id) ?? 'serviço removido').join(', ')}
            </p>
            <div className="mt-1 flex items-center justify-between gap-2 border-t border-line pt-2">
              <span className="text-xs text-muted">
                {p.active ? `${p.activeSubscribers} ${p.activeSubscribers === 1 ? 'assinante ativo' : 'assinantes ativos'}` : 'Desativado'}
              </span>
              <button onClick={() => setEditing(p)} className="inline-flex items-center gap-1 text-xs font-semibold hover:underline">
                <Pencil className="size-3.5" aria-hidden /> Editar
              </button>
            </div>
          </Card>
        ))}
      </div>

      {editing && (
        <PlanSheet
          plan={editing === 'new' ? null : editing}
          services={services}
          brandColor={tenant.brandColor}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      )}
    </>
  );
}

function PlanSheet({
  plan,
  services,
  brandColor,
  onClose,
  onSaved,
}: {
  plan: Plan | null;
  services: Service[];
  brandColor: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(plan?.name ?? '');
  const [price, setPrice] = useState(plan ? (plan.priceCents / 100).toFixed(2).replace('.', ',') : '');
  const [unlimited, setUnlimited] = useState(plan ? plan.cutsPerCycle == null : false);
  const [cuts, setCuts] = useState(String(plan?.cutsPerCycle ?? 4));
  const [serviceIds, setServiceIds] = useState<string[]>(plan?.serviceIds ?? []);
  const [active, setActive] = useState(plan?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const available = services.filter((s) => s.active !== false || serviceIds.includes(s.id));
  const toggleService = (id: string) => setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const priceCents = parsePrice(price);
    if (Number.isNaN(priceCents)) return setError('Preço inválido');
    if (serviceIds.length === 0) return setError('Escolha pelo menos um serviço coberto pelo plano.');
    setBusy(true);
    setError('');
    try {
      const body = JSON.stringify({ name, priceCents, cutsPerCycle: unlimited ? null : Number(cuts), serviceIds, active });
      await api(plan ? `/admin/plans/${plan.id}` : '/admin/plans', { method: plan ? 'PUT' : 'POST', body });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
      setBusy(false);
    }
  }

  async function remove() {
    if (!plan) return;
    setBusy(true);
    setError('');
    try {
      await api(`/admin/plans/${plan.id}`, { method: 'DELETE' });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir');
      setConfirmDelete(false);
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title={plan ? 'Editar plano' : 'Novo plano'} style={brandStyle(brandColor)}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Input label="Nome do plano" placeholder="Ex.: Corte ilimitado" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} />
        <Input label="Mensalidade (R$)" inputMode="decimal" placeholder="99,90" value={price} onChange={(e) => setPrice(e.target.value)} required />

        <Field label="Atendimentos por mês">
          <div className="flex gap-2">
            <Chip selected={!unlimited} onClick={() => setUnlimited(false)} className="h-12 px-4">
              Limitado
            </Chip>
            <Chip selected={unlimited} onClick={() => setUnlimited(true)} className="h-12 px-4">
              Ilimitado
            </Chip>
            {!unlimited && (
              <input
                type="number"
                min={1}
                max={100}
                value={cuts}
                onChange={(e) => setCuts(e.target.value)}
                className={cx(inputClass, 'w-24 text-center')}
                aria-label="Quantidade por mês"
                required
              />
            )}
          </div>
        </Field>

        <Field label="Serviços cobertos" hint="Só esses saem a R$ 0 para o assinante">
          <div className="flex flex-wrap gap-2">
            {available.map((s) => (
              <Chip key={s.id} selected={serviceIds.includes(s.id)} onClick={() => toggleService(s.id)} className="h-10 px-3.5">
                {s.name}
              </Chip>
            ))}
            {available.length === 0 && <p className="text-sm text-muted">Cadastre serviços primeiro.</p>}
          </div>
        </Field>

        {plan && (
          <label className="flex items-center justify-between gap-3 rounded-control bg-surface-muted px-3 py-3 text-sm">
            <span>
              <span className="font-medium">Plano ativo</span>
              <span className="block text-xs text-muted">Desativado: não aparece para novas assinaturas</span>
            </span>
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-5 accent-[var(--brand)]" />
          </label>
        )}
        {plan && plan.activeSubscribers > 0 && (
          <p className="text-xs text-muted">Quem já assinou mantém a mensalidade atual; mudanças de cota e serviços valem para os próximos agendamentos.</p>
        )}

        <ErrorText>{error}</ErrorText>
        <Button loading={busy && !confirmDelete}>{busy && !confirmDelete ? 'Salvando…' : plan ? 'Salvar plano' : 'Criar plano'}</Button>
        {plan && (
          <Button type="button" variant="danger" disabled={busy} loading={busy && confirmDelete} onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}>
            <Trash2 className="size-4" aria-hidden /> {confirmDelete ? 'Confirmar exclusão' : 'Excluir plano'}
          </Button>
        )}
      </form>
    </Sheet>
  );
}
