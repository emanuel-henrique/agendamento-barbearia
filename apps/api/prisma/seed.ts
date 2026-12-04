import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const slug = 'barbearia-demo';
  await prisma.tenant.deleteMany({ where: { slug } });

  const tenant = await prisma.tenant.create({
    data: {
      slug,
      name: 'Barbearia Demo',
      phone: '11999999999',
      address: 'Rua Exemplo, 123',
    },
  });

  const owner = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      name: 'Dono Demo',
      email: 'demo@barbearia.com',
      passwordHash: await bcrypt.hash('123456', 10),
      role: 'OWNER',
    },
  });

  const barbers = await Promise.all([
    prisma.barber.create({ data: { tenantId: tenant.id, name: 'Dono Demo', userId: owner.id } }),
    prisma.barber.create({ data: { tenantId: tenant.id, name: 'Carlos' } }),
  ]);

  // Terça (2) a sábado (6), 09:00–19:00
  for (const barber of barbers) {
    await prisma.workingHour.createMany({
      data: [2, 3, 4, 5, 6].map((weekday) => ({
        tenantId: tenant.id,
        barberId: barber.id,
        weekday,
        startMin: 9 * 60,
        endMin: 19 * 60,
      })),
    });
  }

  await prisma.service.createMany({
    data: [
      { tenantId: tenant.id, name: 'Corte', durationMin: 30, priceCents: 4000 },
      { tenantId: tenant.id, name: 'Barba', durationMin: 30, priceCents: 3000 },
      { tenantId: tenant.id, name: 'Corte + Barba', durationMin: 60, priceCents: 6500 },
      { tenantId: tenant.id, name: 'Sobrancelha', durationMin: 15, priceCents: 1500 },
    ],
  });

  console.log(`Seed ok → página pública: /${slug} | login: demo@barbearia.com / 123456`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
