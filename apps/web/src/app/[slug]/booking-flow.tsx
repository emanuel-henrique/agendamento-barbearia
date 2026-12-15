'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CalendarCheck, CalendarDays, Check, ChevronLeft, Clock, MapPin, Moon, Scissors, Sun, Sunset, User } from 'lucide-react';
import { MonthCalendar } from '@/components/calendar';
import { Sheet } from '@/components/sheet';
import { ApiError, api } from '@/lib/api';
import { brandStyle } from '@/lib/brand';
import { addDays, formatDayLabel, formatPrice, formatTime, ymd } from '@/lib/format';
import type { Barber, PublicShop, Service } from '@/lib/types';
import { Button, EmptyState, ErrorText, Spinner, cx, initials } from '@/components/ui';
import { ThemeToggle } from '@/components/theme-toggle';
import {
  CustomerFields,
  emptyIdentity,
  forgetIdentity,
  identityError,
  loadSavedIdentity,
  saveIdentity,
  type CustomerIdentity,
  type KnownCustomer,
} from './customer-fields';

const DAYS_AHEAD = 14;

/** Agrupa os horários em períodos do dia, para não virar um paredão de botões */
const PERIODS = [
  { id: 'manha', label: 'Manhã', icon: Sun, from: 0, to: 12 },
  { id: 'tarde', label: 'Tarde', icon: Sunset, from: 12, to: 18 },
  { id: 'noite', label: 'Noite', icon: Moon, from: 18, to: 24 },
] as const;

const STEPS = [
  { label: 'Serviço', title: 'Escolha o serviço' },
  { label: 'Profissional', title: 'Com quem você quer cortar?' },
  { label: 'Horário', title: 'Quando fica melhor?' },
  { label: 'Seus dados', title: 'Revise e confirme' },
] as const;

type StepIndex = 0 | 1 | 2 | 3;

interface Booked {
  startsAt: string;
  service: string;
  barber: string;
  priceCents: number;
}

