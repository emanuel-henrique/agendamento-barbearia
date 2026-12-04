import { z } from 'zod';

export const idParam = z.object({ id: z.string().min(1) });
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');
export const phone = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().min(10, 'Telefone inválido').max(13, 'Telefone inválido'));
