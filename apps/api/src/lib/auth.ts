import '@fastify/jwt';
import type { FastifyRequest } from 'fastify';
import { AppError } from './errors.js';

export interface AuthUser {
  sub: string;
  tenantId: string;
  role: 'OWNER' | 'BARBER';
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AuthUser;
    user: AuthUser;
  }
}

export async function authenticate(request: FastifyRequest) {
  await request.jwtVerify();
}

export async function requireOwner(request: FastifyRequest) {
  if (request.user.role !== 'OWNER') {
    throw new AppError(403, 'Apenas o dono da barbearia pode fazer isso');
  }
}
