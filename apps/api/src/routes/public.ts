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

  app.post('/:slug/appointments', async (request, reply) => {
    const { slug } = slugParam.parse(request.params);
    const body = z
      .object({
        serviceId: z.string().min(1),
        barberId: z.string().min(1),
        startsAt: z.string().min(1),
        customer: z.object({ name: z.string().trim().min(2).max(80), phone }),
        notes: z.string().max(300).optional(),
      })
      .parse(request.body);
    const tenant = await findTenant(slug);

    const appointment = await createAppointment({
      tenant,
      serviceId: body.serviceId,
      barberId: body.barberId,
      startsAt: body.startsAt,
      customerName: body.customer.name,
      customerPhone: body.customer.phone,
      notes: body.notes,
      mode: 'public',
    });

    return reply.status(201).send({
      id: appointment.id,
      startsAt: appointment.startsAt,
      service: appointment.service.name,
      barber: appointment.barber.name,
      priceCents: appointment.priceCents,
    });
  });
}
