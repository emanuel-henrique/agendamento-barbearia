import { DateTime } from 'luxon';
import { AppointmentStatus } from '@prisma/client';

/**
 * Status que consomem a cota do plano. Falta (NO_SHOW) também conta: o horário
 * ficou reservado para o cliente. Cancelado devolve o uso.
 */
export const PLAN_USAGE_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.SCHEDULED,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.COMPLETED,
  AppointmentStatus.NO_SHOW,
];

/** Dia `day` do mês de `ref`, ou o último dia se o mês for mais curto (ex.: 31 → 28/fev) */
function anchorIn(ref: DateTime, day: number) {
  return ref.set({ day: Math.min(day, ref.daysInMonth ?? 28) }).startOf('day');
}

/**
 * Ciclo mensal da assinatura que contém `at`. O ciclo começa todo mês no mesmo
 * dia em que a assinatura começou.
 */
export function cycleAt(startedAt: Date, at: DateTime, timezone: string) {
  const start0 = DateTime.fromJSDate(startedAt).setZone(timezone).startOf('day');
  const ref = at.setZone(timezone);
  if (ref < start0) return { start: start0, end: anchorIn(start0.plus({ months: 1 }), start0.day) };

  let start = anchorIn(ref, start0.day);
  if (start > ref) start = anchorIn(ref.minus({ months: 1 }).startOf('month'), start0.day);
  const end = anchorIn(start.plus({ months: 1 }).startOf('month'), start0.day);
  return { start, end };
}
