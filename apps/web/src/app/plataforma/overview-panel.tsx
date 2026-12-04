'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, Clock, Link2, MessageCircle, Store, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { Card, ErrorText, cx } from '@/components/ui';
import { Bone, SkeletonCard } from '@/components/skeleton';
import { timeAgo, whatsappHref, type PlatformTab } from './util';

interface Overview {
  tenants: { total: number; active: number; suspended: number; newLast7Days: number; newLast30Days: number };
  activity: { appointmentsLast30Days: number; revenueLast30DaysCents: number };
  activation: {
    active: number;
    withServices: number;
    withHours: number;
    withAppointments: number;
    servicesPct: number;
    hoursPct: number;
    appointmentsPct: number;
    stalled: { id: string; name: string; slug: string; phone: string | null; createdAt: string }[];
    stalledCount: number;
  };
  invites: { pending: number; expiringSoon: number; usedLast30Days: number };
  busiest: { id: string; name: string; slug: string; appointments: number }[];
}

export function OverviewPanel({ onNavigate }: { onNavigate: (tab: PlatformTab, tenantId?: string) => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Overview>('/platform/overview')
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Não foi possível carregar os indicadores'));
  }, []);

  if (error && !data) return <ErrorText>{error}</ErrorText>;

  if (!data) {
    return (
      <div className="flex flex-col gap-4" role="status" aria-label="Carregando indicadores">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex h-[101px] flex-col gap-2.5 rounded-card bg-surface p-4 border border-line">
              <Bone className="h-3.5 w-2/3" />
              <Bone className="h-6 w-1/3" />
              <Bone className="h-3 w-3/4" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard lines={5} className="h-[268px]" />
          <SkeletonCard lines={5} className="h-[268px]" />
        </div>
        <SkeletonCard lines={3} />
      </div>
    );
  }

  const { tenants, activity, activation: act, invites, busiest } = data;
  const maxBusy = Math.max(1, ...busiest.map((b) => b.appointments));

  const attention: ReactNode[] = [];
  if (invites.expiringSoon > 0) {
    attention.push(
      <AttentionItem
        key="invites"
        icon={<Clock className="size-4" />}
        title={`${invites.expiringSoon} ${invites.expiringSoon === 1 ? 'convite expira' : 'convites expiram'} em até 48h`}
        text="Lembre o cliente ou gere um novo link"
        action="Ver"
        onClick={() => onNavigate('convites')}
      />,
    );
  }
  if (tenants.suspended > 0) {
    attention.push(
      <AttentionItem
        key="suspended"
        tone="danger"
        icon={<AlertTriangle className="size-4" />}
        title={`${tenants.suspended} ${tenants.suspended === 1 ? 'barbearia suspensa' : 'barbearias suspensas'}`}
        text="Página e painel fora do ar até você reativar"
        action="Ver"
        onClick={() => onNavigate('barbearias')}
      />,
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi
          icon={<Store className="size-[18px]" />}
          label="Barbearias ativas"
          value={tenants.active}
          hint={
            tenants.newLast7Days > 0 ? (
              <span className="font-semibold text-success">+{tenants.newLast7Days} nos últimos 7 dias</span>
            ) : (
              `${tenants.newLast30Days} novas em 30 dias`
            )
          }
        />
        <Kpi
          icon={<CalendarCheck className="size-[18px]" />}
          label="Agendamentos"
          value={activity.appointmentsLast30Days.toLocaleString('pt-BR')}
          hint="criados nos últimos 30 dias"
        />
        <Kpi
          icon={<Wallet className="size-[18px]" />}
          label="Movimento"
          value={formatPrice(activity.revenueLast30DaysCents)}
          hint="atendimentos concluídos em 30 dias"
        />
        <Kpi
          icon={<Link2 className="size-[18px]" />}
          label="Convites pendentes"
          value={invites.pending}
          hint={`${invites.usedLast30Days} usados em 30 dias`}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-lg font-semibold">Precisa de atenção</h2>
          {attention.length === 0 && act.stalledCount === 0 ? (
            <p className="mt-3 flex items-center gap-2 text-sm text-muted">
              <CheckCircle2 className="size-5 text-success" aria-hidden /> Tudo em dia por aqui.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line">{attention}</ul>
          )}

          {act.stalledCount > 0 && (
            <div className={cx(attention.length > 0 && 'mt-2 border-t border-line pt-3')}>
              <p className="text-sm font-semibold">
                {act.stalledCount} {act.stalledCount === 1 ? 'barbearia ainda não recebeu' : 'barbearias ainda não receberam'} agendamentos
              </p>
              <p className="text-[13px] text-muted">Cadastradas há mais de 3 dias. Vale um contato para ajudar a começar.</p>
              <ul className="mt-2 flex flex-col">
                {act.stalled.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 py-1.5">
                    <button
                      onClick={() => onNavigate('barbearias', t.id)}
                      className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline"
                    >
                      {t.name}
                    </button>
                    <span className="shrink-0 text-xs text-muted">cadastro {timeAgo(t.createdAt)}</span>
                    {t.phone && (
                      <a
                        href={whatsappHref(t.phone)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`WhatsApp de ${t.name}`}
                        className="flex size-8 shrink-0 items-center justify-center rounded-control text-whatsapp hover:bg-surface-muted"
                      >
                        <MessageCircle className="size-4" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              {act.stalledCount > act.stalled.length && (
                <p className="mt-1 text-xs text-muted">e mais {act.stalledCount - act.stalled.length}</p>
              )}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-lg font-semibold">Ativação</h2>
          <p className="text-[13px] text-muted">Das {act.active} barbearias ativas, quantas já configuraram o básico.</p>
          <ul className="mt-4 flex flex-col gap-4">
            <Progress label="Cadastraram serviços" count={act.withServices} total={act.active} pct={act.servicesPct} />
            <Progress label="Definiram expediente" count={act.withHours} total={act.active} pct={act.hoursPct} />
            <Progress label="Já receberam agendamento" count={act.withAppointments} total={act.active} pct={act.appointmentsPct} />
          </ul>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="text-lg font-semibold">Mais movimentadas</h2>
        <p className="text-[13px] text-muted">Agendamentos criados nos últimos 30 dias.</p>
        {busiest.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nenhum agendamento no período.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {busiest.map((b) => (
              <li key={b.id}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <button onClick={() => onNavigate('barbearias', b.id)} className="min-w-0 truncate text-left font-medium hover:underline">
                    {b.name}
                  </button>
                  <span className="shrink-0 font-semibold">{b.appointments}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${(b.appointments / maxBusy) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Kpi({ icon, label, value, hint }: { icon: ReactNode; label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-1">
      <div className="flex items-center gap-2 text-muted">
        <span aria-hidden>{icon}</span>
        <span className="text-[13px] font-medium">{label}</span>
      </div>
      <strong className="truncate text-xl font-bold tabular-nums sm:text-2xl">{value}</strong>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </Card>
  );
}

function AttentionItem({
  icon,
  title,
  text,
  action,
  onClick,
  tone = 'default',
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action: string;
  onClick: () => void;
  tone?: 'default' | 'danger';
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span
        aria-hidden
        className={cx(
          'flex size-8 shrink-0 items-center justify-center rounded-full',
          tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning',
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-sm">{title}</strong>
        <span className="block text-[13px] text-muted">{text}</span>
      </span>
      <button onClick={onClick} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:underline">
        {action} <ArrowRight className="size-3.5" aria-hidden />
      </button>
    </li>
  );
}

function Progress({ label, count, total, pct }: { label: string; count: number; total: number; pct: number }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="text-muted">
          {count} de {total} <strong className="ml-1 text-ink">{pct}%</strong>
        </span>
      </div>
      <div
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-muted"
        role="progressbar"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </li>
  );
}
