'use client';

import { useCallback, useEffect, useState } from 'react';
import { Ban, Check, Copy, Link2, MessageCircle, Plus, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card, Chip, EmptyState, ErrorText, Field, Input, cx, inputClass } from '@/components/ui';
import { formatDate } from './util';

type InviteStatus = 'pending' | 'used' | 'expired' | 'revoked';
type Filter = InviteStatus | 'all';

interface Invite {
  id: string;
  clientName: string | null;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  status: InviteStatus;
  tenant: { id: string; name: string; slug: string } | null;
}

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'Pendentes' },
  { id: 'used', label: 'Usados' },
  { id: 'expired', label: 'Expirados' },
  { id: 'revoked', label: 'Revogados' },
  { id: 'all', label: 'Todos' },
];

const STATUS_TAG: Record<InviteStatus, { label: string; className: string }> = {
  pending: { label: 'Pendente', className: 'bg-warning-soft text-warning' },
  used: { label: 'Usado', className: 'bg-success-soft text-success' },
  expired: { label: 'Expirado', className: 'bg-surface-muted text-muted' },
  revoked: { label: 'Revogado', className: 'bg-danger-soft text-danger' },
};

const VALIDITY = [3, 7, 15, 30];

/** Link recém-gerado: só aparece uma vez (o servidor guarda apenas o hash) */
interface FreshLink {
  url: string;
  clientName: string | null;
  expiresAt: string;
}

function inviteUrl(token: string) {
  return `${window.location.origin}/admin/cadastro?convite=${encodeURIComponent(token)}`;
}

function inviteMessage(link: FreshLink) {
  const hello = link.clientName ? `Olá, ${link.clientName}!` : 'Olá!';
  return `${hello} Aqui está o seu link para cadastrar sua barbearia e começar a receber agendamentos online:\n\n${link.url}\n\nO link vale até ${formatDate(link.expiresAt)}.`;
}

