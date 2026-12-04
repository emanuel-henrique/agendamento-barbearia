import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { requireOwner } from '../../lib/auth.js';
import { isoDate } from '../../lib/validation.js';
import { parseDay } from '../../services/scheduling.js';

export async function reportRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireOwner);

  // Faturamento dos atendimentos concluídos no período
  app.get('/summary', async (request) => {
    const { tenantId } = request.user;
    const query = z.object({ from: isoDate, to: isoDate }).parse(request.query);
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });

    const range = {
      gte: parseDay(query.from, tenant.timezone).toJSDate(),
      lte: parseDay(query.to, tenant.timezone).endOf('day').toJSDate(),
    };
    const where = {
      tenantId,
      status: 'COMPLETED' as const,
      // Conta pela data em que o atendimento foi concluído
      completedAt: range,
    };

    const [grouped, barbers, plans] = await Promise.all([
      prisma.appointment.groupBy({
        by: ['barberId'],
        where,
        _sum: { priceCents: true },
        _count: { _all: true },
      }),
      prisma.barber.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      // Mensalidades de planos recebidas no período
      prisma.subscriptionPayment.aggregate({ where: { tenantId, paidAt: range }, _sum: { amountCents: true }, _count: { _all: true } }),
    ]);

    const names = new Map(barbers.map((b) => [b.id, b.name]));
    const byBarber = grouped
      .map((g) => ({
        barberId: g.barberId,
        name: names.get(g.barberId) ?? '—',
        totalCents: g._sum.priceCents ?? 0,
        count: g._count._all,
      }))
      .sort((a, b) => b.totalCents - a.totalCents);

    const servicesCents = byBarber.reduce((s, b) => s + b.totalCents, 0);
    const plansCents = plans._sum.amountCents ?? 0;
    return {
      totalCents: servicesCents + plansCents,
      servicesCents,
      plansCents,
      plansCount: plans._count._all,
      count: byBarber.reduce((s, b) => s + b.count, 0),
      byBarber,
    };
  });
}
