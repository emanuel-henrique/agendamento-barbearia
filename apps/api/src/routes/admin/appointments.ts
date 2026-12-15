import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { DateTime } from 'luxon';
import { AppointmentStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { idParam, isoDate } from '../../lib/validation.js';
import { requireOwner } from '../../lib/auth.js';
import { BLOCKING_STATUSES, createAppointment, getAvailableSlots, parseDay } from '../../services/scheduling.js';

/** Barbeiro (não dono) só enxerga e agenda na própria agenda */
async function ownBarberId(request: FastifyRequest) {
  const { tenantId, role, sub } = request.user;
  if (role !== 'BARBER') return undefined;
  const own = await prisma.barber.findFirst({ where: { tenantId, userId: sub } });
  return own?.id ?? '__none__';
}

const createSchema = z.object({
  serviceId: z.string().min(1),
  barberId: z.string().min(1),
  startsAt: z.string().min(1),
  customer: z.object({
    // Cliente escolhido no autocompletar: o agendamento entra no cadastro dele
    id: z.string().min(1).optional(),
    name: z.string().trim().min(2).max(80),
    phone: z
      .string()
      .optional()
      .transform((v) => (v ? v.replace(/\D/g, '') : ''))
      .pipe(z.union([z.literal(''), z.string().min(10, 'Telefone inválido').max(13, 'Telefone inválido')])),
  }),
  notes: z.string().trim().max(300).optional(),
});

export async function appointmentRoutes(app: FastifyInstance) {
  // Agenda de um dia
  app.get('/', async (request) => {
    const { tenantId } = request.user;
    const query = z.object({ date: isoDate, barberId: z.string().optional() }).parse(request.query);
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const day = parseDay(query.date, tenant.timezone);
    const barberId = (await ownBarberId(request)) ?? query.barberId;

    const appointments = await prisma.appointment.findMany({
      where: {
        tenantId,
        barberId,
        startsAt: { gte: day.toJSDate(), lte: day.endOf('day').toJSDate() },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        service: { select: { id: true, name: true } },
        barber: { select: { id: true, name: true } },
      },
      orderBy: { startsAt: 'asc' },
    });
    return { appointments };
  });

  // Quantidade de atendimentos por dia (bolinhas do calendário)
  app.get('/calendar', async (request) => {
    const { tenantId } = request.user;
    const query = z.object({ from: isoDate, to: isoDate }).parse(request.query);
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const from = parseDay(query.from, tenant.timezone);
    const to = parseDay(query.to, tenant.timezone).endOf('day');
    if (to.diff(from, 'days').days > 62) throw new AppError(400, 'Período máximo de 62 dias');

    const rows = await prisma.appointment.findMany({
      where: {
        tenantId,
        barberId: await ownBarberId(request),
        status: { notIn: [AppointmentStatus.CANCELED] },
        startsAt: { gte: from.toJSDate(), lte: to.toJSDate() },
      },
      select: { startsAt: true },
    });

    const days: Record<string, number> = {};
    for (const { startsAt } of rows) {
      const key = DateTime.fromJSDate(startsAt).setZone(tenant.timezone).toISODate()!;
      days[key] = (days[key] ?? 0) + 1;
    }
    return { days };
  });

  // Serviços e barbeiros para o formulário de novo agendamento
  app.get('/options', async (request) => {
    const { tenantId } = request.user;
    const own = await ownBarberId(request);
    const [services, barbers] = await Promise.all([
      prisma.service.findMany({
        where: { tenantId, active: true },
        select: { id: true, name: true, durationMin: true, priceCents: true },
        orderBy: { name: 'asc' },
      }),
      prisma.barber.findMany({
        where: { tenantId, active: true, ...(own ? { id: own } : {}) },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { services, barbers };
  });

  // Horários livres no expediente (sem antecedência mínima, ao contrário da página pública)
  app.get('/availability', async (request) => {
    const { tenantId } = request.user;
    const query = z
      .object({ serviceId: z.string().min(1), barberId: z.string().min(1), date: isoDate })
      .parse(request.query);
    const [tenant, service] = await Promise.all([
      prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } }),
      prisma.service.findFirst({ where: { id: query.serviceId, tenantId } }),
    ]);
    if (!service) throw new AppError(404, 'Serviço não encontrado');

    const slots = await getAvailableSlots({
      tenant,
      barberId: query.barberId,
      durationMin: service.durationMin,
      date: query.date,
      minLeadMin: 0,
    });
    return { slots: slots.map((s) => s.toISO()) };
  });

  // Agendamento feito pelo dono (telefone, cliente de passagem, encaixe)
  app.post('/', async (request, reply) => {
    const { tenantId } = request.user;
    const body = createSchema.parse(request.body);
    const own = await ownBarberId(request);
    if (own && body.barberId !== own) throw new AppError(403, 'Você só pode agendar na sua própria agenda');

    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const appointment = await createAppointment({
      tenant,
      serviceId: body.serviceId,
      barberId: body.barberId,
      startsAt: body.startsAt,
      customer: { id: body.customer.id, name: body.customer.name, phone: body.customer.phone || undefined },
      notes: body.notes || undefined,
      mode: 'admin',
    });
    return reply.status(201).send({ appointment });
  });

  // Apaga um agendamento lançado por engano (some da agenda e, se concluído, do caixa). Só o dono.
  app.delete('/:id', { preHandler: requireOwner }, async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const result = await prisma.appointment.deleteMany({ where: { id, tenantId } });
    if (result.count === 0) throw new AppError(404, 'Agendamento não encontrado');
    return { ok: true };
  });

  app.patch('/:id/status', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const { status } = z.object({ status: z.enum(AppointmentStatus) }).parse(request.body);
    const own = await ownBarberId(request);

    const appointment = await prisma.appointment.findFirst({
      where: { id, tenantId, ...(own ? { barberId: own } : {}) },
      include: { barber: { select: { name: true } } },
    });
    if (!appointment) throw new AppError(404, 'Agendamento não encontrado');

    // Reabrir um cancelado/falta volta a ocupar a agenda: o horário pode ter sido preenchido
    const reoccupies = BLOCKING_STATUSES.includes(status) && !BLOCKING_STATUSES.includes(appointment.status);
    if (reoccupies) {
      const conflict = await prisma.appointment.findFirst({
        where: {
          tenantId,
          barberId: appointment.barberId,
          id: { not: id },
          status: { in: BLOCKING_STATUSES },
          startsAt: { lt: appointment.endsAt },
          endsAt: { gt: appointment.startsAt },
        },
        select: { startsAt: true, endsAt: true },
      });
      if (conflict) {
        const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
        const fmt = (d: Date) => DateTime.fromJSDate(d).setZone(tenant.timezone).toFormat('HH:mm');
        throw new AppError(
          409,
          `Não dá para reabrir: ${appointment.barber.name} já tem atendimento das ${fmt(conflict.startsAt)} às ${fmt(conflict.endsAt)}.`,
        );
      }
    }

    // Concluído entra no caixa na data em que foi concluído; ao sair de "concluído", sai do caixa
    const completedAt =
      status === AppointmentStatus.COMPLETED ? (appointment.status === AppointmentStatus.COMPLETED ? appointment.completedAt : new Date()) : null;
    await prisma.appointment.update({ where: { id }, data: { status, completedAt } });
    return { ok: true };
  });
}
