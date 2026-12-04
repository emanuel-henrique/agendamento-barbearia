import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { authenticate } from '../lib/auth.js';
import { hashInviteToken } from '../lib/invite-token.js';
import { imageUrl } from '../lib/storage.js';

// Slugs que colidiriam com rotas do front-end
const RESERVED_SLUGS = new Set(['admin', 'api', 'login', 'cadastro', 'public', 'auth', 'app', 'www', 'plataforma', 'platform']);

const registerSchema = z.object({
  invite: z.string().min(10, 'Convite inválido'),
  shopName: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use apenas letras minúsculas, números e hífen'),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(6).max(100),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

/** Convite ainda utilizável, ou erro explicando por que não */
async function findUsableInvite(token: string) {
  const invite = await prisma.invite.findUnique({ where: { tokenHash: hashInviteToken(token) } });
  if (!invite || invite.revokedAt) throw new AppError(404, 'Convite inválido. Peça um novo link.');
  if (invite.usedAt) throw new AppError(410, 'Este convite já foi usado. Entre com sua conta.');
  if (invite.expiresAt < new Date()) throw new AppError(410, 'Este convite expirou. Peça um novo link.');
  return invite;
}

export async function authRoutes(app: FastifyInstance) {
  // Cadastro só por convite: a página de cadastro valida o link antes de mostrar o formulário
  app.get('/invites/:token', async (request) => {
    const { token } = z.object({ token: z.string().min(10) }).parse(request.params);
    const invite = await findUsableInvite(token);
    return { clientName: invite.clientName, expiresAt: invite.expiresAt };
  });

  app.post('/register', async (request, reply) => {
    const data = registerSchema.parse(request.body);
    if (RESERVED_SLUGS.has(data.slug)) throw new AppError(409, 'Esse endereço não está disponível');
    const invite = await findUsableInvite(data.invite);

    const [slugTaken, emailTaken] = await Promise.all([
      prisma.tenant.findUnique({ where: { slug: data.slug } }),
      prisma.user.findUnique({ where: { email: data.email } }),
    ]);
    if (slugTaken) throw new AppError(409, 'Esse endereço já está em uso');
    if (emailTaken) throw new AppError(409, 'E-mail já cadastrado');

    const passwordHash = await bcrypt.hash(data.password, 10);
    const { tenant, user } = await prisma.$transaction(async (tx) => {
      // Marca o convite como usado só se ninguém usou ao mesmo tempo
      const claimed = await tx.invite.updateMany({
        where: { id: invite.id, usedAt: null, revokedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) throw new AppError(410, 'Este convite já foi usado. Entre com sua conta.');

      const tenant = await tx.tenant.create({ data: { name: data.shopName, slug: data.slug } });
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: data.name,
          email: data.email,
          passwordHash,
          role: 'OWNER',
          lastLoginAt: new Date(),
        },
      });
      // Na maioria das barbearias pequenas o dono também atende
      await tx.barber.create({ data: { tenantId: tenant.id, name: data.name, userId: user.id } });
      await tx.invite.update({ where: { id: invite.id }, data: { tenantId: tenant.id } });
      return { tenant, user };
    });

    const token = app.jwt.sign({ sub: user.id, tenantId: tenant.id, role: user.role });
    return reply.status(201).send({ token, role: user.role });
  });

  app.post('/login', async (request) => {
    const data = loginSchema.parse(request.body);
    const user = await prisma.user.findUnique({ where: { email: data.email }, include: { tenant: true } });
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
      throw new AppError(401, 'E-mail ou senha inválidos');
    }
    if (user.role !== 'PLATFORM') {
      if (!user.tenant) throw new AppError(401, 'E-mail ou senha inválidos');
      if (user.tenant.suspendedAt) throw new AppError(403, 'Esta barbearia está suspensa. Fale com o suporte.');
    }
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const token = app.jwt.sign({ sub: user.id, tenantId: user.tenantId ?? '', role: user.role });
    return { token, role: user.role };
  });

  app.get('/me', { onRequest: [authenticate] }, async (request) => {
    const { sub, role, tenantId, assistedBy } = request.user;
    const user = await prisma.user.findFirst({
      where: role === 'PLATFORM' ? { id: sub, role: 'PLATFORM' } : { id: sub, tenantId },
      include: { tenant: true },
    });
    if (!user) throw new AppError(401, 'Sessão inválida');
    return {
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      assisted: !!assistedBy,
      tenant: user.tenant
        ? {
            id: user.tenant.id,
            name: user.tenant.name,
            slug: user.tenant.slug,
            timezone: user.tenant.timezone,
            brandColor: user.tenant.brandColor,
            logoUrl: imageUrl(user.tenant.logoKey),
          }
        : null,
    };
  });
}
