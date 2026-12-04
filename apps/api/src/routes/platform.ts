import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requirePlatform } from '../lib/auth.js';
import { idParam } from '../lib/validation.js';
import { hashInviteToken, newInviteToken } from '../lib/invite-token.js';
import { imageUrl } from '../lib/storage.js';

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);
/** Barbearia cadastrada há mais que isso e sem nenhum agendamento: "parada" */
const STALLED_AFTER_DAYS = 3;
const PAGE_SIZE = 20;

type InviteStatus = 'pending' | 'used' | 'expired' | 'revoked';

function inviteStatus(i: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date }): InviteStatus {
  if (i.usedAt) return 'used';
  if (i.revokedAt) return 'revoked';
  if (i.expiresAt < new Date()) return 'expired';
  return 'pending';
}

const pendingInviteWhere = (): Prisma.InviteWhereInput => ({
  usedAt: null,
  revokedAt: null,
  expiresAt: { gt: new Date() },
});

/** Rotas do dono da plataforma: enxergam todas as barbearias. */
export async function platformRoutes(app: FastifyInstance) {
  app.addHook('onRequest', requirePlatform);

  app.get('/overview', async () => {
    const since30 = daysAgo(30);
    const notCanceled = { notIn: [AppointmentStatus.CANCELED] };

    const [
      total,
      suspended,
      new7,
      new30,
      withServices,
      withHours,
      withAppointments,
      appointments30,
      revenue30,
      pendingInvites,
      expiringSoon,
      usedInvites30,
      stalledWhere,
    ] = await Promise.all([
      prisma.tenant.count(),
      prisma.tenant.count({ where: { suspendedAt: { not: null } } }),
      prisma.tenant.count({ where: { createdAt: { gte: daysAgo(7) } } }),
      prisma.tenant.count({ where: { createdAt: { gte: since30 } } }),
      prisma.tenant.count({ where: { suspendedAt: null, services: { some: { active: true } } } }),
      prisma.tenant.count({ where: { suspendedAt: null, workingHours: { some: {} } } }),
      prisma.tenant.count({ where: { suspendedAt: null, appointments: { some: {} } } }),
      prisma.appointment.count({ where: { createdAt: { gte: since30 }, status: notCanceled } }),
      prisma.appointment.aggregate({
        where: { status: AppointmentStatus.COMPLETED, completedAt: { gte: since30 } },
        _sum: { priceCents: true },
      }),
      prisma.invite.count({ where: pendingInviteWhere() }),
      prisma.invite.count({ where: { ...pendingInviteWhere(), expiresAt: { gt: new Date(), lte: new Date(Date.now() + 2 * DAY) } } }),
      prisma.invite.count({ where: { usedAt: { gte: since30 } } }),
      Promise.resolve<Prisma.TenantWhereInput>({
        suspendedAt: null,
        createdAt: { lte: daysAgo(STALLED_AFTER_DAYS) },
        appointments: { none: {} },
      }),
    ]);

    const [stalled, stalledCount, busiest] = await Promise.all([
      prisma.tenant.findMany({
        where: stalledWhere,
        select: { id: true, name: true, slug: true, phone: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
        take: 5,
      }),
      prisma.tenant.count({ where: stalledWhere }),
      prisma.appointment.groupBy({
        by: ['tenantId'],
        where: { createdAt: { gte: since30 }, status: notCanceled },
        _count: { _all: true },
        orderBy: { _count: { tenantId: 'desc' } },
        take: 5,
      }),
    ]);

    const busiestTenants = await prisma.tenant.findMany({
      where: { id: { in: busiest.map((b) => b.tenantId) } },
      select: { id: true, name: true, slug: true },
    });
    const byId = new Map(busiestTenants.map((t) => [t.id, t]));
    const active = total - suspended;
    const pct = (n: number) => (active ? Math.round((n / active) * 100) : 0);

    return {
      tenants: { total, active, suspended, newLast7Days: new7, newLast30Days: new30 },
      activity: { appointmentsLast30Days: appointments30, revenueLast30DaysCents: revenue30._sum.priceCents ?? 0 },
      activation: {
        active,
        withServices,
        withHours,
        withAppointments,
        servicesPct: pct(withServices),
        hoursPct: pct(withHours),
        appointmentsPct: pct(withAppointments),
        stalled,
        stalledCount,
      },
      invites: { pending: pendingInvites, expiringSoon, usedLast30Days: usedInvites30 },
      busiest: busiest
        .map((b) => ({ ...byId.get(b.tenantId)!, appointments: b._count._all }))
        .filter((b) => b.id),
    };
  });

  app.get('/tenants', async (request) => {
    const query = z
      .object({
        q: z.string().trim().max(80).optional(),
        status: z.enum(['all', 'active', 'suspended']).default('all'),
        page: z.coerce.number().int().min(1).default(1),
      })
      .parse(request.query);

    const where: Prisma.TenantWhereInput = {
      ...(query.status === 'active' && { suspendedAt: null }),
      ...(query.status === 'suspended' && { suspendedAt: { not: null } }),
      ...(query.q && {
        OR: [
          { name: { contains: query.q, mode: 'insensitive' } },
          { slug: { contains: query.q.toLowerCase() } },
          { phone: { contains: query.q.replace(/\D/g, '') || query.q } },
          { users: { some: { email: { contains: query.q, mode: 'insensitive' } } } },
        ],
      }),
    };

    const [total, rows] = await Promise.all([
      prisma.tenant.count({ where }),
      prisma.tenant.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          name: true,
          slug: true,
          phone: true,
          brandColor: true,
          logoKey: true,
          suspendedAt: true,
          createdAt: true,
          users: { select: { lastLoginAt: true } },
          _count: {
            select: {
              appointments: { where: { createdAt: { gte: daysAgo(30) }, status: { not: AppointmentStatus.CANCELED } } },
            },
          },
        },
      }),
    ]);

    return {
      total,
      page: query.page,
      pageSize: PAGE_SIZE,
      tenants: rows.map(({ users, _count, logoKey, ...t }) => ({
        ...t,
        logoUrl: imageUrl(logoKey),
        appointmentsLast30Days: _count.appointments,
        lastLoginAt: users.reduce<Date | null>((max, u) => (u.lastLoginAt && (!max || u.lastLoginAt > max) ? u.lastLoginAt : max), null),
      })),
    };
  });

  app.get('/tenants/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const since30 = daysAgo(30);
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        users: {
          select: { id: true, name: true, email: true, role: true, lastLoginAt: true },
          orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
        },
        invites: { select: { clientName: true, usedAt: true }, take: 1 },
      },
    });
    if (!tenant) throw new AppError(404, 'Barbearia não encontrada');

    const [services, barbers, barbersWithHours, appointmentsTotal, appointments30, revenue30, lastAppointment] =
      await Promise.all([
        prisma.service.count({ where: { tenantId: id, active: true } }),
        prisma.barber.count({ where: { tenantId: id, active: true } }),
        prisma.barber.count({ where: { tenantId: id, active: true, workingHours: { some: {} } } }),
        prisma.appointment.count({ where: { tenantId: id } }),
        prisma.appointment.count({ where: { tenantId: id, createdAt: { gte: since30 }, status: { not: AppointmentStatus.CANCELED } } }),
        prisma.appointment.aggregate({
          where: { tenantId: id, status: AppointmentStatus.COMPLETED, completedAt: { gte: since30 } },
          _sum: { priceCents: true },
        }),
        prisma.appointment.findFirst({ where: { tenantId: id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
      ]);

    return {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        phone: tenant.phone,
        address: tenant.address,
        brandColor: tenant.brandColor,
        logoUrl: imageUrl(tenant.logoKey),
        bannerUrl: imageUrl(tenant.bannerKey),
        suspendedAt: tenant.suspendedAt,
        platformNotes: tenant.platformNotes,
        createdAt: tenant.createdAt,
        users: tenant.users,
        invite: tenant.invites[0] ?? null,
      },
      stats: {
        services,
        barbers,
        barbersWithHours,
        appointmentsTotal,
        appointmentsLast30Days: appointments30,
        revenueLast30DaysCents: revenue30._sum.priceCents ?? 0,
        lastAppointmentAt: lastAppointment?.createdAt ?? null,
      },
    };
  });

  app.patch('/tenants/:id/status', async (request) => {
    const { id } = idParam.parse(request.params);
    const { suspended } = z.object({ suspended: z.boolean() }).parse(request.body);
    const result = await prisma.tenant.updateMany({ where: { id }, data: { suspendedAt: suspended ? new Date() : null } });
    if (result.count === 0) throw new AppError(404, 'Barbearia não encontrada');
    return { ok: true };
  });

  app.put('/tenants/:id/notes', async (request) => {
    const { id } = idParam.parse(request.params);
    const { notes } = z.object({ notes: z.string().max(2000) }).parse(request.body);
    const result = await prisma.tenant.updateMany({ where: { id }, data: { platformNotes: notes.trim() || null } });
    if (result.count === 0) throw new AppError(404, 'Barbearia não encontrada');
    return { ok: true };
  });

  // Acesso de suporte: token de dono da barbearia, curto e marcado com quem entrou
  app.post('/tenants/:id/access', async (request) => {
    const { id } = idParam.parse(request.params);
    const owner = await prisma.user.findFirst({ where: { tenantId: id, role: 'OWNER' }, orderBy: { createdAt: 'asc' } });
    if (!owner) throw new AppError(404, 'Esta barbearia não tem um dono cadastrado');
    request.log.info({ tenantId: id, platformUser: request.user.sub }, 'acesso de suporte ao painel');
    const token = app.jwt.sign(
      { sub: owner.id, tenantId: id, role: 'OWNER', assistedBy: request.user.sub },
      { expiresIn: '2h' },
    );
    return { token };
  });

  // Suporte: troca o e-mail de login e/ou define uma nova senha para um usuário de barbearia
  app.patch('/users/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const body = z
      .object({
        email: z.string().trim().toLowerCase().email('E-mail inválido').optional(),
        password: z.string().min(6, 'A senha precisa ter pelo menos 6 caracteres').max(100).optional(),
      })
      .refine((b) => b.email || b.password, 'Informe o novo e-mail ou a nova senha')
      .parse(request.body);

    const user = await prisma.user.findUnique({ where: { id } });
    // Contas da plataforma não são alteradas por aqui
    if (!user || user.role === 'PLATFORM') throw new AppError(404, 'Usuário não encontrado');

    if (body.email && body.email !== user.email) {
      const taken = await prisma.user.findUnique({ where: { email: body.email } });
      if (taken) throw new AppError(409, 'Esse e-mail já está em uso por outra conta');
    }

    await prisma.user.update({
      where: { id },
      data: {
        ...(body.email && { email: body.email }),
        ...(body.password && { passwordHash: await bcrypt.hash(body.password, 10) }),
      },
    });
    request.log.info({ userId: id, platformUser: request.user.sub, email: !!body.email, password: !!body.password }, 'acesso de usuário alterado pela plataforma');
    return { ok: true, email: body.email ?? user.email };
  });

  // ---------- Convites ----------

  app.get('/invites', async (request) => {
    const { status } = z
      .object({ status: z.enum(['all', 'pending', 'used', 'expired', 'revoked']).default('all') })
      .parse(request.query);
    const now = new Date();
    const where: Prisma.InviteWhereInput =
      status === 'pending'
        ? pendingInviteWhere()
        : status === 'used'
          ? { usedAt: { not: null } }
          : status === 'revoked'
            ? { usedAt: null, revokedAt: { not: null } }
            : status === 'expired'
              ? { usedAt: null, revokedAt: null, expiresAt: { lte: now } }
              : {};
    const invites = await prisma.invite.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { tenant: { select: { id: true, name: true, slug: true } } },
    });
    return {
      invites: invites.map(({ tokenHash: _hash, createdById: _by, tenantId: _t, ...i }) => ({ ...i, status: inviteStatus(i) })),
    };
  });

  const inviteBody = z.object({
    clientName: z.string().trim().max(80).optional(),
    expiresInDays: z.number().int().min(1).max(30).default(7),
  });

  app.post('/invites', async (request, reply) => {
    const body = inviteBody.parse(request.body);
    const token = newInviteToken();
    const invite = await prisma.invite.create({
      data: {
        tokenHash: hashInviteToken(token),
        clientName: body.clientName || null,
        expiresAt: new Date(Date.now() + body.expiresInDays * DAY),
        createdById: request.user.sub,
      },
    });
    return reply.status(201).send({ token, invite: { id: invite.id, clientName: invite.clientName, expiresAt: invite.expiresAt } });
  });

  // Gera um link novo (o anterior para de funcionar) e renova a validade
  app.post('/invites/:id/regenerate', async (request) => {
    const { id } = idParam.parse(request.params);
    const { expiresInDays } = inviteBody.pick({ expiresInDays: true }).parse(request.body ?? {});
    const invite = await prisma.invite.findUnique({ where: { id } });
    if (!invite) throw new AppError(404, 'Convite não encontrado');
    if (invite.usedAt) throw new AppError(409, 'Este convite já foi usado');
    const token = newInviteToken();
    await prisma.invite.update({
      where: { id },
      data: { tokenHash: hashInviteToken(token), revokedAt: null, expiresAt: new Date(Date.now() + expiresInDays * DAY) },
    });
    return { token };
  });

  app.post('/invites/:id/revoke', async (request) => {
    const { id } = idParam.parse(request.params);
    const result = await prisma.invite.updateMany({ where: { id, usedAt: null }, data: { revokedAt: new Date() } });
    if (result.count === 0) throw new AppError(404, 'Convite não encontrado ou já usado');
    return { ok: true };
  });
}
