import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { authenticate } from '../lib/auth.js';

// Slugs que colidiriam com rotas do front-end
const RESERVED_SLUGS = new Set(['admin', 'api', 'login', 'cadastro', 'public', 'auth', 'app', 'www']);

const registerSchema = z.object({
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

export async function authRoutes(app: FastifyInstance) {
  app.post('/register', async (request, reply) => {
    const data = registerSchema.parse(request.body);
    if (RESERVED_SLUGS.has(data.slug)) throw new AppError(409, 'Esse endereço não está disponível');

    const [slugTaken, emailTaken] = await Promise.all([
      prisma.tenant.findUnique({ where: { slug: data.slug } }),
      prisma.user.findUnique({ where: { email: data.email } }),
    ]);
    if (slugTaken) throw new AppError(409, 'Esse endereço já está em uso');
    if (emailTaken) throw new AppError(409, 'E-mail já cadastrado');

    const passwordHash = await bcrypt.hash(data.password, 10);
    const { tenant, user } = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({ data: { name: data.shopName, slug: data.slug } });
      const user = await tx.user.create({
        data: { tenantId: tenant.id, name: data.name, email: data.email, passwordHash, role: 'OWNER' },
      });
      // Na maioria das barbearias pequenas o dono também atende
      await tx.barber.create({ data: { tenantId: tenant.id, name: data.name, userId: user.id } });
      return { tenant, user };
    });

    const token = app.jwt.sign({ sub: user.id, tenantId: tenant.id, role: user.role });
    return reply.status(201).send({ token });
  });

  app.post('/login', async (request) => {
    const data = loginSchema.parse(request.body);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
      throw new AppError(401, 'E-mail ou senha inválidos');
    }
    const token = app.jwt.sign({ sub: user.id, tenantId: user.tenantId, role: user.role });
    return { token };
  });

  app.get('/me', { onRequest: [authenticate] }, async (request) => {
    const user = await prisma.user.findFirst({
      where: { id: request.user.sub, tenantId: request.user.tenantId },
      include: { tenant: true },
    });
    if (!user) throw new AppError(401, 'Sessão inválida');
    return {
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        slug: user.tenant.slug,
        timezone: user.tenant.timezone,
        brandColor: user.tenant.brandColor,
      },
    };
  });
}
