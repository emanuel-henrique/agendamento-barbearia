/**
 * Cria (ou atualiza a senha de) uma conta de dono da plataforma.
 *
 *   npm run platform:create-owner -- voce@email.com "Seu Nome" "senha-forte"
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const [emailArg, name, password] = process.argv.slice(2);
if (!emailArg || !name || !password) {
  console.error('Uso: npm run platform:create-owner -- <email> "<nome>" "<senha>"');
  process.exit(1);
}
if (password.length < 10) {
  console.error('Use uma senha com pelo menos 10 caracteres.');
  process.exit(1);
}

const email = emailArg.trim().toLowerCase();
const prisma = new PrismaClient();

const existing = await prisma.user.findUnique({ where: { email } });
if (existing && existing.role !== 'PLATFORM') {
  console.error('Esse e-mail já pertence a uma barbearia. Use outro e-mail para a plataforma.');
  process.exit(1);
}

const passwordHash = await bcrypt.hash(password, 10);
await prisma.user.upsert({
  where: { email },
  update: { name, passwordHash },
  create: { email, name, passwordHash, role: 'PLATFORM' },
});
console.log(existing ? `Senha atualizada para ${email}.` : `Conta da plataforma criada: ${email}`);
await prisma.$disconnect();
