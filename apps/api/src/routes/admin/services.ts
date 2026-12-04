import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { requireOwner } from '../../lib/auth.js';
import { idParam } from '../../lib/validation.js';

const serviceSchema = z.object({
  name: z.string().trim().min(2).max(60),
  durationMin: z.number().int().min(5).max(480),
  priceCents: z.number().int().min(0),
  active: z.boolean().optional(),
});

export async function serviceRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireOwner);

  app.get('/', async (request) => {
    const services = await prisma.service.findMany({
      where: { tenantId: request.user.tenantId },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    return { services };
  });

  app.post('/', async (request, reply) => {
    const data = serviceSchema.parse(request.body);
    const service = await prisma.service.create({ data: { ...data, tenantId: request.user.tenantId } });
    return reply.status(201).send({ service });
  });

  app.put('/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const data = serviceSchema.partial().parse(request.body);
    const result = await prisma.service.updateMany({ where: { id, tenantId }, data });
    if (result.count === 0) throw new AppError(404, 'Serviço não encontrado');
    return { service: await prisma.service.findFirst({ where: { id, tenantId } }) };
  });

  // Exclui o serviço. Se já foi usado em agendamentos, bloqueia para preservar o histórico.
  app.delete('/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const service = await prisma.service.findFirst({ where: { id, tenantId } });
    if (!service) throw new AppError(404, 'Serviço não encontrado');
    const used = await prisma.appointment.count({ where: { tenantId, serviceId: id } });
    if (used > 0) {
      throw new AppError(409, 'Este serviço já tem agendamentos. Oculte-o para tirá-lo da página.');
    }
    await prisma.service.delete({ where: { id } });
    return { ok: true };
  });
}
