'use client';

import { useEffect, useState } from 'react';
import { Check, Clock, Pencil, Plus, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { api } from '@/lib/api';
import { minutesToTime, timeToMinutes } from '@/lib/format';
import type { Barber } from '@/lib/types';
import { Button, Card, ErrorText, cx, initials, inputClass } from '@/components/ui';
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
            <HoursEditor
              barber={b}
              onSaved={async () => {
                setOpenId(null);
                await load();
              }}
            />
          )}
        </Card>
      ))}
    </div>
  );
}

function summarize(b: Barber) {
  const days = [...new Set(b.workingHours!.map((h) => h.weekday))].sort();
  return days.map((d) => WEEKDAYS[d]).join(' · ');
}

type Row = { enabled: boolean; start: string; end: string };

function HoursEditor({ barber, onSaved }: { barber: Barber; onSaved: () => void }) {
  const [rows, setRows] = useState<Row[]>(() =>
    WEEKDAYS.map((_, weekday) => {
      const h = barber.workingHours?.find((x) => x.weekday === weekday);
      return h
        ? { enabled: true, start: minutesToTime(h.startMin), end: minutesToTime(h.endMin) }
        : { enabled: false, start: '09:00', end: '19:00' };
    }),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (i === j ? { ...row, ...patch } : row)));

  async function save() {
    setSaving(true);
    setError('');
    try {
      const hours = rows
        .map((r, weekday) => ({ ...r, weekday }))
        .filter((r) => r.enabled)
        .map((r) => ({ weekday: r.weekday, startMin: timeToMinutes(r.start), endMin: timeToMinutes(r.end) }));
      await api(`/admin/barbers/${barber.id}/hours`, { method: 'PUT', body: JSON.stringify({ hours }) });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
      setSaving(false);
    }
  }

  const timeClass =
    'h-10 min-w-0 flex-1 rounded-control bg-surface-muted px-2 text-center text-sm tabular-nums outline-none focus:ring-1 focus:ring-brand disabled:opacity-35 max-sm:[&::-webkit-calendar-picker-indicator]:hidden';

  return (
    <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={r.enabled}
            aria-label={`Atende ${WEEKDAYS[i]}`}
            onClick={() => update(i, { enabled: !r.enabled })}
            className={cx('relative h-6 w-10 shrink-0 rounded-full transition-colors', r.enabled ? 'bg-brand' : 'bg-switch-off')}
          >
            <span className={cx('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', r.enabled ? 'left-[18px]' : 'left-0.5')} />
          </button>
          <span className="w-9 text-sm font-medium">{WEEKDAYS[i]}</span>
          <input type="time" step={900} disabled={!r.enabled} value={r.start} onChange={(e) => update(i, { start: e.target.value })} className={timeClass} aria-label={`Início ${WEEKDAYS[i]}`} />
          <span className="text-muted">–</span>
          <input type="time" step={900} disabled={!r.enabled} value={r.end} onChange={(e) => update(i, { end: e.target.value })} className={timeClass} aria-label={`Fim ${WEEKDAYS[i]}`} />
        </div>
      ))}
      <ErrorText>{error}</ErrorText>
      <Button onClick={save} loading={saving} className="mt-2">
        {saving ? 'Salvando…' : 'Salvar horários'}
      </Button>
    </div>
  );
}
