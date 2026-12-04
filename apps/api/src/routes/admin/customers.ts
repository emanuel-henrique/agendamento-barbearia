import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';

export async function customerRoutes(app: FastifyInstance) {
  // Busca rápida por nome ou telefone (autocompletar do novo agendamento)
  app.get('/', async (request) => {
    const { tenantId } = request.user;
    const { q } = z.object({ q: z.string().trim().max(60).default('') }).parse(request.query);
    if (q.length < 2) return { customers: [] };

    const digits = q.replace(/\D/g, '');
    const customers = await prisma.customer.findMany({
      where: {
        tenantId,
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
        ],
      },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
      take: 8,
    });
    return { customers };
  });
}
