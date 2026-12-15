import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { isoDate, phone } from '../lib/validation.js';
import { imageUrl } from '../lib/storage.js';
import { DateTime } from 'luxon';
import {
  PUBLIC_MAX_DAYS_AHEAD,
  createAppointment,
  getAvailableSlots,
  parseDay,
} from '../services/scheduling.js';
import { searchCustomersByName } from '../services/customers.js';

const slugParam = z.object({ slug: z.string().min(1) });

async function findTenant(slug: string) {
  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  // Barbearia suspensa pela plataforma some da internet
  if (!tenant || tenant.suspendedAt) throw new AppError(404, 'Barbearia não encontrada');
  return tenant;
}

/** Rotas abertas, usadas pelo cliente final. O tenant vem do slug da URL. */
export async function publicRoutes(app: FastifyInstance) {
  app.get('/:slug', async (request) => {
    const { slug } = slugParam.parse(request.params);
    const tenant = await findTenant(slug);
    const [services, barbers] = await Promise.all([
      prisma.service.findMany({
        where: { tenantId: tenant.id, active: true },
        select: { id: true, name: true, durationMin: true, priceCents: true },
        orderBy: { name: 'asc' },
      }),
      prisma.barber.findMany({
        where: { tenantId: tenant.id, active: true },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return {
      name: tenant.name,
      slug: tenant.slug,
      phone: tenant.phone,
      address: tenant.address,
      timezone: tenant.timezone,
      brandColor: tenant.brandColor,
      logoUrl: imageUrl(tenant.logoKey),
      bannerUrl: imageUrl(tenant.bannerKey),
      maxDaysAhead: PUBLIC_MAX_DAYS_AHEAD,
      services,
      barbers,
    };
  });

  app.get('/:slug/availability', async (request) => {
    const { slug } = slugParam.parse(request.params);
    const query = z
      .object({ serviceId: z.string().min(1), barberId: z.string().min(1), date: isoDate })
      .parse(request.query);
    const tenant = await findTenant(slug);

    const service = await prisma.service.findFirst({
      where: { id: query.serviceId, tenantId: tenant.id, active: true },
    });
    if (!service) throw new AppError(404, 'Serviço não encontrado');

    const day = parseDay(query.date, tenant.timezone);
    if (day > DateTime.now().setZone(tenant.timezone).startOf('day').plus({ days: PUBLIC_MAX_DAYS_AHEAD })) {
      return { slots: [] };
    }

    const slots = await getAvailableSlots({
      tenant,
      barberId: query.barberId,
      durationMin: service.durationMin,
      date: query.date,
    });
    return { slots: slots.map((s) => s.toISO()) };
  });

  /**
   * "Já sou cliente": o cliente digita o nome e escolhe o próprio cadastro.
   * Só devolve nome e o final do WhatsApp (para diferenciar homônimos); o número
   * completo é confirmado no agendamento.
   */
  app.get('/:slug/customers', async (request) => {
    const { slug } = slugParam.parse(request.params);
    const { q } = z.object({ q: z.string().trim().max(60).default('') }).parse(request.query);
    if (q.replace(/[^\p{L}]/gu, '').length < 3) return { customers: [] };
    const tenant = await findTenant(slug);
    const rows = await searchCustomersByName(tenant.id, q, 6);
    return {
      customers: rows.map((c) => ({ id: c.id, name: c.name, phoneEnd: c.phone ? c.phone.slice(-2) : null })),
    };
  });

  app.post('/:slug/appointments', async (request, reply) => {
    const { slug } = slugParam.parse(request.params);
    const body = z
      .object({
        serviceId: z.string().min(1),
        barberId: z.string().min(1),
        startsAt: z.string().min(1),
        customer: z.object({
          // "Já sou cliente": cadastro escolhido na busca por nome
          id: z.string().min(1).optional(),
          name: z.string().trim().max(80).default(''),
          phone,
        }),
        notes: z.string().max(300).optional(),
      })
      .parse(request.body);
    const tenant = await findTenant(slug);

    const appointment = await createAppointment({
      tenant,
      serviceId: body.serviceId,
      barberId: body.barberId,
      startsAt: body.startsAt,
      customer: body.customer,
      notes: body.notes,
      mode: 'public',
    });

    return reply.status(201).send({
      id: appointment.id,
      startsAt: appointment.startsAt,
      service: appointment.service.name,
      barber: appointment.barber.name,
      priceCents: appointment.priceCents,
      // O aparelho guarda para a próxima vez já vir como "Já sou cliente"
      customer: {
        id: appointment.customer.id,
        name: appointment.customer.name,
        phoneEnd: appointment.customer.phone ? appointment.customer.phone.slice(-2) : null,
      },
    });
  });
}
