import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { DateTime } from 'luxon';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../lib/errors.js';
import { requireOwner } from '../../lib/auth.js';
import { idParam, isoDate } from '../../lib/validation.js';
import { PLAN_USAGE_STATUSES, cycleAt } from '../../lib/plan-cycle.js';
import { deleteCustomer, mergeCustomers, searchCustomersByName } from '../../services/customers.js';

const PAGE_SIZE = 30;

const phoneField = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.union([z.literal(''), z.string().min(10, 'Telefone inválido').max(13, 'Telefone inválido')]))
  .transform((v) => v || null);

const planSchema = z.object({
  name: z.string().trim().min(2).max(60),
  priceCents: z.number().int().min(0),
  cutsPerCycle: z.number().int().min(1).max(100).nullable(),
  serviceIds: z.array(z.string().min(1)).min(1, 'Escolha pelo menos um serviço'),
  active: z.boolean().optional(),
});

async function tenantOf(tenantId: string) {
  return prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
}

/** Situação da assinatura no ciclo atual: uso, cota e se a mensalidade foi paga */
async function subscriptionStatus(
  sub: Prisma.SubscriptionGetPayload<{ include: { plan: true } }>,
  timezone: string,
) {
  const now = DateTime.now().setZone(timezone);
  const cycle = cycleAt(sub.startedAt, now, timezone);
  const [used, payment] = await Promise.all([
    prisma.appointment.count({
      where: {
        subscriptionId: sub.id,
        status: { in: PLAN_USAGE_STATUSES },
        startsAt: { gte: cycle.start.toJSDate(), lt: cycle.end.toJSDate() },
      },
    }),
    prisma.subscriptionPayment.findFirst({
      where: { subscriptionId: sub.id, cycleStart: cycle.start.toJSDate() },
      orderBy: { paidAt: 'desc' },
    }),
  ]);
  return {
    id: sub.id,
    status: sub.status,
    startedAt: sub.startedAt,
    priceCents: sub.priceCents,
    plan: { id: sub.plan.id, name: sub.plan.name, cutsPerCycle: sub.plan.cutsPerCycle, serviceIds: sub.plan.serviceIds },
    cycle: { start: cycle.start.toISODate(), end: cycle.end.minus({ days: 1 }).toISODate() },
    used,
    remaining: sub.plan.cutsPerCycle == null ? null : Math.max(0, sub.plan.cutsPerCycle - used),
    paidThisCycle: payment ? { id: payment.id, amountCents: payment.amountCents, paidAt: payment.paidAt, method: payment.method } : null,
  };
}

