'use client';

import { useEffect, useState } from 'react';
import { Receipt } from 'lucide-react';
import { api } from '@/lib/api';
import { formatPrice, ymd } from '@/lib/format';
import { Card, EmptyState, ErrorText, Input, initials } from '@/components/ui';
import { useMe } from '../admin-context';

interface Summary {
  totalCents: number;
  servicesCents: number;
  plansCents: number;
  plansCount: number;
  count: number;
  byBarber: { barberId: string; name: string; totalCents: number; count: number }[];
}

export default function CaixaPage() {
  const { tenant } = useMe();
  const today = ymd(new Date(), tenant.timezone);
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!from || !to) return;
    setError('');
    api<Summary>(`/admin/reports/summary?from=${from}&to=${to}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [from, to]);

  const max = Math.max(1, ...(data?.byBarber.map((b) => b.totalCents) ?? []));

  return (
    <div className="flex flex-col gap-4">
      <Card className="grid grid-cols-1 gap-3 p-4 min-[360px]:grid-cols-2 sm:p-5">
        <Input label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </Card>

      <ErrorText>{error}</ErrorText>

      {data && (
        <>
          <div className="rounded-card bg-brand p-5 text-on-brand">
            <p className="text-[13px] opacity-85">Faturamento no período</p>
            <p className="mt-1 truncate text-[28px] leading-tight font-bold tabular-nums sm:text-[32px]">{formatPrice(data.totalCents)}</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-current/20 pt-3 text-[13px]">
              <span>
                <span className="opacity-85">Atendimentos concluídos </span>
                <strong className="tabular-nums">{formatPrice(data.servicesCents)}</strong>
              </span>
              <span>
                <span className="opacity-85">Mensalidades de planos ({data.plansCount}) </span>
                <strong className="tabular-nums">{formatPrice(data.plansCents)}</strong>
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Card>
              <p className="text-[13px] text-muted">Atendimentos</p>
              <p className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{data.count}</p>
            </Card>
            <Card>
              <p className="text-[13px] text-muted">Ticket médio</p>
              <p className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">{formatPrice(data.count ? Math.round(data.servicesCents / data.count) : 0)}</p>
            </Card>
          </div>

          <Card className="p-5">
            <h2 className="mb-2 text-lg font-semibold">Por barbeiro</h2>
            {data.byBarber.length === 0 ? (
              <EmptyState icon={<Receipt className="size-5" />} title="Nada por aqui">
                Nenhum atendimento concluído no período.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {data.byBarber.map((b) => (
                  <li key={b.barberId} className="py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-chip bg-surface-muted text-xs font-bold">
                        {initials(b.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{b.name}</p>
                        <p className="text-[13px] text-muted">{b.count} {b.count === 1 ? 'atendimento' : 'atendimentos'}</p>
                      </div>
                      <p className="font-bold">{formatPrice(b.totalCents)}</p>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${(b.totalCents / max) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
