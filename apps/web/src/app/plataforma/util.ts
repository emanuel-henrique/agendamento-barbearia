import type { CSSProperties } from 'react';

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** "hoje", "ontem", "há 5 dias", "há 2 meses" */
export function timeAgo(iso: string | null) {
  if (!iso) return 'nunca';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'hoje';
  if (days === 1) return 'ontem';
  if (days < 30) return `há ${days} dias`;
  const months = Math.floor(days / 30);
  return months === 1 ? 'há 1 mês' : `há ${months} meses`;
}

export function whatsappHref(phone: string) {
  return `https://wa.me/55${phone.replace(/\D/g, '').replace(/^55/, '')}`;
}

export type PlatformTab = 'visao-geral' | 'barbearias' | 'convites';

/** Cor "tinta" da plataforma para componentes em portal (Sheet), que ficam fora do [data-ink-scope] */
export const INK_STYLE = {
  '--brand-l': 'var(--text)',
  '--brand-d': 'var(--text)',
  '--on-brand-l': 'var(--surface)',
  '--on-brand-d': 'var(--surface)',
} as CSSProperties;
