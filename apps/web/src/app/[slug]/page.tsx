import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { API_URL } from '@/lib/api';
import type { PublicShop } from '@/lib/types';
import { BookingFlow } from './booking-flow';

type Props = { params: Promise<{ slug: string }> };

async function getShop(slug: string): Promise<PublicShop> {
  const res = await fetch(`${API_URL}/public/${encodeURIComponent(slug)}`, { cache: 'no-store' });
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error('Falha ao carregar barbearia');
  return res.json();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const shop = await getShop(slug);
  return { title: `Agendar | ${shop.name}` };
}

export default async function ShopPage({ params }: Props) {
  const { slug } = await params;
  const shop = await getShop(slug);
  return <BookingFlow shop={shop} />;
}