export async function customerRoutes(app: FastifyInstance) {
  // Busca rápida por nome ou telefone (autocompletar do novo agendamento)
  app.get('/', async (request) => {
    const { tenantId } = request.user;
    const { q } = z.object({ q: z.string().trim().max(60).default('') }).parse(request.query);
    if (q.length < 2) return { customers: [] };

    const digits = q.replace(/\D/g, '');
    // Por telefone quando a busca é só número; senão por nome, sem diferenciar acentos
    if (digits.length >= 3 && digits.length === q.replace(/[\s()+-]/g, '').length) {
      const customers = await prisma.customer.findMany({
        where: { tenantId, deletedAt: null, phone: { contains: digits } },
        select: { id: true, name: true, phone: true },
        orderBy: { name: 'asc' },
        take: 8,
      });
      return { customers };
    }
    return { customers: await searchCustomersByName(tenantId, q, 8) };
  });

  // ---------- Daqui para baixo: só o dono ----------
  app.register(async (owner) => {
    owner.addHook('preHandler', requireOwner);

    // Lista de clientes com última visita e plano
    owner.get('/directory', async (request) => {
      const { tenantId } = request.user;
      const query = z
        .object({
          q: z.string().trim().max(60).default(''),
          filter: z.enum(['all', 'plan']).default('all'),
          page: z.coerce.number().int().min(1).default(1),
        })
        .parse(request.query);
      const digits = query.q.replace(/\D/g, '');

      const where: Prisma.CustomerWhereInput = {
        tenantId,
        deletedAt: null,
        ...(query.q && {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
          ],
        }),
        ...(query.filter === 'plan' && { subscriptions: { some: { status: { in: ['ACTIVE', 'PAUSED'] } } } }),
      };

      const [total, rows] = await Promise.all([
        prisma.customer.count({ where }),
        prisma.customer.findMany({
          where,
          orderBy: { name: 'asc' },
          skip: (query.page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
          select: {
            id: true,
            name: true,
            phone: true,
            appointments: {
              // Última visita = último atendimento concluído
              where: { status: 'COMPLETED' },
              orderBy: { startsAt: 'desc' },
              take: 1,
              select: { startsAt: true },
            },
            subscriptions: {
              where: { status: { in: ['ACTIVE', 'PAUSED'] } },
              take: 1,
              select: { status: true, plan: { select: { name: true } } },
            },
            _count: { select: { appointments: { where: { status: 'COMPLETED' } } } },
          },
        }),
      ]);

      return {
        total,
        pageSize: PAGE_SIZE,
        customers: rows.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          lastVisitAt: c.appointments[0]?.startsAt ?? null,
          visits: c._count.appointments,
          plan: c.subscriptions[0] ? { name: c.subscriptions[0].plan.name, status: c.subscriptions[0].status } : null,
        })),
      };
    });

    // Ficha do cliente: dados, plano e últimos atendimentos
    owner.get('/:id', async (request) => {
      const { tenantId } = request.user;
      const { id } = idParam.parse(request.params);
      const tenant = await tenantOf(tenantId);
      const customer = await prisma.customer.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!customer) throw new AppError(404, 'Cliente não encontrado');

      const [subscription, history, payments, stats] = await Promise.all([
        prisma.subscription.findFirst({
          where: { tenantId, customerId: id, status: { in: ['ACTIVE', 'PAUSED'] } },
          include: { plan: true },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.appointment.findMany({
          where: { tenantId, customerId: id },
          orderBy: { startsAt: 'desc' },
          take: 30,
          select: {
            id: true,
            startsAt: true,
            status: true,
            priceCents: true,
            subscriptionId: true,
            service: { select: { name: true } },
            barber: { select: { name: true } },
          },
        }),
        prisma.subscriptionPayment.findMany({
          where: { tenantId, subscription: { customerId: id } },
          orderBy: { paidAt: 'desc' },
          take: 12,
          select: { id: true, amountCents: true, paidAt: true, cycleStart: true, method: true },
        }),
        prisma.appointment.aggregate({
          where: { tenantId, customerId: id, status: 'COMPLETED' },
          _count: { _all: true },
          _sum: { priceCents: true },
        }),
      ]);
      // Agendamentos ainda por vir (somem se o cliente for excluído)
      const upcoming = await prisma.appointment.count({
        where: { tenantId, customerId: id, status: { in: ['SCHEDULED', 'CONFIRMED'] }, startsAt: { gte: new Date() } },
      });

      return {
        customer: { id: customer.id, name: customer.name, phone: customer.phone, createdAt: customer.createdAt },
        stats: { visits: stats._count._all, spentCents: stats._sum.priceCents ?? 0, upcoming },
        subscription: subscription ? await subscriptionStatus(subscription, tenant.timezone) : null,
        history,
        payments,
      };
    });

    // Cadastro manual (sem precisar de um agendamento)
    owner.post('/', async (request, reply) => {
      const { tenantId } = request.user;
      const data = z.object({ name: z.string().trim().min(2).max(80), phone: phoneField }).parse(request.body);
      if (data.phone) {
        const taken = await prisma.customer.findFirst({ where: { tenantId, phone: data.phone } });
        if (taken) throw new AppError(409, `Esse telefone já é do cliente ${taken.name}`);
      }
      const customer = await prisma.customer.create({ data: { ...data, tenantId } });
      return reply.status(201).send({ customer: { id: customer.id, name: customer.name, phone: customer.phone } });
    });

    owner.put('/:id', async (request) => {
      const { tenantId } = request.user;
      const { id } = idParam.parse(request.params);
      const data = z.object({ name: z.string().trim().min(2).max(80), phone: phoneField }).parse(request.body);
      const customer = await prisma.customer.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!customer) throw new AppError(404, 'Cliente não encontrado');
      if (data.phone && data.phone !== customer.phone) {
        const taken = await prisma.customer.findFirst({ where: { tenantId, phone: data.phone, id: { not: id } } });
        if (taken) throw new AppError(409, `Esse telefone já é do cliente ${taken.name}`);
      }
      // O plano é reconhecido pelo telefone quando o cliente agenda sozinho
      if (!data.phone && customer.phone) {
        const plan = await prisma.subscription.count({ where: { customerId: id, status: { in: ['ACTIVE', 'PAUSED'] } } });
        if (plan) throw new AppError(409, 'Cliente com plano precisa de WhatsApp: é por ele que o plano é reconhecido.');
      }
      await prisma.customer.update({ where: { id }, data });
      return { ok: true };
    });

    // Junta outro cadastro da mesma pessoa neste (histórico, plano e telefone vêm junto)
    owner.post('/:id/merge', async (request) => {
      const { tenantId } = request.user;
      const { id } = idParam.parse(request.params);
      const { fromId } = z.object({ fromId: z.string().min(1) }).parse(request.body);
      return mergeCustomers(tenantId, id, fromId);
    });

    owner.delete('/:id', async (request) => {
      const { tenantId } = request.user;
      const { id } = idParam.parse(request.params);
      return deleteCustomer(tenantId, id);
    });
  });
}

