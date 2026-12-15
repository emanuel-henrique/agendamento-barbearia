'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CalendarX2, Check, ChevronDown, ChevronLeft, ChevronRight, MessageCircle, Pencil, Plus, RotateCcw, Trash2, UserX, X } from 'lucide-react';
import { api } from '@/lib/api';
import { brandStyle } from '@/lib/brand';
import {
  addDays,
  diffDays,
  formatDayLabel,
  formatMonthLabel,
  formatPhone,
  formatPrice,
  formatTime,
  monthGrid,
  startOfWeek,
  ymd,
} from '@/lib/format';
import type { Appointment, AppointmentStatus } from '@/lib/types';
import { MonthCalendar } from '@/components/calendar';
import { Sheet } from '@/components/sheet';
import { Button, Card, Chip, EmptyState, ErrorText, Spinner, cx } from '@/components/ui';
import { useMe } from './admin-context';
import { NewAppointmentSheet } from './new-appointment-sheet';

const WEEK_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Quantidade de agendamentos por dia num intervalo */
function useDayCounts(from: string | null, to: string | null, reloadKey: number) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!from || !to) return;
    let cancelled = false;
    api<{ days: Record<string, number> }>(`/admin/appointments/calendar?from=${from}&to=${to}`)
      .then((r) => !cancelled && setCounts((c) => ({ ...c, ...r.days })))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [from, to, reloadKey]);
  return counts;
}

const STATUS: Record<AppointmentStatus, { label: string; className: string }> = {
  SCHEDULED: { label: 'Agendado', className: 'bg-brand-soft text-brand' },
  CONFIRMED: { label: 'Confirmado', className: 'bg-brand-soft text-brand' },
  COMPLETED: { label: 'Concluído', className: 'bg-success-soft text-success' },
  CANCELED: { label: 'Cancelado', className: 'bg-surface-muted text-muted' },
  NO_SHOW: { label: 'Faltou', className: 'bg-danger-soft text-danger' },
};