export function InvitesPanel() {
  const [clientName, setClientName] = useState('');
  const [days, setDays] = useState(7);
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<FreshLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<Filter>('pending');
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<{ invites: Invite[] }>(`/platform/invites?status=${filter}`)
      .then((r) => setInvites(r.invites))
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar convites'));
  }, [filter]);

  useEffect(() => {
    setInvites(null);
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const r = await api<{ token: string; invite: { clientName: string | null; expiresAt: string } }>('/platform/invites', {
        method: 'POST',
        body: JSON.stringify({ clientName: clientName.trim() || undefined, expiresInDays: days }),
      });
      showFresh({ url: inviteUrl(r.token), clientName: r.invite.clientName, expiresAt: r.invite.expiresAt });
      setClientName('');
      if (filter === 'pending' || filter === 'all') load();
      else setFilter('pending');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar convite');
    } finally {
      setCreating(false);
    }
  }

  async function regenerate(inv: Invite) {
    setError('');
    try {
      const { token } = await api<{ token: string }>(`/platform/invites/${inv.id}/regenerate`, {
        method: 'POST',
        body: JSON.stringify({ expiresInDays: days }),
      });
      showFresh({
        url: inviteUrl(token),
        clientName: inv.clientName,
        expiresAt: new Date(Date.now() + days * 86_400_000).toISOString(),
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar novo link');
    }
  }

  async function revoke(id: string) {
    setError('');
    try {
      await api(`/platform/invites/${id}/revoke`, { method: 'POST' });
      setConfirmRevoke(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao revogar');
    }
  }

  function showFresh(link: FreshLink) {
    setFresh(link);
    setCopied(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function copy() {
    if (!fresh) return;
    await navigator.clipboard.writeText(fresh.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <form onSubmit={create} className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
            <Input
              label="Nome do cliente (opcional)"
              placeholder="Ex.: Barbearia do João"
              hint="Já vem preenchido no cadastro"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              maxLength={80}
            />
            <Field label="Validade" hint="Depois disso o link expira">
              <select value={days} onChange={(e) => setDays(Number(e.target.value))} className={inputClass}>
                {VALIDITY.map((d) => (
                  <option key={d} value={d}>
                    {d} dias
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Button disabled={creating}>
            <Plus className="size-5" aria-hidden />
            {creating ? 'Gerando…' : 'Gerar link de convite'}
          </Button>
        </form>
      </Card>

      {fresh && (
        <Card className="step-next border-brand p-5">
          <p className="flex items-center gap-2 font-semibold">
            <Link2 className="size-5" aria-hidden /> Link pronto{fresh.clientName ? ` para ${fresh.clientName}` : ''}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            Copie agora: por segurança ele não aparece de novo. Se perder, gere um novo link no convite abaixo.
          </p>
          <p className="mt-3 rounded-control bg-surface-muted px-3 py-2.5 font-mono text-[13px] break-all select-all">{fresh.url}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={copy}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? 'Copiado!' : 'Copiar link'}
            </Button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(inviteMessage(fresh))}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-control bg-[#128C4B] text-sm font-semibold text-white"
            >
              <MessageCircle className="size-4" aria-hidden /> Enviar no WhatsApp
            </a>
          </div>
        </Card>
      )}

      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0" role="group" aria-label="Filtrar convites">
        {FILTERS.map((f) => (
          <Chip key={f.id} selected={filter === f.id} onClick={() => setFilter(f.id)} className="h-9 shrink-0 px-4">
            {f.label}
          </Chip>
        ))}
      </div>

      <ErrorText>{error}</ErrorText>

      {invites === null && Array.from({ length: 3 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-card bg-surface" />)}

      {invites?.length === 0 && (
        <Card>
          <EmptyState icon={<Link2 className="size-5" />} title="Nenhum convite aqui">
            {filter === 'pending' ? 'Gere um link acima para cadastrar uma nova barbearia.' : 'Nada com essa situação.'}
          </EmptyState>
        </Card>
      )}

      {invites && invites.length > 0 && (
        <Card className="px-0 py-0">
          <ul className="divide-y divide-line">
            {invites.map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={cx('truncate font-semibold', !inv.clientName && 'text-muted')}>{inv.clientName ?? 'Sem nome'}</p>
                    <span className={cx('shrink-0 rounded-tag px-1.5 py-0.5 text-[11px] font-semibold', STATUS_TAG[inv.status].className)}>
                      {STATUS_TAG[inv.status].label}
                    </span>
                  </div>
                  <p className="truncate text-[13px] text-muted">
                    {inv.status === 'used' && inv.usedAt
                      ? `Virou ${inv.tenant ? `“${inv.tenant.name}”` : 'uma barbearia'} em ${formatDate(inv.usedAt)}`
                      : inv.status === 'revoked' && inv.revokedAt
                        ? `Revogado em ${formatDate(inv.revokedAt)}`
                        : `${inv.status === 'expired' ? 'Expirou' : 'Expira'} em ${formatDate(inv.expiresAt)} · criado em ${formatDate(inv.createdAt)}`}
                  </p>
                </div>
                {inv.status !== 'used' && (
                  <button
                    onClick={() => regenerate(inv)}
                    aria-label="Gerar novo link"
                    title="Gerar novo link"
                    className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface-muted text-ink hover:bg-line"
                  >
                    <RefreshCw className="size-4" />
                  </button>
                )}
                {inv.status === 'pending' &&
                  (confirmRevoke === inv.id ? (
                    <button
                      onClick={() => revoke(inv.id)}
                      className="flex h-10 shrink-0 items-center gap-1 rounded-control bg-danger-soft px-3 text-[13px] font-semibold text-danger"
                    >
                      <Ban className="size-4" aria-hidden /> Revogar?
                    </button>
                  ) : (
                    <button
                      onClick={() => setConfirmRevoke(inv.id)}
                      aria-label="Revogar convite"
                      title="Revogar convite"
                      className="flex size-10 shrink-0 items-center justify-center rounded-control bg-danger-soft text-danger"
                    >
                      <Ban className="size-4" />
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
