'use client';

import { useEffect, useState } from 'react';
import { Check, Search, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import { isFullName } from '@/lib/format';
import { PhoneInput } from '@/components/phone-input';
import { Field, Input, Spinner, cx, inputClass } from '@/components/ui';

export interface KnownCustomer {
  id: string;
  name: string;
  /** Dois últimos dígitos do WhatsApp cadastrado (null = cadastro sem telefone) */
  phoneEnd: string | null;
}

export interface CustomerIdentity {
  mode: 'new' | 'returning';
  name: string;
  phone: string;
  picked: KnownCustomer | null;
}

export const emptyIdentity: CustomerIdentity = { mode: 'new', name: '', phone: '', picked: null };

/** Quem agendou neste aparelho: na próxima vez já vem como "Já sou cliente" */
const storageKey = (slug: string) => `barbearia.cliente.${slug}`;

export function loadSavedIdentity(slug: string): CustomerIdentity | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(slug)) ?? 'null') as { customer: KnownCustomer; phone: string } | null;
    if (!saved?.customer?.id) return null;
    return { mode: 'returning', name: '', phone: saved.phone ?? '', picked: saved.customer };
  } catch {
    return null;
  }
}

export function saveIdentity(slug: string, customer: KnownCustomer, phone: string) {
  try {
    localStorage.setItem(storageKey(slug), JSON.stringify({ customer, phone }));
  } catch {}
}

export function forgetIdentity(slug: string) {
  try {
    localStorage.removeItem(storageKey(slug));
  } catch {}
}

/** Mensagem de erro do formulário, ou null se dá para enviar */
export function identityError(v: CustomerIdentity) {
  if (v.mode === 'returning' && !v.picked) return 'Escolha seu nome na lista ou marque "Primeira vez aqui".';
  if (v.mode === 'new' && !isFullName(v.name)) return 'Informe seu nome e sobrenome.';
  return null;
}

/**
 * Identificação do cliente na página pública. Quem já veio escolhe o próprio
 * cadastro (inclusive os feitos pelo dono no balcão, sem telefone), para o
 * histórico de visitas ficar num lugar só. Quem é novo informa o nome completo.
 */
export function CustomerFields({
  slug,
  value,
  onChange,
}: {
  slug: string;
  value: CustomerIdentity;
  onChange: (next: CustomerIdentity) => void;
}) {
  const set = (patch: Partial<CustomerIdentity>) => onChange({ ...value, ...patch });
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<KnownCustomer[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);

  const letters = query.replace(/[^\p{L}]/gu, '').length;

  useEffect(() => {
    if (value.mode !== 'returning' || value.picked || letters < 3) {
      setResults(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(() => {
      api<{ customers: KnownCustomer[] }>(`/public/${slug}/customers?q=${encodeURIComponent(query.trim())}`)
        .then((r) => !cancelled && setResults(r.customers))
        .catch(() => !cancelled && setResults([]))
        .finally(() => !cancelled && setSearching(false));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, letters, value.mode, value.picked, slug]);

  function switchMode(mode: CustomerIdentity['mode']) {
    if (mode === value.mode) return;
    // Leva o nome digitado de um modo para o outro
    if (mode === 'new') set({ mode, name: value.name || query, picked: null });
    else {
      setQuery(value.name);
      set({ mode, picked: null });
    }
  }

  function pick(c: KnownCustomer) {
    set({ picked: c, phone: '' });
  }

  function unpick() {
    forgetIdentity(slug);
    setQuery('');
    set({ picked: null, phone: '' });
  }

  const showNameError = nameTouched && value.mode === 'new' && value.name.trim() !== '' && !isFullName(value.name);

  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="Você já é cliente?" className="grid grid-cols-2 gap-1 rounded-control bg-surface-muted p-1">
        {(
          [
            ['new', 'Primeira vez aqui'],
            ['returning', 'Já sou cliente'],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={value.mode === mode}
            onClick={() => switchMode(mode)}
            className={cx(
              'h-10 rounded-[calc(var(--radius-control)-4px)] text-sm font-semibold transition-colors',
              value.mode === mode ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {value.mode === 'new' ? (
        <>
          <div className="flex flex-col gap-1">
            <Input
              label="Nome completo"
              hint="Nome e sobrenome, para a barbearia te achar nas próximas visitas"
              placeholder="Ex.: João da Silva"
              value={value.name}
              onChange={(e) => set({ name: e.target.value })}
              onBlur={() => setNameTouched(true)}
              required
              autoComplete="name"
              autoCapitalize="words"
              aria-invalid={showNameError || undefined}
            />
            {showNameError && <p className="text-xs text-danger">Digite também o sobrenome.</p>}
          </div>
          <PhoneInput
            label="WhatsApp"
            hint="Usado para confirmar seu horário e te reconhecer na próxima vez"
            value={value.phone}
            onChange={(phone) => set({ phone })}
            required
          />
        </>
      ) : value.picked ? (
        <>
          <div className="flex items-center gap-3 rounded-card border border-brand bg-brand-soft p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">
              <Check className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{value.picked.name}</p>
              <p className="text-xs text-muted">Seu histórico de visitas continua neste cadastro</p>
            </div>
            <button type="button" onClick={unpick} className="shrink-0 text-sm font-semibold text-brand">
              Não sou eu
            </button>
          </div>
          <PhoneInput
            label={value.picked.phoneEnd ? 'Confirme seu WhatsApp' : 'WhatsApp'}
            hint={
              value.picked.phoneEnd
                ? `O mesmo número do seu cadastro (termina em ${value.picked.phoneEnd})`
                : 'Vamos guardar no seu cadastro para te reconhecer na próxima vez'
            }
            value={value.phone}
            onChange={(phone) => set({ phone })}
            required
            autoFocus
          />
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <Field label="Busque seu nome" hint="Digite seu nome e toque nele na lista">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
              <input
                className={cx(inputClass, 'pl-10')}
                placeholder="Ex.: João Silva"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
                autoCapitalize="words"
                autoFocus
              />
              {searching && <Spinner className="absolute top-1/2 right-3 -translate-y-1/2 text-muted" />}
            </div>
          </Field>
          {letters > 0 && letters < 3 && <p className="text-xs text-muted">Digite pelo menos 3 letras.</p>}
          {results && results.length > 0 && (
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line" aria-label="Clientes encontrados">
              {results.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => pick(c)} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-surface-muted">
                    <UserRound className="size-4 shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                    {c.phoneEnd && <span className="shrink-0 text-xs text-muted tabular-nums">WhatsApp final {c.phoneEnd}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {results && results.length === 0 && !searching && (
            <p className="rounded-control bg-surface-muted px-3 py-3 text-sm text-muted">
              Não achamos esse nome.{' '}
              <button type="button" onClick={() => switchMode('new')} className="font-semibold text-ink underline underline-offset-2">
                Fazer primeiro cadastro
              </button>
            </p>
          )}
          {results && results.length > 0 && (
            <p className="text-xs text-muted">
              Não está na lista?{' '}
              <button type="button" onClick={() => switchMode('new')} className="font-semibold text-ink underline underline-offset-2">
                Sou novo aqui
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
