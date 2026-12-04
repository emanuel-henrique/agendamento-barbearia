'use client';

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { api } from '@/lib/api';
import { brandStyle } from '@/lib/brand';
import type { ShopSettings } from '@/lib/types';
import { Button, Card, ErrorText, Field, Input, cx, initials, inputClass } from '@/components/ui';
import { useAdmin } from '../admin-context';

const PRESETS = ['#E11D48', '#1A1A1A', '#B45309', '#047857', '#1D4ED8', '#7C3AED'];

export default function AjustesPage() {
  const { updateTenant } = useAdmin();
  const [form, setForm] = useState<ShopSettings | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api<{ settings: ShopSettings }>('/admin/settings')
      .then((r) => setForm(r.settings))
      .catch((e) => setError(e.message));
  }, []);

  if (!form) return error ? <ErrorText>{error}</ErrorText> : <div className="h-96 animate-pulse rounded-card bg-surface" />;

  const set = <K extends keyof ShopSettings>(key: K, value: ShopSettings[K]) => {
    setSaved(false);
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };
  const validColor = /^#[0-9a-fA-F]{6}$/.test(form.brandColor);
  const publicUrl = typeof window !== 'undefined' ? `${window.location.origin}/${form.slug}` : `/${form.slug}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError('');
    try {
      const { settings } = await api<{ settings: ShopSettings }>('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ name: form.name, phone: form.phone ?? '', address: form.address ?? '', brandColor: form.brandColor }),
      });
      setForm(settings);
      updateTenant({ name: settings.name, brandColor: settings.brandColor });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <p className="text-[13px] font-medium">Link de agendamento</p>
        <p className="mt-0.5 text-xs text-muted">Envie para seus clientes ou coloque na bio do Instagram.</p>
        <div className="mt-2 flex gap-2">
          <input readOnly value={publicUrl} className={cx(inputClass, 'text-sm')} aria-label="Link de agendamento" />
          <Button type="button" variant="secondary" onClick={copyLink} aria-label="Copiar link" className="w-12 shrink-0 px-0">
            {copied ? <Check className="size-5 text-success" /> : <Copy className="size-5" />}
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <form onSubmit={save} className="flex flex-col gap-4">
          <Input label="Nome do estabelecimento" value={form.name} onChange={(e) => set('name', e.target.value)} required minLength={2} />

          <Field label="Cor principal da marca">
            <div className="flex gap-2">
              <input
                type="color"
                value={validColor ? form.brandColor : '#E11D48'}
                onChange={(e) => set('brandColor', e.target.value.toUpperCase())}
                className="h-12 w-14 shrink-0 cursor-pointer rounded-control border border-line bg-surface p-1"
                aria-label="Escolher cor"
              />
              <input
                className={cx(inputClass, 'uppercase')}
                value={form.brandColor}
                onChange={(e) => set('brandColor', e.target.value)}
                maxLength={7}
                aria-label="Código da cor"
              />
            </div>
          </Field>
          <div className="flex gap-2">
            {PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set('brandColor', c)}
                aria-label={`Usar cor ${c}`}
                style={{ background: c }}
                className={cx('size-8 rounded-full ring-offset-2 transition', form.brandColor.toUpperCase() === c && 'ring-2 ring-ink')}
              />
            ))}
          </div>

          <Input
            label="WhatsApp da barbearia"
            hint="Apenas dígitos, com DDD"
            type="tel"
            inputMode="tel"
            placeholder="11999999999"
            value={form.phone ?? ''}
            onChange={(e) => set('phone', e.target.value)}
          />
          <Input label="Endereço" placeholder="Rua, número, bairro" value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} />

          {/* Prévia do cabeçalho da página pública */}
          <div data-brand-scope style={brandStyle(form.brandColor)} className="overflow-hidden rounded-card border border-line">
            <div className="h-14 bg-brand" />
            <div className="-mt-4 flex items-center gap-3 rounded-t-sheet bg-surface px-4 py-3">
              <span className="flex size-12 items-center justify-center rounded-chip bg-brand text-sm font-bold text-on-brand">
                {initials(form.name || '?')}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{form.name || 'Sua barbearia'}</p>
                <p className="truncate text-xs text-muted">{form.address || 'Agendamento online'}</p>
              </div>
              <span className="ml-auto rounded-chip bg-brand-soft px-3 py-1.5 text-xs font-semibold">Prévia</span>
            </div>
          </div>

          <ErrorText>{error}</ErrorText>
          <Button disabled={saving || !validColor}>
            {saved ? <Check className="size-5" aria-hidden /> : null}
            {saving ? 'Salvando…' : saved ? 'Alterações salvas' : 'Salvar alterações'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