export function BookingFlow({ shop }: { shop: PublicShop }) {
  const tz = shop.timezone;
  const singleBarber = shop.barbers.length === 1 ? shop.barbers[0]! : null;

  const [step, setStep] = useState<StepIndex>(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [service, setService] = useState<Service | null>(null);
  const [barber, setBarber] = useState<Barber | null>(singleBarber);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [identity, setIdentity] = useState<CustomerIdentity>(emptyIdentity);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [booked, setBooked] = useState<Booked | null>(null);
  const [reload, setReload] = useState(0);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Busca automática do primeiro dia com horário livre (desligada quando o cliente escolhe um dia)
  const autoSearch = useRef(false);
  const dayStrip = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const today = useMemo(() => ymd(new Date(), tz), [tz]);
  const maxDate = addDays(today, shop.maxDaysAhead);
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)), [today]);

  // Etapas já liberadas: só dá para pular para frente até onde há escolhas feitas
  const done = [!!service, !!barber, !!slot, false];
  const reachable = (i: number) => i === 0 || done.slice(0, i).every(Boolean);

  function goTo(next: StepIndex) {
    clearTimeout(advanceTimer.current);
    if (next === step || !reachable(next)) return;
    setDirection(next > step ? 'next' : 'prev');
    setError('');
    setStep(next);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  // Avança sozinho depois de uma escolha, com uma pausa curta para o cliente ver a marcação
  function advance(next: StepIndex) {
    clearTimeout(advanceTimer.current);
    advanceTimer.current = setTimeout(() => {
      setDirection('next');
      setError('');
      setStep(next);
      requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }, 220);
  }

  useEffect(() => () => clearTimeout(advanceTimer.current), []);

  // Quem já agendou neste aparelho entra direto como "Já sou cliente"
  useEffect(() => {
    const saved = loadSavedIdentity(shop.slug);
    if (saved) setIdentity(saved);
  }, [shop.slug]);

  useEffect(() => {
    setSlot(null);
    if (!service || !barber || !date) {
      setSlots(null);
      return;
    }
    let cancelled = false;
    let skipping = false;
    setLoadingSlots(true);
    const qs = new URLSearchParams({ serviceId: service.id, barberId: barber.id, date });
    api<{ slots: string[] }>(`/public/${shop.slug}/availability?${qs}`)
      .then((r) => {
        if (cancelled) return;
        // Dia fechado ou lotado na busca automática: tenta o seguinte
        if (autoSearch.current && r.slots.length === 0 && date < addDays(today, DAYS_AHEAD - 1) && date < maxDate) {
          skipping = true;
          setDate(addDays(date, 1));
          return;
        }
        autoSearch.current = false;
        setSlots(r.slots);
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && !skipping && setLoadingSlots(false));
    return () => {
      cancelled = true;
    };
  }, [service, barber, date, shop.slug, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ao chegar na etapa de horário sem dia escolhido, já procura o primeiro dia com vaga
  useEffect(() => {
    if (step === 2 && service && barber && !date) {
      autoSearch.current = true;
      setDate(today);
    }
  }, [step, service, barber, date, today]);

  // Mantém o dia escolhido visível na faixa de dias
  useEffect(() => {
    if (!date) return;
    dayStrip.current?.querySelector(`[data-day="${date}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [date]);

  function chooseDate(d: string) {
    autoSearch.current = false;
    setDate(d);
  }

  function pickService(s: Service) {
    setService(s);
    // Com um só profissional, a etapa dele já vem pronta
    advance(singleBarber ? 2 : 1);
  }

  function pickBarber(b: Barber) {
    setBarber(b);
    advance(2);
  }

  function pickSlot(s: string) {
    setSlot(s);
    advance(3);
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (!service || !barber || !slot) return;
    const invalid = identityError(identity);
    if (invalid) {
      setError(invalid);
      return;
    }
    setSubmitting(true);
    setError('');
    const customer =
      identity.mode === 'returning' && identity.picked
        ? { id: identity.picked.id, phone: identity.phone }
        : { name: identity.name, phone: identity.phone };
    try {
      const result = await api<Booked & { customer: KnownCustomer }>(`/public/${shop.slug}/appointments`, {
        method: 'POST',
        body: JSON.stringify({ serviceId: service.id, barberId: barber.id, startsAt: slot, customer }),
      });
      saveIdentity(shop.slug, result.customer, identity.phone);
      setIdentity({ mode: 'returning', name: '', phone: identity.phone, picked: result.customer });
      setBooked(result);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao agendar');
      // Horário ocupado no meio tempo: recarrega e volta para a escolha de horário.
      // Erros nos dados do cliente (WhatsApp que não confere, nome incompleto) ficam nesta etapa.
      if (err instanceof ApiError && err.status === 409) {
        setReload((n) => n + 1);
        setDirection('prev');
        setStep(2);
      }
      if (err instanceof ApiError && err.status === 410) {
        forgetIdentity(shop.slug);
        setIdentity({ ...emptyIdentity, mode: 'returning' });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function restart() {
    setBooked(null);
    setService(null);
    setBarber(singleBarber);
    setDate(null);
    setSlot(null);
    setDirection('prev');
    setStep(0);
  }

  const canContinue = done[step];
  const progress = ((step + (canContinue ? 1 : 0.5)) / STEPS.length) * 100;

  return (
    <div data-brand-scope style={brandStyle(shop.brandColor)} className="min-h-dvh bg-surface">
      <div className="relative h-36 overflow-hidden bg-brand sm:h-44 md:h-56">
        {shop.bannerUrl ? (
          <img src={shop.bannerUrl} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <Scissors aria-hidden className="absolute top-3 right-6 size-24 -rotate-12 text-on-brand opacity-15 md:size-32" />
        )}
      </div>

      <main className="relative -mt-6 mx-auto max-w-[720px] rounded-t-sheet bg-surface pb-36">
        <header className="flex items-center gap-3 px-4 py-4 sm:px-5 md:px-8">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-logo border border-line bg-brand text-xl font-bold text-on-brand">
            {shop.logoUrl ? <img src={shop.logoUrl} alt={`Logo de ${shop.name}`} className="size-full object-cover" /> : initials(shop.name)}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold">{shop.name}</h1>
            <p className="mt-1 truncate text-[13px] text-muted">
              {shop.address ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden /> {shop.address}
                </span>
              ) : (
                'Agendamento online'
              )}
            </p>
          </div>
          <ThemeToggle className="-mr-2 shrink-0" />
        </header>

        {booked ? (
          <Confirmation booked={booked} shop={shop} onRestart={restart} />
        ) : (
          <div ref={topRef} className="scroll-mt-2 border-t border-line px-5 md:px-8">
            {/* Indicador de etapas */}
            <nav aria-label="Etapas da reserva" className="pt-5">
              <ol className="flex items-start">
                {STEPS.map((s, i) => {
                  const isCurrent = i === step;
                  const enabled = reachable(i);
                  const isDone = done[i] && !isCurrent && enabled;
                  return (
                    <li key={s.label} className="relative flex flex-1 flex-col items-center">
                      {i > 0 && (
                        <span
                          aria-hidden
                          className={cx(
                            'absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2 transition-colors duration-300',
                            reachable(i) ? 'bg-brand' : 'bg-line',
                          )}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => goTo(i as StepIndex)}
                        disabled={!enabled}
                        aria-current={isCurrent ? 'step' : undefined}
                        aria-label={`Etapa ${i + 1}: ${s.label}${isDone ? ' (concluída)' : ''}`}
                        className={cx(
                          'relative z-10 flex size-8 items-center justify-center rounded-full text-sm font-bold transition-all duration-200',
                          isCurrent && 'scale-110 bg-brand text-on-brand ring-4 ring-brand-soft',
                          isDone && 'bg-brand text-on-brand',
                          !isCurrent && !isDone && enabled && 'bg-brand-soft text-brand',
                          !enabled && 'bg-surface-muted text-disabled',
                        )}
                      >
                        {isDone ? <Check className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
                      </button>
                      <span
                        className={cx(
                          'mt-1.5 text-center text-[10px] leading-tight font-semibold sm:text-[11px]',
                          isCurrent ? 'text-ink' : enabled ? 'text-muted' : 'text-disabled',
                        )}
                      >
                        {s.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </nav>

            {/* Resumo das escolhas: toque para alterar */}
            {(service || (barber && !singleBarber) || slot) && (
              <div className="no-scrollbar -mx-5 mt-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:px-0">
                {service && (
                  <SummaryPill icon={<Scissors className="size-3.5" />} onClick={() => goTo(0)} active={step === 0}>
                    {service.name}
                  </SummaryPill>
                )}
                {barber && service && (
                  <SummaryPill icon={<User className="size-3.5" />} onClick={singleBarber ? undefined : () => goTo(1)} active={step === 1}>
                    {barber.name}
                  </SummaryPill>
                )}
                {slot && (
                  <SummaryPill icon={<CalendarDays className="size-3.5" />} onClick={() => goTo(2)} active={step === 2}>
                    {formatDayLabel(ymd(new Date(slot), tz))} · {formatTime(slot, tz)}
                  </SummaryPill>
                )}
              </div>
            )}

            <div key={step} className={direction === 'next' ? 'step-next' : 'step-prev'}>
              <p className="mt-6 text-[13px] font-semibold text-brand">
                Etapa {step + 1} de {STEPS.length}
              </p>
              <h2 className="mt-0.5 mb-4 text-xl font-bold">{STEPS[step].title}</h2>

              {step === 0 &&
                (shop.services.length === 0 ? (
                  <EmptyState icon={<Scissors className="size-5" />} title="Nenhum serviço disponível">
                    Volte mais tarde.
                  </EmptyState>
                ) : (
                  <ul className="flex flex-col gap-2.5">
                    {shop.services.map((s) => {
                      const selected = service?.id === s.id;
                      return (
                        <li key={s.id}>
                          <OptionCard selected={selected} onClick={() => pickService(s)}>
                            <div className="min-w-0 flex-1">
                              <p className="text-[17px] font-semibold">{s.name}</p>
                              <p className="mt-1 inline-flex items-center gap-1 text-[13px] text-muted">
                                <Clock className="size-3.5" aria-hidden /> {s.durationMin} min
                              </p>
                            </div>
                            <p className="text-[17px] font-bold">{formatPrice(s.priceCents)}</p>
                            <SelectMark selected={selected} />
                          </OptionCard>
                        </li>
                      );
                    })}
                  </ul>
                ))}

              {step === 1 && (
                <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {shop.barbers.map((b) => {
                    const selected = barber?.id === b.id;
                    return (
                      <li key={b.id}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => pickBarber(b)}
                          className={cx(
                            'relative flex w-full flex-col items-center gap-2.5 rounded-card border p-4 transition-all duration-150 active:scale-[0.98]',
                            selected ? 'border-brand bg-brand-soft' : 'border-line hover:border-muted',
                          )}
                        >
                          <span
                            className={cx(
                              'flex size-14 items-center justify-center rounded-full text-lg font-bold transition-colors',
                              selected ? 'bg-brand text-on-brand' : 'bg-surface-muted',
                            )}
                          >
                            {initials(b.name)}
                          </span>
                          <span className="w-full truncate text-center font-semibold">{b.name}</span>
                          {selected && (
                            <span className="absolute top-2.5 right-2.5">
                              <SelectMark selected />
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {step === 2 && (
                <>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-[13px] font-semibold text-muted first-letter:uppercase">
                      {formatDayLabel(date ?? today, { month: 'long', year: 'numeric' })}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCalendarOpen(true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-chip px-2.5 text-[13px] font-semibold text-brand hover:bg-brand-soft"
                    >
                      <CalendarDays className="size-4" aria-hidden /> Outra data
                    </button>
                  </div>
                  <div
                    ref={dayStrip}
                    className="no-scrollbar -mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1 [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)] md:mx-0 md:px-0 md:[mask-image:none]"
                  >
                    {[...(date && !days.includes(date) ? [date] : []), ...days].map((d) => {
                      const [wd, rest] = formatDayLabel(d).split(', ');
                      const selected = date === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          data-day={d}
                          aria-pressed={selected}
                          aria-label={formatDayLabel(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                          onClick={() => chooseDate(d)}
                          className={cx(
                            'flex h-[68px] w-[58px] shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-chip transition-colors duration-150',
                            selected ? 'bg-brand text-on-brand shadow-[0_6px_16px_-6px_var(--brand)]' : 'bg-surface-muted text-ink hover:bg-line',
                          )}
                        >
                          <span className={cx('text-[11px] font-medium uppercase', selected ? 'opacity-90' : 'text-muted')}>
                            {d === today ? 'hoje' : d === addDays(today, 1) ? 'amanhã' : wd?.replace('.', '')}
                          </span>
                          <span className="text-xl leading-tight font-bold">{rest?.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>

                  <Sheet open={calendarOpen} onClose={() => setCalendarOpen(false)} title="Escolha a data" style={brandStyle(shop.brandColor)}>
                    <MonthCalendar
                      value={date}
                      today={today}
                      min={today}
                      max={maxDate}
                      onChange={(d) => {
                        chooseDate(d);
                        setCalendarOpen(false);
                      }}
                    />
                    <p className="mt-3 text-center text-xs text-muted">Agendamentos com até {shop.maxDaysAhead} dias de antecedência</p>
                  </Sheet>

                  <div className="mt-6">
                    {loadingSlots || !date ? (
                      <div role="status" aria-label="Procurando horários livres">
                        <p className="mb-3 inline-flex items-center gap-2 text-[13px] font-medium text-muted">
                          <Spinner /> {autoSearch.current ? 'Procurando o primeiro horário livre…' : 'Carregando horários…'}
                        </p>
                        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                          {Array.from({ length: 8 }, (_, i) => (
                            <div key={i} className="h-11 animate-pulse rounded-chip bg-surface-muted" />
                          ))}
                        </div>
                      </div>
                    ) : slots?.length === 0 ? (
                      <div className="rounded-card bg-surface-muted px-4 py-2">
                        <EmptyState icon={<CalendarCheck className="size-5" />} title="Sem horários livres neste dia">
                          Escolha outro dia{singleBarber ? '' : ' ou outro profissional'}.
                        </EmptyState>
                        {date < maxDate && (
                          <Button variant="secondary" className="mx-auto mb-4 flex h-10 bg-surface" onClick={() => chooseDate(addDays(date, 1))}>
                            Ver próximo dia <ArrowRight className="size-4" aria-hidden />
                          </Button>
                        )}
                      </div>
                    ) : (
                      slots && (
                        <div className="flex flex-col gap-5">
                          <p className="text-[13px] text-muted">
                            <span className="inline-block font-semibold text-ink first-letter:uppercase">
                              {formatDayLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}
                            </span>{' '}
                            · {slots.length} {slots.length === 1 ? 'horário livre' : 'horários livres'}
                          </p>
                          {PERIODS.map((period) => {
                            const list = slots.filter((s) => {
                              const h = Number(formatTime(s, tz).slice(0, 2));
                              return h >= period.from && h < period.to;
                            });
                            if (list.length === 0) return null;
                            const Icon = period.icon;
                            return (
                              <section key={period.id} aria-label={period.label}>
                                <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold">
                                  <Icon className="size-4 text-muted" aria-hidden /> {period.label}
                                  <span className="font-normal text-muted">· {list.length}</span>
                                </h3>
                                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                                  {list.map((s) => {
                                    const selected = slot === s;
                                    return (
                                      <button
                                        key={s}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => pickSlot(s)}
                                        className={cx(
                                          'h-11 rounded-chip text-[15px] font-semibold tabular-nums transition-colors duration-150',
                                          selected ? 'bg-brand text-on-brand' : 'bg-surface-muted text-ink hover:bg-line',
                                        )}
                                      >
                                        {formatTime(s, tz)}
                                      </button>
                                    );
                                  })}
                                </div>
                              </section>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                </>
              )}

              {step === 3 && service && barber && slot && (
                <form id="booking" onSubmit={confirm} className="flex flex-col gap-5">
                  <div className="rounded-card bg-surface-muted p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[17px] font-semibold">{service.name}</p>
                        <p className="mt-0.5 text-sm text-muted">
                          com {barber.name} · {service.durationMin} min
                        </p>
                      </div>
                      <p className="text-[17px] font-bold">{formatPrice(service.priceCents)}</p>
                    </div>
                    <p className="mt-3 flex items-center gap-1.5 text-sm font-medium">
                      <CalendarDays className="size-4 text-brand" aria-hidden />
                      <span className="first-letter:uppercase">
                        {formatDayLabel(ymd(new Date(slot), tz), { weekday: 'long', day: 'numeric', month: 'long' })} às{' '}
                        {formatTime(slot, tz)}
                      </span>
                    </p>
                  </div>
                  <CustomerFields slug={shop.slug} value={identity} onChange={setIdentity} />
                </form>
              )}
            </div>

            <div className="mt-5">
              <ErrorText>{error}</ErrorText>
            </div>
          </div>
        )}
      </main>

      {!booked && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
          {/* Barra de progresso */}
          <div className="h-1 bg-surface-muted" aria-hidden>
            <div className="h-full bg-brand transition-[width] duration-300 ease-out" style={{ width: `${progress}%` }} />
          </div>
          <div className="mx-auto flex max-w-[720px] items-center gap-2.5 px-4 py-3 sm:gap-3 sm:px-5 md:px-8">
            {step > 0 ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => goTo((step === 2 && singleBarber ? 0 : step - 1) as StepIndex)}
                aria-label="Voltar"
                className="h-12 w-12 shrink-0 px-0"
              >
                <ChevronLeft className="size-5" />
              </Button>
            ) : null}
            <div className="min-w-0 flex-1 text-sm">
              {service ? (
                <>
                  <p className="truncate font-semibold">
                    {service.name}
                    {slot && ` · ${formatTime(slot, tz)}`}
                  </p>
                  <p className="truncate text-muted">
                    {barber ? `${barber.name} · ` : ''}
                    {formatPrice(service.priceCents)}
                  </p>
                </>
              ) : (
                <p className="leading-tight text-muted">Escolha um serviço</p>
              )}
            </div>
            {step === 3 ? (
              <Button type="submit" form="booking" loading={submitting} className="shrink-0 px-5 sm:px-6">
                {submitting ? 'Agendando…' : 'Confirmar'}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={!canContinue}
                onClick={() => goTo((step === 0 && singleBarber ? 2 : step + 1) as StepIndex)}
                className="shrink-0 px-5 sm:px-6"
              >
                Continuar
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function OptionCard({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-4 rounded-card border p-4 text-left transition-all duration-150 active:scale-[0.99]',
        selected ? 'border-brand bg-brand-soft' : 'border-line hover:border-muted',
      )}
    >
      {children}
    </button>
  );
}

function SummaryPill({
  icon,
  onClick,
  active,
  children,
}: {
  icon: React.ReactNode;
  onClick?: () => void;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cx(
        'inline-flex h-8 max-w-[220px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors',
        active ? 'bg-brand text-on-brand' : 'bg-brand-soft text-brand',
      )}
    >
      <span aria-hidden>{icon}</span>
      <span className="truncate">{children}</span>
    </button>
  );
}

function SelectMark({ selected }: { selected: boolean }) {
  return (
    <span
      className={cx(
        'flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
        selected ? 'border-brand bg-brand text-on-brand' : 'border-line',
      )}
    >
      {selected && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
    </span>
  );
}

function Confirmation({ booked, shop, onRestart }: { booked: Booked; shop: PublicShop; onRestart: () => void }) {
  const tz = shop.timezone;
  return (
    <div className="step-next flex flex-col gap-6 border-t border-line px-5 pt-10 text-center md:px-8">
      <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand">
        <CalendarCheck className="size-8" aria-hidden />
      </div>
      <div>
        <h2 className="text-2xl font-bold">Horário agendado!</h2>
        <p className="mt-1 text-muted">Te esperamos na {shop.name}.</p>
      </div>
      <div className="rounded-card bg-surface-muted p-5 text-left">
        <p className="text-[17px] font-semibold">{booked.service}</p>
        <p className="mt-1 text-sm text-muted">com {booked.barber}</p>
        <div className="mt-4 flex items-end justify-between gap-3">
          <p className="text-sm font-medium first-letter:uppercase">
            {formatDayLabel(ymd(new Date(booked.startsAt), tz), { weekday: 'long', day: 'numeric', month: 'long' })}
            <br />
            <span className="text-2xl font-bold">{formatTime(booked.startsAt, tz)}</span>
          </p>
          <p className="text-[17px] font-bold">{formatPrice(booked.priceCents)}</p>
        </div>
      </div>
      <Button variant="secondary" onClick={onRestart}>
        Fazer outro agendamento
      </Button>
    </div>
  );
}
