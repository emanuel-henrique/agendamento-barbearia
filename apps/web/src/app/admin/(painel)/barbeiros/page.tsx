'use client';

import { useEffect, useState } from 'react';
import { CalendarOff, Check, Clock, Copy, Pencil, Plus, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { api } from '@/lib/api';
import { minutesToTime, timeToMinutes } from '@/lib/format';
import type { Barber, TimeOff } from '@/lib/types';
import { Button, Card, ErrorText, Spinner, cx, initials, inputClass } from '@/components/ui';
import { Bone } from '@/components/skeleton';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function BarbersPage() {
  const [barbers, setBarbers] = useState<Barber[] | null>(null);
  const [name, setName] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');
  // Ação em andamento ("create", "toggle:<id>", "rename:<id>", "remove:<id>")
  const [busy, setBusy] = useState<string | null>(null);

  const load = () =>
    api<{ barbers: Barber[] }>('/admin/barbers')
      .then((r) => setBarbers(r.barbers))
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy('create');
    try {
      await api('/admin/barbers', { method: 'POST', body: JSON.stringify({ name }) });
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setBusy(null);
    }
  }

  async function toggle(b: Barber) {
    setBusy(`toggle:${b.id}`);
    try {
      await api(`/admin/barbers/${b.id}`, { method: 'PUT', body: JSON.stringify({ active: !b.active }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar');
    } finally {
      setBusy(null);
    }
  }

  function startEdit(b: Barber) {
    setEditId(b.id);
    setEditName(b.name);
    setConfirmId(null);
  }

  async function rename(e: React.FormEvent, b: Barber) {
    e.preventDefault();
    setError('');
    setBusy(`rename:${b.id}`);
    try {
      await api(`/admin/barbers/${b.id}`, { method: 'PUT', body: JSON.stringify({ name: editName }) });
      setEditId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setBusy(null);
    }
  }

  async function remove(b: Barber) {
    setError('');
    setBusy(`remove:${b.id}`);
    try {
      await api(`/admin/barbers/${b.id}`, { method: 'DELETE' });
      setConfirmId(null);
      if (openId === b.id) setOpenId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir');
      setConfirmId(null);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <form onSubmit={create} className="flex flex-col gap-1">
          <span className="text-[13px] font-medium">Novo barbeiro</span>
          <div className="flex gap-2">
            <input
              className={inputClass}
              placeholder="Nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              aria-label="Nome do barbeiro"
            />
            <Button aria-label="Adicionar barbeiro" className="w-12 shrink-0 px-0" loading={busy === 'create'}>
              <Plus className="size-5" />
            </Button>
          </div>
        </form>
      </Card>

      <ErrorText>{error}</ErrorText>

      {barbers === null && !error &&
        [0, 1].map((i) => (
          <div key={i} role="status" aria-label="Carregando" className="rounded-card bg-surface p-5 border border-line">
            <div className="flex items-center gap-3">
              <Bone className="size-12 shrink-0 rounded-chip" />
              <div className="flex flex-1 flex-col gap-2">
                <Bone className="h-4 w-1/3" />
                <Bone className="h-3 w-1/2" />
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[0, 1, 2, 3].map((j) => (
                <Bone key={j} className="h-10 rounded-control" />
              ))}
            </div>
          </div>
        ))}

      {barbers?.map((b) => (
        <Card key={b.id}>
          <div className={cx('flex items-center gap-3', !b.active && 'opacity-55')}>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-chip bg-surface-muted text-sm font-bold">
              {initials(b.name)}
            </span>
            {editId === b.id ? (
              <form onSubmit={(e) => rename(e, b)} className="flex min-w-0 flex-1 gap-2">
                <input
                  className={inputClass}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  minLength={2}
                  autoFocus
                  aria-label="Nome do barbeiro"
                />
                <Button aria-label="Salvar nome" className="w-12 shrink-0 px-0" loading={busy === `rename:${b.id}`}>
                  <Check className="size-5" />
                </Button>
                <Button type="button" variant="secondary" aria-label="Cancelar" className="h-12 w-12 shrink-0 px-0" onClick={() => setEditId(null)}>
                  <X className="size-5" />
                </Button>
              </form>
            ) : (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-semibold">{b.name}</p>
                <p className={cx('truncate text-[13px]', b.workingHours?.length ? 'text-muted' : 'text-warning')}>
                  {b.workingHours?.length ? summarize(b) : 'Sem expediente definido'}
                </p>
                {b.timeOffs?.[0] && (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-warning">
                    <CalendarOff className="size-3.5" aria-hidden /> Folga {formatRange(b.timeOffs[0])}
                    {b.timeOffs.length > 1 && ` +${b.timeOffs.length - 1}`}
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-10 gap-1.5 px-2" onClick={() => setOpenId(openId === b.id ? null : b.id)}>
              <Clock className="size-4" aria-hidden /> Horários
            </Button>
            <Button variant="secondary" className="h-10 gap-1.5 px-2" loading={busy === `toggle:${b.id}`} disabled={!!busy} onClick={() => toggle(b)}>
              {b.active ? <UserX className="size-4" aria-hidden /> : <UserCheck className="size-4" aria-hidden />}
              {b.active ? 'Desativar' : 'Ativar'}
            </Button>
            <Button variant="secondary" className="h-10 gap-1.5 px-2" onClick={() => startEdit(b)}>
              <Pencil className="size-4" aria-hidden /> Editar
            </Button>
            {confirmId === b.id ? (
              <Button variant="danger" className="h-10 gap-1.5 px-2" loading={busy === `remove:${b.id}`} disabled={!!busy} onClick={() => remove(b)}>
                <Trash2 className="size-4" aria-hidden /> Confirmar
              </Button>
            ) : (
              <Button variant="danger" className="h-10 gap-1.5 px-2" onClick={() => setConfirmId(b.id)}>
                <Trash2 className="size-4" aria-hidden /> Excluir
              </Button>
            )}
          </div>
          {openId === b.id && (
            <>
              <HoursEditor
                barber={b}
                onSaved={async () => {
                  setOpenId(null);
                  await load();
                }}
              />
              <TimeOffEditor barber={b} onChanged={load} />
            </>
          )}
        </Card>
      ))}
    </div>
  );
}

/** "Seg · Ter · Qua" e avisa se há pausa */
function summarize(b: Barber) {
  const hours = b.workingHours!;
  const days = [...new Set(hours.map((h) => h.weekday))].sort();
  const withBreak = days.some((d) => hours.filter((h) => h.weekday === d).length > 1);
  return days.map((d) => WEEKDAYS[d]).join(' · ') + (withBreak ? ' · com pausa' : '');
}

/** "24/12" ou "24/12 a 02/01" */
function formatRange(t: TimeOff) {
  const f = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return t.startDate === t.endDate ? f(t.startDate) : `${f(t.startDate)} a ${f(t.endDate)}`;
}

type Shift = { start: string; end: string };
type Day = { enabled: boolean; shifts: Shift[] };

const DEFAULT_SHIFTS: Shift[] = [{ start: '09:00', end: '19:00' }];

/** Problema de um dia (fim antes do início, turnos sobrepostos), ou null */
function dayProblem(day: Day) {
  if (!day.enabled) return null;
  const mins = day.shifts.map((s) => ({ s: timeToMinutes(s.start), e: timeToMinutes(s.end) })).sort((a, b) => a.s - b.s);
  if (mins.some((m) => Number.isNaN(m.s) || Number.isNaN(m.e))) return 'Preencha os horários';
  if (mins.some((m) => m.e <= m.s)) return 'O fim precisa ser depois do início';
  for (let i = 1; i < mins.length; i++) if (mins[i]!.s < mins[i - 1]!.e) return 'Turnos se sobrepõem';
  return null;
}

function HoursEditor({ barber, onSaved }: { barber: Barber; onSaved: () => void }) {
  const [days, setDays] = useState<Day[]>(() =>
    WEEKDAYS.map((_, weekday) => {
      const hs = (barber.workingHours ?? []).filter((x) => x.weekday === weekday).sort((a, b) => a.startMin - b.startMin);
      return hs.length
        ? { enabled: true, shifts: hs.map((h) => ({ start: minutesToTime(h.startMin), end: minutesToTime(h.endMin) })) }
        : { enabled: false, shifts: DEFAULT_SHIFTS };
    }),
  );
  const [copyFrom, setCopyFrom] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const setDay = (i: number, fn: (d: Day) => Day) => setDays((all) => all.map((d, j) => (i === j ? fn(d) : d)));
  const setShift = (i: number, k: number, patch: Partial<Shift>) =>
    setDay(i, (d) => ({ ...d, shifts: d.shifts.map((s, j) => (j === k ? { ...s, ...patch } : s)) }));

  /** Nova pausa: o último turno termina 1h antes e um novo começa depois dela */
  function addShift(i: number) {
    setDay(i, (d) => {
      const last = d.shifts[d.shifts.length - 1]!;
      const lastEnd = timeToMinutes(last.end);
      const lastStart = timeToMinutes(last.start);
      // Turno longo: divide ao meio com 1h de almoço; senão, acrescenta depois
      if (lastEnd - lastStart >= 4 * 60) {
        const mid = Math.round((lastStart + (lastEnd - lastStart) / 2) / 30) * 30;
        return {
          ...d,
          shifts: [...d.shifts.slice(0, -1), { start: last.start, end: minutesToTime(mid - 30) }, { start: minutesToTime(mid + 30), end: last.end }],
        };
      }
      const s = Math.min(lastEnd + 60, 23 * 60);
      return { ...d, shifts: [...d.shifts, { start: minutesToTime(s), end: minutesToTime(Math.min(s + 3 * 60, 24 * 60 - 1)) }] };
    });
  }

  function copyTo(targets: number[]) {
    if (copyFrom === null) return;
    const src = days[copyFrom]!;
    setDays((all) => all.map((d, j) => (targets.includes(j) ? { enabled: true, shifts: src.shifts.map((s) => ({ ...s })) } : d)));
    setCopyFrom(null);
  }

  const problems = days.map(dayProblem);
  const invalid = problems.some(Boolean);

  async function save() {
    if (invalid) return setError('Corrija os dias marcados em vermelho.');
    setSaving(true);
    setError('');
    try {
      const hours = days.flatMap((d, weekday) =>
        d.enabled ? d.shifts.map((s) => ({ weekday, startMin: timeToMinutes(s.start), endMin: timeToMinutes(s.end) })) : [],
      );
      await api(`/admin/barbers/${barber.id}/hours`, { method: 'PUT', body: JSON.stringify({ hours }) });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
      setSaving(false);
    }
  }

  const timeClass =
    'h-10 w-full min-w-0 rounded-control bg-surface-muted px-2 text-center text-sm tabular-nums outline-none focus:ring-1 focus:ring-brand max-sm:[&::-webkit-calendar-picker-indicator]:hidden';

  return (
    <div className="mt-4 flex flex-col gap-1 border-t border-line pt-4">
      <h3 className="mb-1 text-sm font-semibold">Expediente da semana</h3>
      <p className="mb-2 text-xs text-muted">Use “Pausa” para almoço ou para atender em dois turnos no mesmo dia.</p>
      {days.map((d, i) => (
        <div key={i} className={cx('rounded-control px-2 py-2', problems[i] && 'bg-danger-soft')}>
          <div className="flex min-h-10 items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={d.enabled}
              aria-label={`Atende ${WEEKDAYS[i]}`}
              onClick={() => setDay(i, (x) => ({ ...x, enabled: !x.enabled }))}
              className={cx('relative h-6 w-10 shrink-0 rounded-full transition-colors', d.enabled ? 'bg-brand' : 'bg-switch-off')}
            >
              <span className={cx('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', d.enabled ? 'left-[18px]' : 'left-0.5')} />
            </button>
            <span className="w-9 shrink-0 text-sm font-medium">{WEEKDAYS[i]}</span>
            {d.enabled ? (
              <div className="ml-auto flex items-center gap-1 text-xs font-semibold">
                {d.shifts.length < 4 && (
                  <button type="button" onClick={() => addShift(i)} className="inline-flex h-9 items-center gap-1 rounded-control px-2 text-brand hover:bg-brand-soft">
                    <Plus className="size-3.5" aria-hidden /> Pausa
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCopyFrom(copyFrom === i ? null : i)}
                  aria-expanded={copyFrom === i}
                  className={cx('inline-flex h-9 items-center gap-1 rounded-control px-2 text-muted hover:bg-surface-muted hover:text-ink', copyFrom === i && 'bg-surface-muted text-ink')}
                >
                  <Copy className="size-3.5" aria-hidden /> Copiar
                </button>
              </div>
            ) : (
              <span className="text-sm text-muted">Não atende</span>
            )}
          </div>

          {d.enabled && (
            <div className="mt-1.5 flex flex-col gap-1.5 pl-[88px] max-sm:pl-0">
              {d.shifts.map((sh, k) => (
                <div key={k} className="flex items-center gap-1.5">
                  <input type="time" step={300} value={sh.start} onChange={(e) => setShift(i, k, { start: e.target.value })} className={timeClass} aria-label={`Início do turno ${k + 1} de ${WEEKDAYS[i]}`} />
                  <span className="text-muted">–</span>
                  <input type="time" step={300} value={sh.end} onChange={(e) => setShift(i, k, { end: e.target.value })} className={timeClass} aria-label={`Fim do turno ${k + 1} de ${WEEKDAYS[i]}`} />
                  {d.shifts.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setDay(i, (x) => ({ ...x, shifts: x.shifts.filter((_, j) => j !== k) }))}
                      aria-label={`Remover turno ${k + 1} de ${WEEKDAYS[i]}`}
                      className="flex size-10 shrink-0 items-center justify-center rounded-control text-muted hover:bg-surface-muted hover:text-danger"
                    >
                      <X className="size-4" />
                    </button>
                  ) : (
                    <span className="size-10 shrink-0" aria-hidden />
                  )}
                </div>
              ))}
              {problems[i] && <p className="text-xs font-medium text-danger">{problems[i]}</p>}

              {copyFrom === i && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-control bg-surface-muted p-2 text-xs">
                  <span className="mr-1 text-muted">Copiar {WEEKDAYS[i]} para:</span>
                  <button type="button" onClick={() => copyTo([1, 2, 3, 4, 5].filter((x) => x !== i))} className="rounded-chip bg-surface px-2.5 py-1.5 font-semibold hover:bg-line">
                    Seg a Sex
                  </button>
                  <button type="button" onClick={() => copyTo([1, 2, 3, 4, 5, 6].filter((x) => x !== i))} className="rounded-chip bg-surface px-2.5 py-1.5 font-semibold hover:bg-line">
                    Seg a Sáb
                  </button>
                  <button type="button" onClick={() => copyTo(days.map((_, j) => j).filter((j) => j !== i && days[j]!.enabled))} className="rounded-chip bg-surface px-2.5 py-1.5 font-semibold hover:bg-line">
                    Dias ativos
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      <ErrorText>{error}</ErrorText>
      <Button onClick={save} loading={saving} disabled={invalid} className="mt-2">
        {saving ? 'Salvando…' : 'Salvar expediente'}
      </Button>
    </div>
  );
}

function TimeOffEditor({ barber, onChanged }: { barber: Barber; onChanged: () => Promise<unknown> | void }) {
  const today = new Date().toLocaleDateString('en-CA');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy('add');
    setError('');
    setNotice('');
    try {
      const r = await api<{ affectedAppointments: number }>(`/admin/barbers/${barber.id}/time-off`, {
        method: 'POST',
        body: JSON.stringify({ startDate: start, endDate: end < start ? start : end, reason }),
      });
      setReason('');
      if (r.affectedAppointments > 0) {
        setNotice(
          `Atenção: ${r.affectedAppointments} ${r.affectedAppointments === 1 ? 'cliente já está marcado' : 'clientes já estão marcados'} nesse período. Remarque ou cancele pela Agenda.`,
        );
      }
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setBusy(null);
    }
  }

  async function remove(t: TimeOff) {
    setBusy(t.id);
    setError('');
    try {
      await api(`/admin/barbers/time-off/${t.id}`, { method: 'DELETE' });
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4">
      <div>
        <h3 className="text-sm font-semibold">Folgas e férias</h3>
        <p className="text-xs text-muted">Nesses dias {barber.name} não aparece com horários livres.</p>
      </div>

      {barber.timeOffs && barber.timeOffs.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {barber.timeOffs.map((t) => (
            <li key={t.id} className="flex items-center gap-3 rounded-control bg-surface-muted px-3 py-2">
              <CalendarOff className="size-4 shrink-0 text-warning" aria-hidden />
              <span className="min-w-0 flex-1 text-sm">
                <strong className="tabular-nums">{formatRange(t)}</strong>
                {t.reason && <span className="text-muted"> · {t.reason}</span>}
              </span>
              <button
                type="button"
                onClick={() => remove(t)}
                disabled={!!busy}
                aria-label={`Remover folga ${formatRange(t)}`}
                className="flex size-9 shrink-0 items-center justify-center rounded-control text-muted hover:text-danger disabled:opacity-50"
              >
                {busy === t.id ? <Spinner /> : <Trash2 className="size-4" />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs font-medium">
            De
            <input type="date" min={today} value={start} onChange={(e) => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} className={cx(inputClass, 'px-1.5 text-center text-sm! tabular-nums max-sm:[&::-webkit-calendar-picker-indicator]:hidden')} required />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Até
            <input type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} className={cx(inputClass, 'px-1.5 text-center text-sm! tabular-nums max-sm:[&::-webkit-calendar-picker-indicator]:hidden')} required />
          </label>
        </div>
        <div className="flex gap-2">
          <input className={inputClass} placeholder="Motivo (opcional): feriado, férias…" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={80} aria-label="Motivo da folga" />
          <Button variant="secondary" loading={busy === 'add'} className="shrink-0">
            <Plus className="size-4" aria-hidden /> Folga
          </Button>
        </div>
      </form>
      {notice && <p className="rounded-control bg-warning-soft px-3 py-2 text-xs font-medium text-warning">{notice}</p>}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
