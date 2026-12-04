'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MailX } from 'lucide-react';
import { api, supportSession, tokenStore } from '@/lib/api';
import { slugify } from '@/lib/format';
import { AuthCard } from '@/components/auth-card';
import { Button, ErrorText, Input } from '@/components/ui';

type InviteState =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'invalid'; message: string }
  | { kind: 'ok'; token: string };

export default function RegisterPage() {
  const router = useRouter();
  const [invite, setInvite] = useState<InviteState>({ kind: 'loading' });
  const [form, setForm] = useState({ shopName: '', slug: '', name: '', email: '', password: '' });
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // O link de convite chega como /admin/cadastro?convite=TOKEN
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('convite');
    if (!token) {
      setInvite({ kind: 'missing' });
      return;
    }
    api<{ clientName: string | null }>(`/auth/invites/${encodeURIComponent(token)}`)
      .then(({ clientName }) => {
        if (clientName) setForm((f) => ({ ...f, shopName: clientName, slug: slugify(clientName) }));
        setInvite({ kind: 'ok', token });
      })
      .catch((e) => setInvite({ kind: 'invalid', message: e instanceof Error ? e.message : 'Convite inválido' }));
  }, []);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'shopName' && !slugEdited) next.slug = slugify(value);
      if (key === 'slug') next.slug = slugify(value);
      return next;
    });
    if (key === 'slug') setSlugEdited(true);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (invite.kind !== 'ok') return;
    setLoading(true);
    setError('');
    try {
      const { token } = await api<{ token: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...form, invite: invite.token }),
      });
      supportSession.clear();
      tokenStore.set(token);
      router.replace('/admin/servicos');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar');
      setLoading(false);
    }
  }

  const footer = (
    <>
      Já tem conta?{' '}
      <Link href="/admin/login" className="font-semibold text-ink underline underline-offset-2">
        Entrar
      </Link>
    </>
  );

  if (invite.kind === 'loading') {
    return (
      <AuthCard title="Cadastre sua barbearia" subtitle="Conferindo seu convite…" footer={footer}>
        <div className="flex flex-col gap-4" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-control bg-surface-muted" />
          ))}
        </div>
      </AuthCard>
    );
  }

  if (invite.kind !== 'ok') {
    return (
      <AuthCard
        title={invite.kind === 'missing' ? 'Cadastro por convite' : 'Convite indisponível'}
        subtitle={
          invite.kind === 'missing'
            ? 'Para cadastrar sua barbearia, use o link de convite que você recebeu.'
            : invite.message
        }
        footer={footer}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface-muted text-muted">
            <MailX className="size-6" aria-hidden />
          </span>
          <p className="text-sm text-muted">Ainda não recebeu? Fale com quem te indicou a plataforma para receber um novo link.</p>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Cadastre sua barbearia" subtitle="Em poucos minutos seus clientes já podem agendar" footer={footer}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Input label="Nome da barbearia" placeholder="Ex.: Barbearia do João" value={form.shopName} onChange={set('shopName')} required minLength={2} />
        <Input
          label="Endereço da sua página"
          hint={`Seus clientes vão agendar em /${form.slug || 'sua-barbearia'}`}
          value={form.slug}
          onChange={set('slug')}
          required
          minLength={3}
        />
        <Input label="Seu nome" value={form.name} onChange={set('name')} required minLength={2} autoComplete="name" />
        <Input label="E-mail" type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
        <Input label="Senha" type="password" hint="Mínimo de 6 caracteres" value={form.password} onChange={set('password')} required minLength={6} autoComplete="new-password" />
        <ErrorText>{error}</ErrorText>
        <Button disabled={loading} className="mt-2">
          {loading ? 'Criando…' : 'Criar conta'}
        </Button>
      </form>
    </AuthCard>
  );
}
