import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { requireOwner } from '../../lib/auth.js';
import { idParam } from '../../lib/validation.js';
import { DateTime } from 'luxon';

/** Hoje (AAAA-MM-DD) no fuso da barbearia */
async function todayFor(tenantId: string) {
  const t = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { timezone: true } });
  return DateTime.now().setZone(t.timezone).toISODate()!;
}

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
        .refine((h) => h.startMin < h.endMin, 'O início do turno deve ser antes do fim'),
    )
    .max(50)
    .superRefine((hours, ctx) => {
      // Turnos do mesmo dia não podem se sobrepor
      const sorted = [...hours].sort((a, b) => a.weekday - b.weekday || a.startMin - b.startMin);
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1]!;
        const cur = sorted[i]!;
        if (prev.weekday === cur.weekday && cur.startMin < prev.endMin) {
          ctx.addIssue({ code: 'custom', message: `Turnos sobrepostos em ${WEEKDAY_NAMES[cur.weekday]}` });
          return;
        }
      }
    }),
});

const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');
const timeOffSchema = z
  .object({
    startDate: isoDate,
    endDate: isoDate,
    reason: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((v) => v || null),
  })
  .refine((t) => t.startDate <= t.endDate, 'A data final deve ser igual ou depois da inicial');

export async function barberRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireOwner);

  app.get('/', async (request) => {
    const barbers = await prisma.barber.findMany({
      where: { tenantId: request.user.tenantId },
      include: {
        workingHours: { orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] },
        // Só folgas que ainda não acabaram
        timeOffs: { where: { endDate: { gte: await todayFor(request.user.tenantId) } }, orderBy: { startDate: 'asc' } },
      },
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

  // Folgas em datas específicas
  app.post('/:id/time-off', async (request, reply) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const data = timeOffSchema.parse(request.body);
    const barber = await prisma.barber.findFirst({ where: { id, tenantId } });
    if (!barber) throw new AppError(404, 'Barbeiro não encontrado');
    if (data.endDate < (await todayFor(tenantId))) throw new AppError(400, 'Essa folga já passou');
    const timeOff = await prisma.barberTimeOff.create({ data: { ...data, tenantId, barberId: id } });
    // Avisa se já há clientes marcados nesses dias (a folga não cancela nada sozinha)
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { timezone: true } });
    const from = DateTime.fromISO(data.startDate, { zone: tenant.timezone }).startOf('day');
    const to = DateTime.fromISO(data.endDate, { zone: tenant.timezone }).endOf('day');
    const affected = await prisma.appointment.count({
      where: {
        tenantId,
        barberId: id,
        status: { in: ['SCHEDULED', 'CONFIRMED'] },
        startsAt: { gte: from.toJSDate(), lte: to.toJSDate() },
      },
    });
    return reply.status(201).send({ timeOff, affectedAppointments: affected });
  });

  app.delete('/time-off/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const result = await prisma.barberTimeOff.deleteMany({ where: { id, tenantId } });
    if (result.count === 0) throw new AppError(404, 'Folga não encontrada');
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
