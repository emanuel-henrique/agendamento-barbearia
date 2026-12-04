'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, tokenStore } from '@/lib/api';
import { AuthCard } from '@/components/auth-card';
import { Button, ErrorText, Input } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { token } = await api<{ token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      tokenStore.set(token);
      router.replace('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar');
      setLoading(false);
    }
  }

  return (
    <AuthCard
      title="Painel da Barbearia"
      subtitle="Entre com sua conta para gerenciar sua agenda"
      footer={
        <>
          Ainda não tem conta?{' '}
          <Link href="/admin/cadastro" className="font-semibold text-ink underline underline-offset-2">
            Cadastre sua barbearia
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Input label="E-mail" type="email" placeholder="dono@barbearia.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <Input label="Senha" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        <ErrorText>{error}</ErrorText>
        <Button disabled={loading} className="mt-2">
          {loading ? 'Entrando…' : 'Entrar no Painel'}
        </Button>
      </form>
    </AuthCard>
  );
}
