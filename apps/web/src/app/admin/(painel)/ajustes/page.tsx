'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ImagePlus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { brandStyle } from '@/lib/brand';
import { resizeImage } from '@/lib/image';
import { PhoneInput } from '@/components/phone-input';
import type { ShopSettings } from '@/lib/types';
import { Button, Card, Chip, ErrorText, Field, Input, Spinner, cx, initials, inputClass } from '@/components/ui';
import { minutesToTime } from '@/lib/format';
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
        body: JSON.stringify({
          name: form.name,
          phone: form.phone ?? '',
          address: form.address ?? '',
          brandColor: form.brandColor,
          slotStepMin: form.slotStepMin,
        }),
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
        <p className="text-[13px] font-medium">Logo e banner</p>
        <p className="mt-0.5 text-xs text-muted">Aparecem na sua página de agendamento. JPG, PNG ou WebP.</p>
        <div className="mt-3 flex flex-col gap-4 sm:flex-row">
          <ImageField
            kind="logo"
            label="Logo"
            hint="Quadrada, de preferência"
            url={form.logoUrl}
            onChange={(url) => {
              set('logoUrl', url);
              updateTenant({ logoUrl: url });
            }}
          />
          <ImageField
            kind="banner"
            label="Banner"
            hint="Horizontal, ideal 2400 × 800 ou maior"
            url={form.bannerUrl}
            onChange={(url) => set('bannerUrl', url)}
          />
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
          <div className="flex flex-wrap gap-2.5">
            {PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set('brandColor', c)}
                aria-label={`Usar cor ${c}`}
                style={{ background: c }}
                className={cx(
                  'size-8 shrink-0 rounded-full border border-line ring-offset-2 ring-offset-surface transition',
                  form.brandColor.toUpperCase() === c && 'ring-2 ring-ink',
                )}
              />
            ))}
          </div>

          <PhoneInput label="WhatsApp da barbearia" hint="Com DDD" value={form.phone ?? ''} onChange={(v) => set('phone', v)} />
          <Input label="Endereço" placeholder="Rua, número, bairro" value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} />

          <Field label="Intervalo entre horários" hint="De quanto em quanto tempo os horários aparecem para o cliente">
            <div className="flex flex-wrap gap-2">
              {SLOT_STEPS.map((m) => (
                <Chip key={m} selected={form.slotStepMin === m} onClick={() => set('slotStepMin', m)} className="h-10 px-3.5 tabular-nums">
                  {m < 60 ? `${m} min` : '1 hora'}
                </Chip>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              Ex.: começando às 09:00, o cliente vê{' '}
              <strong className="text-ink tabular-nums">
                {[0, 1, 2, 3].map((k) => minutesToTime(9 * 60 + k * form.slotStepMin)).join(', ')}…
              </strong>
            </p>
          </Field>

          {/* Prévia do cabeçalho da página pública */}
          <div data-brand-scope style={brandStyle(form.brandColor)} className="overflow-hidden rounded-card border border-line">
            <div className="relative h-20 bg-brand">
              {form.bannerUrl && <img src={form.bannerUrl} alt="" className="absolute inset-0 size-full object-cover" />}
            </div>
            <div className="relative -mt-4 flex items-center gap-3 rounded-t-sheet bg-surface px-4 py-3">
              <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-chip bg-brand text-sm font-bold text-on-brand">
                {form.logoUrl ? <img src={form.logoUrl} alt="" className="size-full object-cover" /> : initials(form.name || '?')}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{form.name || 'Sua barbearia'}</p>
                <p className="truncate text-xs text-muted">{form.address || 'Agendamento online'}</p>
              </div>
              <span className="ml-auto rounded-chip bg-brand-soft px-3 py-1.5 text-xs font-semibold">Prévia</span>
            </div>
          </div>

          <ErrorText>{error}</ErrorText>
          <Button disabled={!validColor} loading={saving}>
            {saved ? <Check className="size-5" aria-hidden /> : null}
            {saving ? 'Salvando…' : saved ? 'Alterações salvas' : 'Salvar alterações'}
          </Button>
        </form>
      </Card>
    </div>
  );
}

// Banner: largo o bastante para telas grandes e retina; fotos em pé são cortadas no centro (2:1)
const SLOT_STEPS = [10, 15, 20, 30, 45, 60];

const IMAGE_OPTIONS = {
  logo: { maxWidth: 768, maxHeight: 768 },
  banner: { maxWidth: 2560, minAspect: 2 },
} as const;

/** Envia/remove logo ou banner na hora (não depende do botão "Salvar alterações") */
function ImageField({
  kind,
  label,
  hint,
  url,
  onChange,
}: {
  kind: 'logo' | 'banner';
  label: string;
  hint: string;
  url: string | null;
  onChange: (url: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function upload(file: File) {
    setBusy(true);
    setError('');
    try {
      const blob = await resizeImage(file, IMAGE_OPTIONS[kind]);
      const body = new FormData();
      body.append('file', blob, `${kind}.${blob.type.split('/')[1] ?? 'webp'}`);
      const r = await api<{ url: string }>(`/admin/settings/images/${kind}`, { method: 'POST', body });
      onChange(r.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar imagem');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove() {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/settings/images/${kind}`, { method: 'DELETE' });
      onChange(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cx('flex min-w-0 flex-col gap-2', kind === 'banner' ? 'flex-1' : 'sm:w-40')}>
      <span className="text-[13px] font-medium">
        {label} <span className="font-normal text-muted">· {hint}</span>
      </span>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={url ? `Trocar ${label.toLowerCase()}` : `Enviar ${label.toLowerCase()}`}
        className={cx(
          'group relative flex items-center justify-center overflow-hidden rounded-card border-2 border-dashed border-line bg-surface-muted text-muted transition-colors hover:border-muted disabled:opacity-60',
          kind === 'logo' ? 'aspect-square w-28 sm:w-full' : 'aspect-[16/6] w-full',
        )}
      >
        {url ? (
          <img src={url} alt={label} className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs font-semibold">
            <ImagePlus className="size-6" aria-hidden />
            Enviar
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-surface/75 text-xs font-semibold text-ink">
            <Spinner /> Enviando…
          </span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
        }}
      />
      {url && (
        <div className="flex gap-3 text-xs font-semibold">
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="hover:underline">
            Trocar
          </button>
          <button type="button" onClick={remove} disabled={busy} className="inline-flex items-center gap-1 text-danger hover:underline">
            <Trash2 className="size-3.5" aria-hidden /> Remover
          </button>
        </div>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
