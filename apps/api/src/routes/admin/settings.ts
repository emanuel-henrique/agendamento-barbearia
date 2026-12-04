import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { requireOwner } from '../../lib/auth.js';

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .pipe(z.string().max(13))
    .transform((v) => v || null),
  address: z
    .string()
    .trim()
    .max(160)
    .transform((v) => v || null),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida (use #RRGGBB)'),
});

const select = { name: true, slug: true, phone: true, address: true, brandColor: true } as const;

export async function settingsRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireOwner);

  app.get('/', async (request) => {
    const settings = await prisma.tenant.findUniqueOrThrow({ where: { id: request.user.tenantId }, select });
    return { settings };
  });

  app.put('/', async (request) => {
    const data = settingsSchema.parse(request.body);
    const settings = await prisma.tenant.update({
      where: { id: request.user.tenantId },
      data: { ...data, brandColor: data.brandColor.toUpperCase() },
      select,
    });
    return { settings };
  });
}
