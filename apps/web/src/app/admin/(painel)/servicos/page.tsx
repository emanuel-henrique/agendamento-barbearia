'use client';

import { useEffect, useState } from 'react';
import { Check, Clock, Eye, EyeOff, Pencil, Plus, Scissors, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatPrice, parsePrice } from '@/lib/format';
import type { Service } from '@/lib/types';
import { Button, Card, EmptyState, ErrorText, Input, Spinner, cx } from '@/components/ui';

export default function ServicesPage() {
  const [services, setServices] = useState<Service[] | null>(null);
  const [name, setName] = useState('');
  const [duration, setDuration] = useState('30');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () =>
    api<{ services: Service[] }>('/admin/services')
      .then((r) => setServices(r.services))
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const priceCents = parsePrice(price);
    if (Number.isNaN(priceCents)) return setError('Preço inválido');
    setSaving(true);
    setError('');
    try {
      await api('/admin/services', {
        method: 'POST',
        body: JSON.stringify({ name, durationMin: Number(duration), priceCents }),
      });
      setName('');
      setPrice('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(s: Service) {
    setBusy(`toggle:${s.id}`);
    try {
      await api(`/admin/services/${s.id}`, { method: 'PUT', body: JSON.stringify({ active: !s.active }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar');
    } finally {
      setBusy(null);
    }
  }

  async function remove(s: Service) {
    setError('');
    setBusy(`remove:${s.id}`);
    try {
      await api(`/admin/services/${s.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir');
    } finally {
      setConfirmId(null);
      setBusy(null);
    }
  }

  const iconBtn = 'flex size-11 shrink-0 items-center justify-center rounded-control bg-surface-muted text-ink';

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <form onSubmit={create} className="flex flex-col gap-4">
          <Input label="Nome do serviço" placeholder="Ex.: Corte degradê" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Duração (min)" type="number" inputMode="numeric" min={5} step={5} value={duration} onChange={(e) => setDuration(e.target.value)} required />
            <Input label="Preço (R$)" inputMode="decimal" placeholder="40,00" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </div>
          <Button loading={saving}>
            <Plus className="size-5" aria-hidden />
            {saving ? 'Salvando…' : 'Adicionar serviço'}
          </Button>
        </form>
      </Card>

      <ErrorText>{error}</ErrorText>

      {services === null && !error && Array.from({ length: 3 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-card bg-surface" />)}

      {services && services.length > 0 && (
        <Card className="px-5 py-0">
          <ul className="divide-y divide-line">
            {services.map((s) =>
              editId === s.id ? (
                <li key={s.id} className="py-4">
                  <EditService
                    service={s}
                    onCancel={() => setEditId(null)}
                    onSaved={async () => {
                      setEditId(null);
                      await load();
                    }}
                  />
                </li>
              ) : (
              <li key={s.id} className="flex items-center gap-2 py-4">
                <div className={cx('min-w-0 flex-1', !s.active && 'opacity-55')}>
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[17px] font-semibold">{s.name}</p>
                    {!s.active && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-tag bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-surface">
                        <EyeOff className="size-3" aria-hidden /> Oculto
                      </span>
                    )}
                  </div>
                  <p className="mt-1 inline-flex items-center gap-1 text-[13px] text-muted">
                    <Clock className="size-3.5" aria-hidden /> {s.durationMin} min
                  </p>
                  <p className="mt-1.5 text-[17px] font-bold">{formatPrice(s.priceCents)}</p>
                </div>
                <button
                  onClick={() => {
                    setEditId(s.id);
                    setConfirmId(null);
                  }}
                  aria-label={`Editar ${s.name}`}
                  className={iconBtn}
                >
                  <Pencil className="size-5" />
                </button>
                <button
                  onClick={() => toggle(s)}
                  disabled={!!busy}
                  aria-busy={busy === `toggle:${s.id}` || undefined}
                  aria-label={s.active ? `Ocultar ${s.name}` : `Mostrar ${s.name}`}
                  className={cx(iconBtn, 'disabled:opacity-60')}
                >
                  {busy === `toggle:${s.id}` ? <Spinner className="size-5" /> : s.active ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
                </button>
                {confirmId === s.id ? (
                  <button
                    onClick={() => remove(s)}
                    disabled={!!busy}
                    aria-busy={busy === `remove:${s.id}` || undefined}
                    aria-label={`Confirmar exclusão de ${s.name}`}
                    className="flex h-11 shrink-0 items-center gap-1 rounded-control bg-danger-soft px-3 text-sm font-semibold text-danger disabled:opacity-60"
                  >
                    {busy === `remove:${s.id}` ? <Spinner /> : <Trash2 className="size-4" aria-hidden />} Excluir?
                  </button>
                ) : (
                  <button
                    onClick={() => setConfirmId(s.id)}
                    aria-label={`Excluir ${s.name}`}
                    className={cx(iconBtn, 'bg-danger-soft text-danger')}
                  >
                    <Trash2 className="size-5" />
                  </button>
                )}
              </li>
              ),
            )}
          </ul>
        </Card>
      )}

      {services?.length === 0 && (
        <Card>
          <EmptyState icon={<Scissors className="size-5" />} title="Nenhum serviço ainda">
            Cadastre o primeiro serviço acima para começar a receber agendamentos.
          </EmptyState>
        </Card>
      )}
    </div>
  );
}

function EditService({ service, onCancel, onSaved }: { service: Service; onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState(service.name);
  const [duration, setDuration] = useState(String(service.durationMin));
  const [price, setPrice] = useState((service.priceCents / 100).toFixed(2).replace('.', ','));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const priceCents = parsePrice(price);
    if (Number.isNaN(priceCents)) return setError('Preço inválido');
    setSaving(true);
    setError('');
    try {
      await api(`/admin/services/${service.id}`, {
        method: 'PUT',
        body: JSON.stringify({ name, durationMin: Number(duration), priceCents }),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <Input label="Nome do serviço" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} autoFocus />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Duração (min)" type="number" inputMode="numeric" min={5} step={5} value={duration} onChange={(e) => setDuration(e.target.value)} required />
        <Input label="Preço (R$)" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required />
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button loading={saving}>
          <Check className="size-5" aria-hidden />
          {saving ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}
