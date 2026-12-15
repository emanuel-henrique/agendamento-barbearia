import { Prisma, type Customer } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { isFullName, normalizeName, prettyName } from '../lib/names.js';

/** Expressão SQL que deixa o nome sem acento, minúsculo e com espaços simples (mesma regra de normalizeName) */
const ACCENTED = 'áàâãäåéèêëíìîïóòôõöúùûüçñ';
const PLAIN = 'aaaaaaeeeeiiiiooooouuuucn';
const normalizedNameSql = Prisma.sql`btrim(regexp_replace(translate(lower("name"), ${ACCENTED}, ${PLAIN}), '\\s+', ' ', 'g'))`;

/** Busca por nome ignorando acentos e a ordem das palavras ("joao silva" acha "João da Silva") */
export async function searchCustomersByName(tenantId: string, query: string, take: number) {
  const tokens = normalizeName(query)
    .split(' ')
    .map((t) => t.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean)
    .slice(0, 5);
  if (tokens.length === 0) return [];
  const conditions = tokens.map((t) => Prisma.sql`${normalizedNameSql} LIKE ${`%${t}%`}`);
  return prisma.$queryRaw<Pick<Customer, 'id' | 'name' | 'phone'>[]>`
    SELECT "id", "name", "phone" FROM "Customer"
    WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND ${Prisma.join(conditions, ' AND ')}
    ORDER BY "name" ASC
    LIMIT ${take}
  `;
}

/** Clientes com exatamente o mesmo nome (sem diferenciar acento, maiúscula ou espaços) */
async function sameNameCustomers(tenantId: string, name: string, onlyWithoutPhone: boolean) {
  return prisma.$queryRaw<Pick<Customer, 'id' | 'name' | 'phone'>[]>`
    SELECT "id", "name", "phone" FROM "Customer"
    WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND ${normalizedNameSql} = ${normalizeName(name)}
    ${onlyWithoutPhone ? Prisma.sql`AND "phone" IS NULL` : Prisma.empty}
    LIMIT 3
  `;
}

const byPhone = (tenantId: string, phone: string) => prisma.customer.findUnique({ where: { tenantId_phone: { tenantId, phone } } });

