import Fastify, { type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import { z, ZodError } from 'zod';
import { env } from './env.js';
import { AppError } from './lib/errors.js';
import { authRoutes } from './routes/auth.js';
import { publicRoutes } from './routes/public.js';
import { adminRoutes } from './routes/admin/index.js';
import { platformRoutes } from './routes/platform.js';
import { MAX_IMAGE_BYTES, readLocalImage, usingLocalStorage } from './lib/storage.js';

z.config(z.locales.pt());

export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(cors, {
    // Aceita a URL com ou sem barra no fim (erro comum ao configurar na Vercel)
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  app.register(jwt, { secret: env.JWT_SECRET, sign: { expiresIn: '7d' } });
  app.register(multipart, { limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0 } });

  app.setErrorHandler<FastifyError | ZodError | AppError>((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        message: error.issues[0]?.message ?? 'Dados inválidos',
        issues: z.flattenError(error),
      });
    }
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({ message: error.message });
    }
    if (error.statusCode && error.statusCode < 500) {
      return reply.status(error.statusCode).send({ message: error.message });
    }
    request.log.error(error);
    return reply.status(500).send({ message: 'Erro interno' });
  });

  app.get('/health', async () => ({ ok: true }));

  // Imagens salvas em disco (desenvolvimento sem S3/R2)
  if (usingLocalStorage) {
    app.get('/uploads/*', async (request, reply) => {
      const key = (request.params as { '*': string })['*'];
      const file = await readLocalImage(key);
      if (!file) return reply.status(404).send({ message: 'Imagem não encontrada' });
      return reply.header('Content-Type', file.mime).header('Cache-Control', 'public, max-age=31536000, immutable').send(file.body);
    });
  }
  app.register(authRoutes, { prefix: '/auth' });
  app.register(publicRoutes, { prefix: '/public' });
  app.register(adminRoutes, { prefix: '/admin' });
  app.register(platformRoutes, { prefix: '/platform' });

  return app;
}
