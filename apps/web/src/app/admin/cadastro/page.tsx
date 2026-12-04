'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, tokenStore } from '@/lib/api';
import { slugify } from '@/lib/format';
import { AuthCard } from '@/components/auth-card';
import { Button, ErrorText, Input } from '@/components/ui';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ shopName: '', slug: '', name: '', email: '', password: '' });
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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
    setLoading(true);
    setError('');
    try {
      const { token } = await api<{ token: string }>('/auth/register', { method: 'POST', body: JSON.stringify(form) });
      tokenStore.set(token);
      router.replace('/admin/servicos');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar');
      setLoading(false);
    }
  }

  return (
    <AuthCard
      title="Cadastre sua barbearia"
      subtitle="Em poucos minutos seus clientes já podem agendar"
      footer={
        <>
          Já tem conta?{' '}
          <Link href="/admin/login" className="font-semibold text-ink underline underline-offset-2">
            Entrar
          </Link>
        </>
      }
    >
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
