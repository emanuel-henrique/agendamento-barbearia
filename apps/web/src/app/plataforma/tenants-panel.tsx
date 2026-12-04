'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, Check as CheckIcon, Copy, ExternalLink, KeyRound, LifeBuoy, MessageCircle, PlayCircle, Search, Store, Wand2 } from 'lucide-react';
import { api, supportSession } from '@/lib/api';
import { formatPhone, formatPrice } from '@/lib/format';
import { Sheet } from '@/components/sheet';
import { Button, Card, Chip, EmptyState, ErrorText, Input, cx, initials, inputClass } from '@/components/ui';
import { Bone, SkeletonList } from '@/components/skeleton';
import { onColor } from '@/lib/brand';
import { INK_STYLE, formatDate, timeAgo, whatsappHref } from './util';

type StatusFilter = 'all' | 'active' | 'suspended';

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  brandColor: string;
  logoUrl: string | null;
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
    logoUrl: string | null;
    bannerUrl: string | null;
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

      {!data && !error && <SkeletonList rows={4} />}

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
                      className={cx('flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-chip text-sm font-bold', t.suspendedAt && 'opacity-50')}
                      style={{ background: t.brandColor, color: onColor(t.brandColor) }}
                    >
                      {t.logoUrl ? <img src={t.logoUrl} alt="" className="size-full object-cover" /> : initials(t.name)}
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
      {!detail && !error && (
        <div role="status" aria-label="Carregando" className="flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <Bone className="size-14 shrink-0 rounded-logo" />
            <div className="flex flex-1 flex-col gap-2">
              <Bone className="h-3.5 w-1/4" />
              <Bone className="h-3.5 w-2/5" />
              <Bone className="h-4 w-14 rounded-tag" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <Bone key={i} className="h-[52px] rounded-control" />
            ))}
          </div>
          <div className="flex flex-col gap-2.5">
            <Bone className="h-4 w-1/3" />
            {[0, 1, 2, 3].map((i) => (
              <Bone key={i} className={cx('h-3.5', i % 2 ? 'w-1/2' : 'w-2/3')} />
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <Bone className="h-4 w-1/4" />
            <Bone className="h-[62px] rounded-control" />
          </div>
          <div className="flex flex-col gap-2">
            <Bone className="h-4 w-1/5" />
            <Bone className="h-12 rounded-control" />
            <div className="grid grid-cols-2 gap-2">
              <Bone className="h-12 rounded-control" />
              <Bone className="h-12 rounded-control" />
            </div>
          </div>
        </div>
      )}
      {t && s && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-logo text-lg font-bold" style={{ background: t.brandColor, color: onColor(t.brandColor) }}>
              {t.logoUrl ? <img src={t.logoUrl} alt="" className="size-full object-cover" /> : initials(t.name)}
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
                <UserAccess key={u.id} user={u} onSaved={load} />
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
              <Button onClick={enterPanel} loading={busy} className="col-span-2">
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
                <Button variant="secondary" onClick={toggleSuspended} loading={busy}>
                  <PlayCircle className="size-4" aria-hidden /> Reativar
                </Button>
              ) : confirmSuspend ? (
                <Button variant="danger" onClick={toggleSuspended} loading={busy}>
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

type TenantUser = TenantDetail['tenant']['users'][number];

/** Senha temporária fácil de ditar: sem letras/números que se confundem (0/O, 1/l) */
function generatePassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

/** Cartão de uma pessoa da barbearia, com troca de e-mail de login e de senha */
function UserAccess({ user, onSaved }: { user: TenantUser; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState(user.email);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Depois de salvar, mostra o que mudou para você repassar ao cliente
  const [result, setResult] = useState<{ email: string; password: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  function open() {
    setEditing(true);
    setEmail(user.email);
    setPassword('');
    setError('');
    setResult(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const emailChanged = email.trim().toLowerCase() !== user.email;
    if (!emailChanged && !password) return setError('Altere o e-mail ou informe uma nova senha.');
    setSaving(true);
    setError('');
    try {
      const r = await api<{ email: string }>(`/platform/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...(emailChanged && { email }), ...(password && { password }) }),
      });
      setResult({ email: r.email, password: password || null });
      setEditing(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  async function copyAccess() {
    if (!result) return;
    const text = `Seu acesso ao painel:\nE-mail: ${result.email}${result.password ? `\nSenha: ${result.password}` : ''}\n${window.location.origin}/admin/login`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <li className="rounded-control bg-surface-muted px-3 py-2.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {user.name} <span className="text-xs font-normal text-muted">· {user.role === 'OWNER' ? 'dono' : 'barbeiro'}</span>
          </p>
          <p className="truncate text-[13px] text-muted">{user.email}</p>
          <p className="text-xs text-muted">Último acesso: {timeAgo(user.lastLoginAt)}</p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={open}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control bg-surface px-2.5 text-xs font-semibold hover:bg-line"
          >
            <KeyRound className="size-3.5" aria-hidden /> Alterar acesso
          </button>
        )}
      </div>

      {editing && (
        <form onSubmit={save} className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          <Input label="E-mail de login" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
          <div>
            <Input
              label="Nova senha"
              hint="Deixe em branco para manter a senha atual"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              autoComplete="new-password"
              className="font-mono"
            />
            <button
              type="button"
              onClick={() => setPassword(generatePassword())}
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-ink hover:underline"
            >
              <Wand2 className="size-3.5" aria-hidden /> Gerar senha
            </button>
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" className="h-10" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
            <Button loading={saving} className="h-10 text-sm">
              {saving ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        </form>
      )}

      {result && !editing && (
        <div className="mt-3 rounded-control border border-success/40 bg-success-soft px-3 py-2.5 text-[13px]">
          <p className="font-semibold text-success">Acesso atualizado. Envie os dados ao cliente:</p>
          <p className="mt-1 break-all">
            E-mail: <strong>{result.email}</strong>
          </p>
          {result.password && (
            <p className="break-all">
              Senha: <strong className="font-mono">{result.password}</strong>
            </p>
          )}
          <button type="button" onClick={copyAccess} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold hover:underline">
            {copied ? <CheckIcon className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copied ? 'Copiado!' : 'Copiar dados de acesso'}
          </button>
        </div>
      )}
    </li>
  );
}
