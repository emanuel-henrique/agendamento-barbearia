import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { computeSlots } from './availability.js';

const tz = 'America/Sao_Paulo';
const day = DateTime.fromISO('2026-12-08', { zone: tz });
const at = (hhmm: string) => DateTime.fromISO(`2026-12-08T${hhmm}`, { zone: tz });
const hhmm = (slots: DateTime[]) => slots.map((s) => s.toFormat('HH:mm'));

test('gera horários dentro do expediente respeitando a duração', () => {
  const slots = computeSlots({
    day,
    hours: [{ startMin: 9 * 60, endMin: 10 * 60 }],
    busy: [],
    durationMin: 30,
    now: day.minus({ days: 1 }),
  });
  assert.deepEqual(hhmm(slots), ['09:00', '09:15', '09:30']);
});

test('não sobrepõe agendamentos existentes', () => {
  const slots = computeSlots({
    day,
    hours: [{ startMin: 9 * 60, endMin: 12 * 60 }],
    busy: [{ start: at('10:00').toJSDate(), end: at('10:30').toJSDate() }],
    durationMin: 30,
    now: day.minus({ days: 1 }),
  });
  const list = hhmm(slots);
  assert.ok(!list.includes('09:45'));
  assert.ok(!list.includes('10:00'));
  assert.ok(!list.includes('10:15'));
  assert.ok(list.includes('09:30'));
  assert.ok(list.includes('10:30'));
  assert.equal(list.length, 8);
});

test('respeita pausa (vários intervalos) e antecedência mínima', () => {
  const slots = computeSlots({
    day,
    hours: [
      { startMin: 9 * 60, endMin: 10 * 60 },
      { startMin: 14 * 60, endMin: 15 * 60 },
    ],
    busy: [],
    durationMin: 60,
    now: at('08:30'),
    minLeadMin: 60,
  });
  assert.deepEqual(hhmm(slots), ['14:00']);
});

test('dois turnos com pausa de almoço: nada cruza a pausa', () => {
  const slots = computeSlots({
    day,
    hours: [
      { startMin: 14 * 60, endMin: 15 * 60 },
      { startMin: 9 * 60, endMin: 10 * 60 },
    ],
    busy: [],
    durationMin: 30,
    stepMin: 30,
    now: day.minus({ days: 1 }),
  });
  assert.deepEqual(hhmm(slots), ['09:00', '09:30', '14:00', '14:30']);
});

test('intervalo configurável entre horários', () => {
  const slots = computeSlots({
    day,
    hours: [{ startMin: 9 * 60, endMin: 11 * 60 }],
    busy: [],
    durationMin: 45,
    stepMin: 60,
    now: day.minus({ days: 1 }),
  });
  assert.deepEqual(hhmm(slots), ['09:00', '10:00']);
});
