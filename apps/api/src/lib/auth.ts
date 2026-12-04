import '@fastify/jwt';
import type { FastifyRequest } from 'fastify';
import { AppError } from './errors.js';
import { prisma } from './prisma.js';

export interface AuthUser {
  sub: string;
  /** Vazio no token do dono da plataforma (que não pertence a uma barbearia) */
  tenantId: string;
  role: 'OWNER' | 'BARBER' | 'PLATFORM';
  /** Presente quando o dono da plataforma entrou no painel de uma barbearia para dar suporte */
  assistedBy?: string;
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

/** Painel da barbearia: exige token de barbearia e barbearia não suspensa */
export async function requireTenant(request: FastifyRequest) {
  await request.jwtVerify();
  const { role, tenantId, assistedBy } = request.user;
  if (role === 'PLATFORM' || !tenantId) throw new AppError(403, 'Acesso restrito ao painel da barbearia');
  if (assistedBy) return; // suporte pode entrar mesmo em barbearia suspensa
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { suspendedAt: true } });
  if (!tenant) throw new AppError(401, 'Sessão inválida');
  if (tenant.suspendedAt) throw new AppError(403, 'Esta barbearia está suspensa. Fale com o suporte.');
}

export async function requireOwner(request: FastifyRequest) {
  if (request.user.role !== 'OWNER') {
    throw new AppError(403, 'Apenas o dono da barbearia pode fazer isso');
  }
}

export async function requirePlatform(request: FastifyRequest) {
  await request.jwtVerify();
  if (request.user.role !== 'PLATFORM' || request.user.assistedBy) {
    throw new AppError(403, 'Acesso restrito ao dono da plataforma');
  }
}
