import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { requireOwner } from '../../lib/auth.js';
import { idParam } from '../../lib/validation.js';

const barberSchema = z.object({
  name: z.string().trim().min(2).max(60),
  active: z.boolean().optional(),
});

const hoursSchema = z.object({
  hours: z
    .array(
      z
        .object({
          weekday: z.number().int().min(0).max(6),
          startMin: z.number().int().min(0).max(1440),
          endMin: z.number().int().min(0).max(1440),
        })
        .refine((h) => h.startMin < h.endMin, 'Início deve ser antes do fim'),
    )
    .max(50),
});

export async function barberRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireOwner);

  app.get('/', async (request) => {
    const barbers = await prisma.barber.findMany({
      where: { tenantId: request.user.tenantId },
      include: { workingHours: { orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] } },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    return { barbers };
  });

  app.post('/', async (request, reply) => {
    const data = barberSchema.parse(request.body);
    const barber = await prisma.barber.create({ data: { ...data, tenantId: request.user.tenantId } });
    return reply.status(201).send({ barber });
  });

  app.put('/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const data = barberSchema.partial().parse(request.body);
    const result = await prisma.barber.updateMany({ where: { id, tenantId }, data });
    if (result.count === 0) throw new AppError(404, 'Barbeiro não encontrado');
    return { barber: await prisma.barber.findFirst({ where: { id, tenantId } }) };
  });

  // Exclui o barbeiro. Se já tem atendimentos, bloqueia para não apagar o histórico do caixa.
  app.delete('/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const barber = await prisma.barber.findFirst({ where: { id, tenantId } });
    if (!barber) throw new AppError(404, 'Barbeiro não encontrado');
    const used = await prisma.appointment.count({ where: { tenantId, barberId: id } });
    if (used > 0) {
      throw new AppError(409, 'Este barbeiro tem agendamentos no histórico. Desative-o para ocultá-lo da agenda.');
    }
    await prisma.barber.delete({ where: { id } });
    return { ok: true };
  });

  // Substitui todo o expediente semanal do barbeiro
  app.put('/:id/hours', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const { hours } = hoursSchema.parse(request.body);

    const barber = await prisma.barber.findFirst({ where: { id, tenantId } });
    if (!barber) throw new AppError(404, 'Barbeiro não encontrado');

    await prisma.$transaction([
      prisma.workingHour.deleteMany({ where: { tenantId, barberId: id } }),
      prisma.workingHour.createMany({ data: hours.map((h) => ({ ...h, tenantId, barberId: id })) }),
    ]);
    return { ok: true };
  });
}
