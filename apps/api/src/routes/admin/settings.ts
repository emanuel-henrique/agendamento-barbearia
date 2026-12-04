import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { requireOwner } from '../../lib/auth.js';
import { AppError } from '../../lib/errors.js';
import { deleteImage, imageUrl, saveTenantImage } from '../../lib/storage.js';

/** Intervalos permitidos entre os horários oferecidos ao cliente */
export const SLOT_STEPS = [5, 10, 15, 20, 30, 45, 60];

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
  slotStepMin: z
    .number()
    .int()
    .refine((v) => SLOT_STEPS.includes(v), 'Intervalo inválido')
    .optional(),
});

const select = { name: true, slug: true, phone: true, address: true, brandColor: true, slotStepMin: true, logoKey: true, bannerKey: true } as const;

/** Troca chaves internas por URLs públicas */
function present({ logoKey, bannerKey, ...rest }: { logoKey: string | null; bannerKey: string | null } & Record<string, unknown>) {
  return { ...rest, logoUrl: imageUrl(logoKey), bannerUrl: imageUrl(bannerKey) };
}

const kindParam = z.object({ kind: z.enum(['logo', 'banner']) });

async function currentKey(tenantId: string, kind: 'logo' | 'banner') {
  const t = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { logoKey: true, bannerKey: true } });
  return kind === 'logo' ? t.logoKey : t.bannerKey;
}

export async function settingsRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireOwner);

  app.get('/', async (request) => {
    const settings = await prisma.tenant.findUniqueOrThrow({ where: { id: request.user.tenantId }, select });
    return { settings: present(settings) };
  });

  app.put('/', async (request) => {
    const data = settingsSchema.parse(request.body);
    const settings = await prisma.tenant.update({
      where: { id: request.user.tenantId },
      data: { ...data, brandColor: data.brandColor.toUpperCase() },
      select,
    });
    return { settings: present(settings) };
  });

  // Envia logo ou banner (multipart, campo "file")
  app.post('/images/:kind', async (request) => {
    const { kind } = kindParam.parse(request.params);
    const { tenantId } = request.user;
    const file = await request.file();
    if (!file) throw new AppError(400, 'Envie um arquivo de imagem.');
    let buf: Buffer;
    try {
      buf = await file.toBuffer();
    } catch {
      throw new AppError(413, 'Imagem muito grande (máximo 4 MB).');
    }

    const before = await currentKey(tenantId, kind);
    const key = await saveTenantImage(tenantId, kind, buf);
    await prisma.tenant.update({ where: { id: tenantId }, data: kind === 'logo' ? { logoKey: key } : { bannerKey: key } });
    await deleteImage(before);
    return { url: imageUrl(key) };
  });

  app.delete('/images/:kind', async (request) => {
    const { kind } = kindParam.parse(request.params);
    const { tenantId } = request.user;
    const before = await currentKey(tenantId, kind);
    await prisma.tenant.update({ where: { id: tenantId }, data: kind === 'logo' ? { logoKey: null } : { bannerKey: null } });
    await deleteImage(before);
    return { ok: true };
  });
}
