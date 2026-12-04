import { DateTime } from 'luxon';
import { AppointmentStatus, Prisma, type Tenant } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { computeSlots } from '../lib/availability.js';
import { PLAN_USAGE_STATUSES, cycleAt } from '../lib/plan-cycle.js';

/** Status que ocupam a agenda do barbeiro */
export const BLOCKING_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.SCHEDULED,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.COMPLETED,
];

/** Antecedência mínima para o cliente agendar pela página pública */
export const PUBLIC_MIN_LEAD_MIN = 30;
/** Até quantos dias à frente o cliente pode agendar pela página pública */
export const PUBLIC_MAX_DAYS_AHEAD = 90;

export function parseDay(date: string, timezone: string) {
  const day = DateTime.fromISO(date, { zone: timezone });
  if (!day.isValid) throw new AppError(400, 'Data inválida');
  return day.startOf('day');
}

export async function getAvailableSlots(params: {
  tenant: Tenant;
  barberId: string;
  durationMin: number;
  date: string;
  minLeadMin?: number;
}) {
  const { tenant, barberId, durationMin, minLeadMin = PUBLIC_MIN_LEAD_MIN } = params;
  const day = parseDay(params.date, tenant.timezone);

  const date = day.toISODate()!;
  const [hours, busy, timeOff] = await Promise.all([
    prisma.workingHour.findMany({
      where: { tenantId: tenant.id, barberId, weekday: day.weekday % 7 },
    }),
    prisma.appointment.findMany({
      where: {
        tenantId: tenant.id,
        barberId,
        status: { in: BLOCKING_STATUSES },
        startsAt: { lt: day.endOf('day').toJSDate() },
        endsAt: { gt: day.toJSDate() },
      },
      select: { startsAt: true, endsAt: true },
    }),
    // Folga cobrindo o dia (datas AAAA-MM-DD comparam bem como texto)
    prisma.barberTimeOff.findFirst({
      where: { tenantId: tenant.id, barberId, startDate: { lte: date }, endDate: { gte: date } },
      select: { id: true },
    }),
  ]);
  if (timeOff) return [];

  return computeSlots({
    day,
    hours,
    busy: busy.map((b) => ({ start: b.startsAt, end: b.endsAt })),
    durationMin,
    stepMin: tenant.slotStepMin,
    now: DateTime.now().setZone(tenant.timezone),
    minLeadMin,
  });
}

export function assertWithinPublicHorizon(day: DateTime, timezone: string) {
  const limit = DateTime.now().setZone(timezone).startOf('day').plus({ days: PUBLIC_MAX_DAYS_AHEAD });
  if (day > limit) throw new AppError(400, `Agendamentos com até ${PUBLIC_MAX_DAYS_AHEAD} dias de antecedência`);
}

export async function createAppointment(input: {
  tenant: Tenant;
  serviceId: string;
  barberId: string;
  startsAt: string;
  customerName: string;
  customerPhone?: string;
  notes?: string;
  /**
   * public: só horários livres do expediente, com antecedência mínima.
   * admin: o dono pode encaixar fora do expediente; só não pode sobrepor outro atendimento.
   */
  mode: 'public' | 'admin';
}) {
  const { tenant } = input;

  const [service, barber] = await Promise.all([
    prisma.service.findFirst({ where: { id: input.serviceId, tenantId: tenant.id, active: true } }),
    prisma.barber.findFirst({ where: { id: input.barberId, tenantId: tenant.id, active: true } }),
  ]);
  if (!service) throw new AppError(404, 'Serviço não encontrado');
  if (!barber) throw new AppError(404, 'Barbeiro não encontrado');

  const start = DateTime.fromISO(input.startsAt, { zone: tenant.timezone });
  if (!start.isValid) throw new AppError(400, 'Horário inválido');
  const end = start.plus({ minutes: service.durationMin });

  if (input.mode === 'public') {
    assertWithinPublicHorizon(start.startOf('day'), tenant.timezone);
    const slots = await getAvailableSlots({
      tenant,
      barberId: barber.id,
      durationMin: service.durationMin,
      date: start.toISODate()!,
    });
    if (!slots.some((s) => s.toMillis() === start.toMillis())) {
      throw new AppError(409, 'Horário indisponível. Escolha outro horário.');
    }
  }

  try {
    // Serializable + recontagem evita dois agendamentos no mesmo horário ao mesmo tempo
    return await prisma.$transaction(
      async (tx) => {
        const conflict = await tx.appointment.findFirst({
          where: {
            tenantId: tenant.id,
            barberId: barber.id,
            status: { in: BLOCKING_STATUSES },
            startsAt: { lt: end.toJSDate() },
            endsAt: { gt: start.toJSDate() },
          },
          select: { startsAt: true, endsAt: true },
        });
        if (conflict) {
          const fmt = (d: Date) => DateTime.fromJSDate(d).setZone(tenant.timezone).toFormat('HH:mm');
          throw new AppError(
            409,
            input.mode === 'admin'
              ? `${barber.name} já tem atendimento das ${fmt(conflict.startsAt)} às ${fmt(conflict.endsAt)}.`
              : 'Esse horário acabou de ser reservado. Escolha outro.',
          );
        }

        const customer = input.customerPhone
          ? await tx.customer.upsert({
              where: { tenantId_phone: { tenantId: tenant.id, phone: input.customerPhone } },
              update: { name: input.customerName },
              create: { tenantId: tenant.id, name: input.customerName, phone: input.customerPhone },
            })
          : await tx.customer.create({ data: { tenantId: tenant.id, name: input.customerName } });

        const coverage = await planCoverage(tx, tenant, customer.id, service.id, start);

        return tx.appointment.create({
          data: {
            tenantId: tenant.id,
            barberId: barber.id,
            serviceId: service.id,
            customerId: customer.id,
            startsAt: start.toJSDate(),
            endsAt: end.toJSDate(),
            ...(coverage ? { priceCents: 0, subscriptionId: coverage } : { priceCents: service.priceCents }),
            notes: input.notes,
          },
          include: { service: true, barber: true, customer: true },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2034') {
      throw new AppError(409, 'Esse horário acabou de ser reservado. Escolha outro.');
    }
    throw e;
  }
}

/**
 * Se o cliente tem plano ativo que cobre o serviço e ainda há cota no ciclo
 * do dia do atendimento, retorna o id da assinatura; senão, null (preço normal).
 */
async function planCoverage(
  tx: Prisma.TransactionClient,
  tenant: Tenant,
  customerId: string,
  serviceId: string,
  start: DateTime,
): Promise<string | null> {
  const sub = await tx.subscription.findFirst({
    where: {
      tenantId: tenant.id,
      customerId,
      status: 'ACTIVE',
      startedAt: { lte: start.toJSDate() },
      plan: { serviceIds: { has: serviceId } },
    },
    include: { plan: true },
    orderBy: { createdAt: 'desc' },
  });
  if (!sub) return null;
  if (sub.plan.cutsPerCycle == null) return sub.id;

  const cycle = cycleAt(sub.startedAt, start, tenant.timezone);
  const used = await tx.appointment.count({
    where: {
      subscriptionId: sub.id,
      status: { in: PLAN_USAGE_STATUSES },
      startsAt: { gte: cycle.start.toJSDate(), lt: cycle.end.toJSDate() },
    },
  });
  return used < sub.plan.cutsPerCycle ? sub.id : null;
}