export default function AgendaPage() {
  const { tenant, user } = useMe();
  const isOwner = user.role === 'OWNER';
  const tz = tenant.timezone;
  const today = ymd(new Date(), tz);
  const [date, setDate] = useState(today);
  const [items, setItems] = useState<Appointment[] | null>(null);
  const [error, setError] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const weekStart = startOfWeek(date);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekCounts = useDayCounts(weekStart, addDays(weekStart, 6), reloadKey);
  const grid = calendarMonth ? monthGrid(calendarMonth) : null;
  const monthCounts = useDayCounts(grid?.[0] ?? null, grid?.[41] ?? null, reloadKey);
  const onMonthChange = useCallback((m: string) => setCalendarMonth(m), []);

  const load = useCallback(() => {
    setError('');
    return api<{ appointments: Appointment[] }>(`/admin/appointments?date=${date}`)
      .then((r) => setItems(r.appointments))
      .catch((e) => setError(e.message));
  }, [date]);

  const refresh = () => {
    setReloadKey((k) => k + 1);
    return load();
  };

  const goTo = (d: string) => {
    setDate(d);
    setCalendarOpen(false);
  };

  const distance = diffDays(today, date);
  const distanceLabel =
    distance === 0 ? null : distance === 1 ? 'amanhã' : distance === -1 ? 'ontem' : distance > 0 ? `em ${distance} dias` : `há ${-distance} dias`;

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  // Ação em andamento: "<id do agendamento>:<status>", para mostrar o spinner no botão clicado
  const [pending, setPending] = useState<string | null>(null);

  async function setStatus(id: string, status: AppointmentStatus) {
    setPending(`${id}:${status}`);
    try {
      await api(`/admin/appointments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao atualizar');
    } finally {
      setPending(null);
    }
  }

  // Exclusão em dois toques: o primeiro só pede confirmação
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function remove(id: string) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setPending(`${id}:DELETE`);
    try {
      await api(`/admin/appointments/${id}`, { method: 'DELETE' });
      setEditingId(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao excluir');
    } finally {
      setPending(null);
      setConfirmDeleteId(null);
    }
  }

  async function changeStatus(id: string, status: AppointmentStatus) {
    await setStatus(id, status);
    setEditingId(null);
  }

  const active = items?.filter((a) => a.status !== 'CANCELED') ?? [];
  const expected = active.filter((a) => a.status !== 'NO_SHOW').reduce((s, a) => s + a.priceCents, 0);

  return (
    <div className="flex flex-col gap-4">
      <Card className="px-2 pt-2 pb-3">
        {/* Mês (abre o calendário) + atalhos */}
        <div className="flex items-center justify-between gap-2 pl-2">
          <button
            onClick={() => setCalendarOpen(true)}
            className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-control px-2 font-semibold hover:bg-surface-muted"
            aria-label="Abrir calendário"
          >
            <CalendarDays className="size-5 text-brand" aria-hidden />
            <span className="whitespace-nowrap first-letter:uppercase">{formatMonthLabel(date)}</span>
            <ChevronDown className="size-4 text-muted" aria-hidden />
          </button>
          <div className="flex items-center gap-2">
            {date !== today && (
              <Chip onClick={() => setDate(today)} className="h-9 px-3">
                Hoje
              </Chip>
            )}
          </div>
        </div>

        {/* Faixa da semana */}
        <div className="mt-1 flex items-center">
          <button
            onClick={() => setDate(addDays(date, -7))}
            aria-label="Semana anterior"
            className="flex h-14 w-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-surface-muted"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="grid flex-1 grid-cols-7 gap-1">
            {week.map((d, i) => {
              const selected = d === date;
              const count = weekCounts[d] ?? 0;
              return (
                <button
                  key={d}
                  onClick={() => setDate(d)}
                  aria-pressed={selected}
                  aria-label={`${formatDayLabel(d, { weekday: 'long', day: 'numeric', month: 'long' })}${count ? `, ${count} agendamentos` : ''}`}
                  className={cx(
                    'relative flex h-14 flex-col items-center justify-center rounded-chip transition-colors',
                    selected ? 'bg-brand text-on-brand' : 'hover:bg-surface-muted',
                    !selected && d === today && 'text-brand ring-1 ring-brand',
                  )}
                >
                  <span className={cx('text-[11px] font-medium', !selected && 'text-muted', !selected && d === today && 'text-brand')}>
                    {WEEK_SHORT[i]}
                  </span>
                  <span className="text-base leading-tight font-bold">{Number(d.slice(8))}</span>
                  {count > 0 && <span className={cx('absolute bottom-1.5 size-1 rounded-full', selected ? 'bg-on-brand' : 'bg-brand')} />}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setDate(addDays(date, 7))}
            aria-label="Próxima semana"
            className="flex h-14 w-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-surface-muted"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>

        <p className="mt-2 text-center text-[13px] text-muted first-letter:uppercase">
          {formatDayLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}
          {distanceLabel && <span className="font-semibold text-ink"> · {distanceLabel}</span>}
        </p>

        <div className="mt-3 flex justify-center">
          <Button onClick={() => setCreating(true)} className="w-full max-w-xs">
            <Plus className="size-5" aria-hidden /> Agendar
          </Button>
        </div>
      </Card>

      <Sheet open={calendarOpen} onClose={() => setCalendarOpen(false)} title="Ir para data" style={brandStyle(tenant.brandColor)}>
        <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5">
          {[
            { label: 'Hoje', days: 0 },
            { label: 'Amanhã', days: 1 },
            { label: '+7 dias', days: 7 },
            { label: '+15 dias', days: 15 },
            { label: '+30 dias', days: 30 },
            { label: '+60 dias', days: 60 },
          ].map((q) => (
            <Chip key={q.label} selected={date === addDays(today, q.days)} onClick={() => goTo(addDays(today, q.days))} className="h-9 shrink-0 px-3.5">
              {q.label}
            </Chip>
          ))}
        </div>
        <MonthCalendar value={date} today={today} onChange={goTo} counts={monthCounts} onMonthChange={onMonthChange} />
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
          <span className="size-1.5 rounded-full bg-brand" /> dias com agendamentos
        </p>
      </Sheet>

      <NewAppointmentSheet
        open={creating}
        onClose={() => setCreating(false)}
        defaultDate={date < today ? today : date}
        onCreated={(d) => {
          if (d === date) refresh();
          else {
            setDate(d);
            setReloadKey((k) => k + 1);
          }
        }}
      />

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <p className="text-[13px] text-muted">Atendimentos</p>
          <p className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{active.length}</p>
        </Card>
        <Card>
          <p className="text-[13px] text-muted">Previsto</p>
          <p className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{formatPrice(expected)}</p>
        </Card>
      </div>

      <ErrorText>{error}</ErrorText>

      {items === null && Array.from({ length: 3 }, (_, i) => <div key={i} className="h-32 animate-pulse rounded-card bg-surface" />)}

      {items?.length === 0 && (
        <Card>
          <EmptyState icon={<CalendarX2 className="size-5" />} title="Nenhum agendamento">
            Compartilhe o link da sua página ou agende você mesmo.
          </EmptyState>
          <Button variant="secondary" onClick={() => setCreating(true)} className="mx-auto mb-2 flex">
            <Plus className="size-4" aria-hidden /> Agendar neste dia
          </Button>
        </Card>
      )}

      {items?.map((a) => {
        const open = a.status === 'SCHEDULED' || a.status === 'CONFIRMED';
        return (
          <Card key={a.id}>
            <div className={cx('flex items-start gap-4', a.status === 'CANCELED' && 'opacity-55')}>
              <div className="w-14 shrink-0">
                <p className="text-lg leading-tight font-bold">{formatTime(a.startsAt, tz)}</p>
                <p className="text-xs text-muted">até {formatTime(a.endsAt, tz)}</p>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-[17px] font-semibold">{a.customer.name}</p>
                  <span className="flex shrink-0 items-center gap-1">
                    {a.subscriptionId && (
                      <span className="rounded-tag bg-ink px-2 py-1 text-xs leading-none font-semibold text-surface" title="Coberto pelo plano mensal">
                        Plano
                      </span>
                    )}
                    <span className={cx('rounded-tag px-2 py-1 text-xs leading-none font-semibold', STATUS[a.status].className)}>
                      {STATUS[a.status].label}
                    </span>
                  </span>
                </div>
                <p className="mt-0.5 text-[13px] text-muted">
                  {a.service.name} · {a.barber.name}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  {a.customer.phone ? (
                    <a
                      href={`https://wa.me/55${a.customer.phone.replace(/^55/, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-w-0 items-center gap-1 text-[13px] font-medium whitespace-nowrap text-whatsapp"
                    >
                      <MessageCircle className="size-4" aria-hidden /> {formatPhone(a.customer.phone)}
                    </a>
                  ) : (
                    <span className="text-[13px] text-disabled">Sem telefone</span>
                  )}
                  <p className="shrink-0 font-bold tabular-nums">{formatPrice(a.priceCents)}</p>
                </div>
              </div>
            </div>
            {open ? (
              <div className={cx('mt-4 grid gap-2 border-t border-line pt-3 text-[13px] font-semibold', isOwner ? 'grid-cols-[1fr_1fr_1fr_auto]' : 'grid-cols-3')}>
                <ActionButton loading={pending === `${a.id}:COMPLETED`} disabled={!!pending?.startsWith(a.id)} onClick={() => setStatus(a.id, 'COMPLETED')} className="bg-success-soft text-success" icon={<Check className="size-4" />}>
                  Concluir
                </ActionButton>
                <ActionButton loading={pending === `${a.id}:NO_SHOW`} disabled={!!pending?.startsWith(a.id)} onClick={() => setStatus(a.id, 'NO_SHOW')} className="bg-surface-muted text-ink" icon={<UserX className="size-4" />}>
                  Faltou
                </ActionButton>
                <ActionButton loading={pending === `${a.id}:CANCELED`} disabled={!!pending?.startsWith(a.id)} onClick={() => setStatus(a.id, 'CANCELED')} className="bg-danger-soft text-danger" icon={<X className="size-4" />}>
                  Cancelar
                </ActionButton>
                {isOwner && (
                  <ActionButton
                    loading={pending === `${a.id}:DELETE`}
                    disabled={!!pending?.startsWith(a.id)}
                    onClick={() => remove(a.id)}
                    className={cx('text-danger', confirmDeleteId === a.id ? 'bg-danger-soft px-3' : 'w-10 bg-surface-muted')}
                    icon={<Trash2 className="size-4" />}
                    label={`Excluir agendamento de ${a.customer.name}`}
                  >
                    {confirmDeleteId === a.id ? 'Excluir?' : null}
                  </ActionButton>
                )}
                {confirmDeleteId === a.id && (
                  <p className="col-span-full text-xs font-normal text-muted">
                    Toque em <strong className="text-danger">Excluir?</strong> de novo para apagar. Diferente de cancelar, não fica registro.{' '}
                    <button onClick={() => setConfirmDeleteId(null)} className="font-semibold text-ink underline">
                      Manter
                    </button>
                  </p>
                )}
              </div>
            ) : editingId === a.id ? (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-[13px] text-muted">Alterar status de “{STATUS[a.status].label}” para:</p>
                <div className="grid grid-cols-2 gap-2 text-[13px] font-semibold sm:grid-cols-4">
                  <ActionButton loading={pending === `${a.id}:SCHEDULED`} disabled={!!pending?.startsWith(a.id)} onClick={() => changeStatus(a.id, 'SCHEDULED')} className="bg-brand-soft text-brand" icon={<RotateCcw className="size-4" />}>
                    Reabrir
                  </ActionButton>
                  {a.status !== 'COMPLETED' && (
                    <ActionButton loading={pending === `${a.id}:COMPLETED`} disabled={!!pending?.startsWith(a.id)} onClick={() => changeStatus(a.id, 'COMPLETED')} className="bg-success-soft text-success" icon={<Check className="size-4" />}>
                      Concluído
                    </ActionButton>
                  )}
                  {a.status !== 'NO_SHOW' && (
                    <ActionButton loading={pending === `${a.id}:NO_SHOW`} disabled={!!pending?.startsWith(a.id)} onClick={() => changeStatus(a.id, 'NO_SHOW')} className="bg-surface-muted text-ink" icon={<UserX className="size-4" />}>
                      Faltou
                    </ActionButton>
                  )}
                  {a.status !== 'CANCELED' && (
                    <ActionButton loading={pending === `${a.id}:CANCELED`} disabled={!!pending?.startsWith(a.id)} onClick={() => changeStatus(a.id, 'CANCELED')} className="bg-danger-soft text-danger" icon={<X className="size-4" />}>
                      Cancelado
                    </ActionButton>
                  )}
                  {isOwner && (
                    <ActionButton
                      loading={pending === `${a.id}:DELETE`}
                      disabled={!!pending?.startsWith(a.id)}
                      onClick={() => remove(a.id)}
                      className="bg-danger-soft text-danger"
                      icon={<Trash2 className="size-4" />}
                    >
                      {confirmDeleteId === a.id ? 'Confirmar' : 'Excluir'}
                    </ActionButton>
                  )}
                  <ActionButton
                    onClick={() => {
                      setEditingId(null);
                      setConfirmDeleteId(null);
                    }}
                    className="bg-surface-muted text-muted"
                    icon={null}
                  >
                    Fechar
                  </ActionButton>
                </div>
                {confirmDeleteId === a.id && (
                  <p className="mt-2 text-xs text-muted">
                    Toque em <strong className="text-danger">Confirmar</strong> para apagar de vez
                    {a.status === 'COMPLETED' ? `: os ${formatPrice(a.priceCents)} saem do caixa` : ''}.
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4 flex justify-end border-t border-line pt-3">
                <button
                  onClick={() => setEditingId(a.id)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-control px-3 text-[13px] font-semibold text-muted hover:bg-surface-muted hover:text-ink"
                >
                  <Pencil className="size-4" aria-hidden /> Editar status
                </button>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function ActionButton({
  onClick,
  className,
  icon,
  children,
  loading = false,
  disabled = false,
  label,
}: {
  onClick: () => void;
  className: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  /** Nome para leitor de tela quando o botão é só ícone */
  label?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex h-10 items-center justify-center gap-1.5 rounded-control transition-opacity active:opacity-70 disabled:cursor-not-allowed disabled:opacity-60',
        loading && 'cursor-wait',
        className,
      )}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}
