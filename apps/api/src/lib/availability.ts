import { DateTime } from 'luxon';

export interface WorkInterval {
  startMin: number;
  endMin: number;
}

export interface BusyInterval {
  start: Date;
  end: Date;
}

export interface SlotOptions {
  /** Dia, já no fuso da barbearia */
  day: DateTime;
  hours: WorkInterval[];
  busy: BusyInterval[];
  durationMin: number;
  stepMin?: number;
  now?: DateTime;
  /** Antecedência mínima para agendar, em minutos */
  minLeadMin?: number;
}

/** Função pura: calcula os horários de início livres de um barbeiro num dia. */
export function computeSlots({
  day,
  hours,
  busy,
  durationMin,
  stepMin = 15,
  now = DateTime.now(),
  minLeadMin = 0,
}: SlotOptions): DateTime[] {
  const base = day.startOf('day');
  const earliest = now.plus({ minutes: minLeadMin }).toMillis();
  const busyMs = busy.map((b) => [b.start.getTime(), b.end.getTime()] as const);
  const seen = new Set<number>();
  const slots: DateTime[] = [];

  for (const h of hours) {
    for (let m = h.startMin; m + durationMin <= h.endMin; m += stepMin) {
      const start = base.plus({ minutes: m });
      const s = start.toMillis();
      const e = s + durationMin * 60_000;
      if (s < earliest || seen.has(s)) continue;
      if (busyMs.some(([bs, be]) => s < be && e > bs)) continue;
      seen.add(s);
      slots.push(start);
    }
  }

  return slots.sort((a, b) => a.toMillis() - b.toMillis());
}