/** Planos mensais da barbearia */
export async function planRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireOwner);

  app.get('/', async (request) => {
    const { tenantId } = request.user;
    const plans = await prisma.plan.findMany({
      where: { tenantId },
      orderBy: [{ active: 'desc' }, { priceCents: 'asc' }],
      include: { _count: { select: { subscriptions: { where: { status: 'ACTIVE' } } } } },
    });
    return { plans: plans.map(({ _count, ...p }) => ({ ...p, activeSubscribers: _count.subscriptions })) };
  });

  async function checkServices(tenantId: string, ids: string[]) {
    const count = await prisma.service.count({ where: { tenantId, id: { in: ids } } });
    if (count !== new Set(ids).size) throw new AppError(400, 'Serviço inválido no plano');
  }

  app.post('/', async (request, reply) => {
    const { tenantId } = request.user;
    const data = planSchema.parse(request.body);
    await checkServices(tenantId, data.serviceIds);
    const plan = await prisma.plan.create({ data: { ...data, tenantId } });
    return reply.status(201).send({ plan });
  });

  app.put('/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const data = planSchema.partial().parse(request.body);
    if (data.serviceIds) await checkServices(tenantId, data.serviceIds);
    // Mudanças valem para os próximos agendamentos; a mensalidade de quem já assinou fica congelada
    const result = await prisma.plan.updateMany({ where: { id, tenantId }, data });
    if (result.count === 0) throw new AppError(404, 'Plano não encontrado');
    return { ok: true };
  });

  app.delete('/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const used = await prisma.subscription.count({ where: { tenantId, planId: id } });
    if (used > 0) throw new AppError(409, 'Este plano já teve assinantes. Desative-o para não oferecer mais.');
    const result = await prisma.plan.deleteMany({ where: { id, tenantId } });
    if (result.count === 0) throw new AppError(404, 'Plano não encontrado');
    return { ok: true };
  });
}

/** Assinaturas dos clientes e pagamentos das mensalidades */
export async function subscriptionRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireOwner);

  app.post('/', async (request, reply) => {
    const { tenantId } = request.user;
    const body = z.object({ customerId: z.string().min(1), planId: z.string().min(1), startedAt: isoDate }).parse(request.body);
    const tenant = await tenantOf(tenantId);

    const [customer, plan, current] = await Promise.all([
      prisma.customer.findFirst({ where: { id: body.customerId, tenantId, deletedAt: null } }),
      prisma.plan.findFirst({ where: { id: body.planId, tenantId, active: true } }),
      prisma.subscription.findFirst({ where: { tenantId, customerId: body.customerId, status: { in: ['ACTIVE', 'PAUSED'] } } }),
    ]);
    if (!customer) throw new AppError(404, 'Cliente não encontrado');
    if (!plan) throw new AppError(404, 'Plano não encontrado ou desativado');
    // O plano é reconhecido pelo telefone quando o cliente agenda sozinho
    if (!customer.phone) throw new AppError(400, 'Cadastre o WhatsApp do cliente antes de assinar um plano.');
    if (current) throw new AppError(409, 'Este cliente já tem um plano. Cancele o atual antes de trocar.');

    const startedAt = DateTime.fromISO(body.startedAt, { zone: tenant.timezone }).startOf('day');
    const subscription = await prisma.subscription.create({
      data: { tenantId, customerId: customer.id, planId: plan.id, priceCents: plan.priceCents, startedAt: startedAt.toJSDate() },
    });
    return reply.status(201).send({ subscription });
  });

  app.patch('/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const { status } = z.object({ status: z.enum(['ACTIVE', 'PAUSED', 'CANCELED']) }).parse(request.body);
    const sub = await prisma.subscription.findFirst({ where: { id, tenantId } });
    if (!sub) throw new AppError(404, 'Assinatura não encontrada');
    if (sub.status === 'CANCELED') throw new AppError(409, 'Assinatura cancelada não pode ser reativada. Assine de novo.');
    await prisma.subscription.update({
      where: { id },
      data: { status, canceledAt: status === 'CANCELED' ? new Date() : null },
    });
    return { ok: true };
  });

  // Registra a mensalidade do ciclo atual
  app.post('/:id/payments', async (request, reply) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const body = z
      .object({
        amountCents: z.number().int().min(0).optional(),
        method: z.enum(['pix', 'dinheiro', 'cartao']).optional(),
      })
      .parse(request.body ?? {});
    const tenant = await tenantOf(tenantId);
    const sub = await prisma.subscription.findFirst({ where: { id, tenantId, status: { not: 'CANCELED' } } });
    if (!sub) throw new AppError(404, 'Assinatura não encontrada');

    const cycle = cycleAt(sub.startedAt, DateTime.now().setZone(tenant.timezone), tenant.timezone);
    const already = await prisma.subscriptionPayment.findFirst({ where: { subscriptionId: id, cycleStart: cycle.start.toJSDate() } });
    if (already) throw new AppError(409, 'A mensalidade deste ciclo já foi registrada.');

    const payment = await prisma.subscriptionPayment.create({
      data: {
        tenantId,
        subscriptionId: id,
        cycleStart: cycle.start.toJSDate(),
        amountCents: body.amountCents ?? sub.priceCents,
        method: body.method ?? null,
      },
    });
    return reply.status(201).send({ payment });
  });

  app.delete('/payments/:id', async (request) => {
    const { tenantId } = request.user;
    const { id } = idParam.parse(request.params);
    const result = await prisma.subscriptionPayment.deleteMany({ where: { id, tenantId } });
    if (result.count === 0) throw new AppError(404, 'Pagamento não encontrado');
    return { ok: true };
  });
}