/** Grava o WhatsApp num cadastro que ainda não tinha; se outro cadastro pegou o número no meio tempo, usa esse */
async function attachPhone(tenantId: string, customerId: string, phone: string) {
  try {
    return await prisma.customer.update({ where: { id: customerId }, data: { phone } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const owner = await byPhone(tenantId, phone);
      if (owner) return owner;
    }
    throw e;
  }
}

async function createCustomer(tenantId: string, name: string, phone: string | null) {
  try {
    return await prisma.customer.create({ data: { tenantId, name, phone } });
  } catch (e) {
    // Dois agendamentos simultâneos com o mesmo número: fica o que chegou primeiro
    if (phone && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const owner = await byPhone(tenantId, phone);
      if (owner) return owner;
    }
    throw e;
  }
}

export interface CustomerInput {
  /** Cadastro escolhido na lista ("já sou cliente" / autocompletar do painel) */
  id?: string;
  name: string;
  phone?: string;
}

/**
 * Decide em qual cadastro o agendamento entra, para o histórico não se espalhar
 * em clientes repetidos. O telefone é a identidade mais forte; sem ele, o nome
 * igual (sem diferenciar acento e maiúscula) reaproveita o cadastro existente.
 */
export async function resolveCustomer(tenantId: string, input: CustomerInput, mode: 'public' | 'admin'): Promise<Customer> {
  const phone = input.phone || null;

  if (input.id) {
    const chosen = await prisma.customer.findFirst({ where: { id: input.id, tenantId, deletedAt: null } });
    // 410: o cadastro sumiu (ex.: o dono juntou dois cadastros); a página pede para buscar de novo
    if (!chosen) throw new AppError(mode === 'public' ? 410 : 404, 'Cadastro não encontrado. Busque seu nome de novo.');

    if (mode === 'public') {
      // Quem escolhe um nome da lista precisa confirmar o WhatsApp do cadastro (protege o plano de quem tem)
      if (chosen.phone) {
        if (chosen.phone !== phone) {
          throw new AppError(
            422,
            `Esse WhatsApp não confere com o cadastro de ${chosen.name.split(' ')[0]}. Use o número cadastrado ou fale com a barbearia.`,
          );
        }
        return chosen;
      }
      if (!phone) return chosen;
      // Cadastro sem telefone (feito no balcão): passa a ser reconhecido por este número
      const owner = await byPhone(tenantId, phone);
      return owner ?? attachPhone(tenantId, chosen.id, phone);
    }

    // Painel: o dono pode completar ou trocar o telefone do cliente escolhido
    if (phone && phone !== chosen.phone) {
      const owner = await byPhone(tenantId, phone);
      if (owner) throw new AppError(409, `Esse telefone já é do cliente ${owner.name}`);
      return attachPhone(tenantId, chosen.id, phone);
    }
    return chosen;
  }

  // Sem escolher da lista: primeiro o telefone
  if (phone) {
    const owner = await byPhone(tenantId, phone);
    if (owner) return owner;
  }

  const name = prettyName(input.name);
  if (mode === 'public' && !isFullName(name)) throw new AppError(400, 'Informe seu nome e sobrenome');

  // Mesmo nome já cadastrado sem telefone (ex.: marcado pelo dono no balcão): reaproveita
  const sameName = await sameNameCustomers(tenantId, name, mode === 'public' || !!phone);
  if (sameName.length === 1) {
    const match = sameName[0]!;
    return phone ? attachPhone(tenantId, match.id, phone) : prisma.customer.findUniqueOrThrow({ where: { id: match.id } });
  }
  if (sameName.length > 1 && mode === 'admin' && !phone) {
    throw new AppError(409, `Há mais de um cliente chamado ${name}. Escolha o certo na lista ou informe o WhatsApp.`);
  }

  return createCustomer(tenantId, name, phone);
}

/**
 * Junta dois cadastros da mesma pessoa: atendimentos, planos e telefone de `fromId`
 * passam para `intoId`, e `fromId` deixa de existir.
 */
export async function mergeCustomers(tenantId: string, intoId: string, fromId: string) {
  if (intoId === fromId) throw new AppError(400, 'Escolha outro cadastro');
  return prisma.$transaction(async (tx) => {
    const [into, from] = await Promise.all([
      tx.customer.findFirst({ where: { id: intoId, tenantId, deletedAt: null } }),
      tx.customer.findFirst({ where: { id: fromId, tenantId, deletedAt: null } }),
    ]);
    if (!into || !from) throw new AppError(404, 'Cliente não encontrado');
    if (into.phone && from.phone && into.phone !== from.phone) {
      throw new AppError(409, `Os dois cadastros têm WhatsApp diferentes. Apague o telefone de um deles antes de juntar.`);
    }

    const live = { status: { in: ['ACTIVE', 'PAUSED'] as ('ACTIVE' | 'PAUSED')[] } };
    const [intoPlan, fromPlan] = await Promise.all([
      tx.subscription.count({ where: { customerId: into.id, ...live } }),
      tx.subscription.count({ where: { customerId: from.id, ...live } }),
    ]);
    if (intoPlan && fromPlan) throw new AppError(409, 'Os dois cadastros têm plano. Cancele um dos planos antes de juntar.');

    await tx.appointment.updateMany({ where: { customerId: from.id }, data: { customerId: into.id } });
    await tx.subscription.updateMany({ where: { customerId: from.id }, data: { customerId: into.id } });
    await tx.customer.delete({ where: { id: from.id } });
    if (!into.phone && from.phone) await tx.customer.update({ where: { id: into.id }, data: { phone: from.phone } });
    return { ok: true };
  });
}

/**
 * Exclui o cliente. Sem nada no caixa (nenhum atendimento concluído nem
 * mensalidade paga), o cadastro some de vez com tudo dele. Com histórico no
 * caixa, os valores ficam (o faturamento não muda): nome, WhatsApp e
 * observações são apagados, o plano é cancelado, os agendamentos em aberto
 * saem da agenda e o cadastro some das listas e da página de agendamento.
 */
export async function deleteCustomer(tenantId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!customer) throw new AppError(404, 'Cliente não encontrado');

    const [completed, payments] = await Promise.all([
      tx.appointment.count({ where: { customerId: id, status: 'COMPLETED' } }),
      tx.subscriptionPayment.count({ where: { subscription: { customerId: id } } }),
    ]);
    if (completed + payments === 0) {
      await tx.customer.delete({ where: { id } });
      return { mode: 'deleted' as const };
    }

    await tx.appointment.deleteMany({ where: { customerId: id, status: { in: ['SCHEDULED', 'CONFIRMED'] } } });
    await tx.appointment.updateMany({ where: { customerId: id }, data: { notes: null } });
    await tx.subscription.updateMany({
      where: { customerId: id, status: { in: ['ACTIVE', 'PAUSED'] } },
      data: { status: 'CANCELED', canceledAt: new Date() },
    });
    await tx.customer.update({ where: { id }, data: { name: 'Cliente excluído', phone: null, deletedAt: new Date() } });
    return { mode: 'anonymized' as const };
  });
}
