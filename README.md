# Agenda Barbearia (SaaS multi-tenant)

App mobile-first para agendamento e gestão de barbearias. Várias barbearias usam o mesmo sistema, e cada uma tem os próprios dados isolados.

| Pasta      | Stack                                                     |
| ---------- | --------------------------------------------------------- |
| `apps/api` | Fastify 5, Prisma 6 (PostgreSQL), JWT, Zod 4, Luxon       |
| `apps/web` | Next.js 16 (App Router), React 19, Tailwind CSS 4         |

## Design

Segue a mesma linguagem visual do **Cardápio Digital**:

- Tema claro com fonte Poppins.
- Tokens em `apps/web/src/app/globals.css`: superfícies `#FFF`/`#F3F3F3`, linhas `#EDEDED`, raios de 8, 12, 16 e 24px.
- Componentes base em `src/components/ui.tsx`.
- **Cor da marca por barbearia** (`Tenant.brandColor`, editável em *Ajustes*). É aplicada via `[data-brand-scope]` com `--brand` inline, e os tons derivados (`brand-soft`) são recalculados com `color-mix`.
- Telas de acesso usam `[data-ink-scope]`, com botão principal em "tinta" escura.

## Como o multi-tenant funciona

- **Banco compartilhado, `tenantId` em todas as tabelas** (`Tenant` = uma barbearia).
- **Cliente final:** o tenant vem do slug da URL (`/barbearia-do-joao`), em rotas `/public/:slug/...` sem login.
- **Painel:** o tenant vem do JWT (`request.user.tenantId`). Toda query do admin filtra por ele, e update e delete usam `updateMany({ where: { id, tenantId } })` para que nunca se altere o registro de outra barbearia.
- Slugs reservados (`admin`, `api`...) são bloqueados no cadastro para não colidir com rotas do front.

## Rodando localmente

Pré-requisitos: Node 22+ e um PostgreSQL. Sem Docker, crie um banco grátis no [Neon](https://neon.tech) ou no [Supabase](https://supabase.com) e copie a connection string.

```bash
npm install

# configure as variáveis
cp apps/api/.env.example apps/api/.env      # edite DATABASE_URL e JWT_SECRET
cp apps/web/.env.example apps/web/.env.local

npm run db:migrate      # cria as tabelas (peça um nome, ex.: "init")
npm run db:seed         # barbearia demo

npm run dev             # API em :3333 e web em :3000
```

Depois do seed:

- Página do cliente: http://localhost:3000/barbearia-demo
- Painel: http://localhost:3000/admin/login (`demo@barbearia.com` / `123456`)

Outros comandos: `npm run typecheck`, `npm test` (testes do cálculo de horários), `npm run build`, `npm run db:studio -w @barbearia/api`.

## Funcionalidades (MVP)

**Cliente** (`/[slug]`): escolhe serviço, barbeiro, dia (próximos 14) e horário livre, informa nome e WhatsApp, e o agendamento é confirmado.

**Painel** (`/admin`):

- **Agenda:** atendimentos do dia, com ações de concluir, marcar falta ou cancelar, e link direto para o WhatsApp do cliente.
- **Serviços:** cadastro de nome, duração e preço, além de ativar ou desativar.
- **Equipe:** barbeiros e expediente semanal.
- **Caixa:** faturamento dos atendimentos concluídos, ticket médio e valor por barbeiro.

## Regras de agenda

- Horários de 15 em 15 min, com no mínimo 30 min de antecedência (`apps/api/src/services/scheduling.ts`).
- Cálculo puro e testado em `apps/api/src/lib/availability.ts`.
- Datas ficam em UTC no banco, e os cálculos usam o fuso da barbearia (`Tenant.timezone`).
- Para evitar duplo agendamento, o horário é revalidado dentro de uma transação `Serializable`.
- O preço fica congelado no agendamento (`Appointment.priceCents`).

## Próximos passos sugeridos

- [ ] Convidar barbeiros com login próprio (a role `BARBER` já existe e enxerga só a própria agenda)
- [ ] Bloqueios de agenda (folga, férias) e editor com pausa para almoço no painel (a API já aceita vários intervalos por dia)
- [ ] Lembretes por WhatsApp (Z-API ou WhatsApp Cloud API) com job agendado
- [ ] Cancelamento ou remarcação pelo cliente via link
- [ ] Comissões por barbeiro, despesas e fechamento de caixa
- [ ] PWA (manifest e ícone) para "instalar" no celular
- [ ] Planos e cobrança por barbearia (Stripe ou Asaas) e limites por plano
- [ ] Defesa extra: Row Level Security no Postgres e exclusion constraint contra sobreposição de horários
- [ ] Rate limit nas rotas públicas (`@fastify/rate-limit`)
