import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { cycleAt } from './plan-cycle.js';

const tz = 'America/Sao_Paulo';
const d = (iso: string) => DateTime.fromISO(iso, { zone: tz });
const started = (iso: string) => d(iso).toJSDate();

test('ciclo começa no mesmo dia de cada mês', () => {
  const c = cycleAt(started('2026-01-10'), d('2026-03-15T14:00'), tz);
  assert.equal(c.start.toISODate(), '2026-03-10');
  assert.equal(c.end.toISODate(), '2026-04-10');
});

test('antes do dia de renovação ainda é o ciclo anterior', () => {
  const c = cycleAt(started('2026-01-10'), d('2026-03-09T23:00'), tz);
  assert.equal(c.start.toISODate(), '2026-02-10');
  assert.equal(c.end.toISODate(), '2026-03-10');
});

test('dia 31 vira o último dia em meses curtos', () => {
  const c = cycleAt(started('2026-01-31'), d('2026-02-28T10:00'), tz);
  assert.equal(c.start.toISODate(), '2026-02-28');
  assert.equal(c.end.toISODate(), '2026-03-31');
});

test('antes de começar, o ciclo é o primeiro', () => {
  const c = cycleAt(started('2026-05-05'), d('2026-04-20'), tz);
  assert.equal(c.start.toISODate(), '2026-05-05');
  assert.equal(c.end.toISODate(), '2026-06-05');
});
