export function formatPrice(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** "R$ 45,50" / "45,5" / "45" → 4550 */
export function parsePrice(value: string) {
  const n = Number(value.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

export function formatTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(iso));
}

/** Data AAAA-MM-DD no fuso informado */
export function ymd(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Soma dias a uma data AAAA-MM-DD, sem efeitos de fuso */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Rótulo de uma data AAAA-MM-DD, ex.: "ter., 8 de dez." */
export function formatDayLabel(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat('pt-BR', { ...opts, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
}

export function minutesToTime(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

export function timeToMinutes(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function formatPhone(digits: string) {
  const d = digits.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return digits;
}

/** "  João   DA Silva " → "joao da silva": compara nomes sem acento, maiúscula ou espaço extra */
export function normalizeName(name: string) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const NAME_CONNECTORS = new Set(['da', 'das', 'de', 'do', 'dos', 'e']);

/** Nome e sobrenome: pelo menos duas palavras de duas letras ou mais (sem contar "da", "de"...) */
export function isFullName(name: string) {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.replace(/[^\p{L}]/gu, '').length >= 2 && !NAME_CONNECTORS.has(w.toLowerCase()));
  return words.length >= 2;
}

/**
 * Máscara progressiva enquanto digita: (11) 9999-9999 ou (11) 99999-9999.
 * Aceita colar com +55 ou espaços.
 */
export function maskPhone(value: string) {
  let d = value.replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  d = d.slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function slugify(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** Diferença em dias entre duas datas AAAA-MM-DD (b - a) */
export function diffDays(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Domingo da semana da data */
export function startOfWeek(date: string) {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDays(date, -weekday);
}

/** Primeiro dia do mês (AAAA-MM-01), com deslocamento opcional em meses */
export function startOfMonth(date: string, offsetMonths = 0) {
  const d = new Date(`${date.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + offsetMonths);
  return d.toISOString().slice(0, 10);
}

/** 6 semanas (42 dias) que cobrem o mês, começando no domingo */
export function monthGrid(month: string) {
  const first = startOfWeek(startOfMonth(month));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

/** "dezembro de 2026" */
export function formatMonthLabel(month: string) {
  return formatDayLabel(startOfMonth(month), { month: 'long', year: 'numeric' });
}
