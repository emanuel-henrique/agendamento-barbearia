'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, monthGrid, startOfMonth } from '@/lib/format';
import { cx } from './ui';

const WEEK_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Calendário mensal clicável. Datas no formato AAAA-MM-DD. */
export function MonthCalendar({
  value,
  today,
  onChange,
  counts,
  min,
  max,
  onMonthChange,
}: {
  value: string | null;
  today: string;
  onChange: (date: string) => void;
  /** Quantidade de atendimentos por dia (mostra bolinha) */
  counts?: Record<string, number>;
  min?: string;
  max?: string;
  onMonthChange?: (month: string) => void;
}) {
  const [month, setMonth] = useState(() => startOfMonth(value ?? today));

  useEffect(() => {
    onMonthChange?.(month);
  }, [month, onMonthChange]);

  const canPrev = !min || startOfMonth(month, -1) >= startOfMonth(min);
  const canNext = !max || startOfMonth(month, 1) <= startOfMonth(max);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonth(startOfMonth(month, -1))}
          disabled={!canPrev}
          aria-label="Mês anterior"
          className="flex size-11 items-center justify-center rounded-control hover:bg-surface-muted disabled:opacity-30"
        >
          <ChevronLeft className="size-5" />
        </button>
        <p className="font-semibold first-letter:uppercase" aria-live="polite">
          {formatMonthLabel(month)}
        </p>
        <button
          type="button"
          onClick={() => setMonth(startOfMonth(month, 1))}
          disabled={!canNext}
          aria-label="Próximo mês"
          className="flex size-11 items-center justify-center rounded-control hover:bg-surface-muted disabled:opacity-30"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-xs font-semibold text-muted">
        {WEEK_LETTERS.map((l, i) => (
          <span key={i} className="py-1.5">
            {l}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1">
        {monthGrid(month).map((d) => {
          const outside = d.slice(0, 7) !== month.slice(0, 7);
          const disabled = (min && d < min) || (max && d > max);
          const selected = d === value;
          const isToday = d === today;
          const count = counts?.[d] ?? 0;
          return (
            <button
              key={d}
              type="button"
              disabled={!!disabled}
              onClick={() => onChange(d)}
              aria-pressed={selected}
              aria-label={`${d}${count ? `, ${count} agendamentos` : ''}`}
              className={cx(
                'relative mx-auto flex size-11 flex-col items-center justify-center rounded-chip text-[15px] transition-colors',
                selected ? 'bg-brand font-bold text-on-brand' : 'hover:bg-surface-muted',
                !selected && isToday && 'font-bold text-brand ring-1 ring-brand',
                outside && !selected && 'text-disabled',
                disabled && 'cursor-not-allowed opacity-30 hover:bg-transparent',
              )}
            >
              {Number(d.slice(8))}
              {count > 0 && (
                <span className={cx('absolute bottom-1.5 size-1 rounded-full', selected ? 'bg-on-brand' : 'bg-brand')} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
