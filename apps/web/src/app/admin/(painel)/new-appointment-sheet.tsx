'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, Clock, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import { brandStyle } from '@/lib/brand';
import { formatDayLabel, formatPhone, formatPrice, formatTime, normalizeName, ymd } from '@/lib/format';
import type { Barber, Service } from '@/lib/types';
import { MonthCalendar } from '@/components/calendar';
import { Sheet } from '@/components/sheet';
import { PhoneInput } from '@/components/phone-input';
import { Button, Chip, ErrorText, Field, Input, cx, inputClass } from '@/components/ui';
import { useMe } from './admin-context';

interface Customer {
  id: string;
  name: string;
  phone: string | null;
}

/** Converte data + hora local da barbearia em ISO com o offset correto do fuso */
function toZonedIso(date: string, time: string, timeZone: string) {
  // descobre o offset do fuso naquele dia (ex.: -03:00)
  const probe = new Date(`${date}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).formatToParts(probe);
  const offset = parts.find((p) => p.type === 'timeZoneName')?.value.replace('GMT', '') || '+00:00';
  return `${date}T${time}:00${offset}`;
}

export function NewAppointmentSheet({
  open,
  onClose,
  defaultDate,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  defaultDate: string;
  onCreated: (date: string) => void;
}) {
  const { tenant } = useMe();
  const tz = tenant.timezone;
  const today = ymd(new Date(), tz);

  const [options, setOptions] = useState<{ services: Service[]; barbers: Barber[] } | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  // Cadastro escolhido no autocompletar: o agendamento entra no histórico dele
  const [picked, setPicked] = useState<Customer | null>(null);
  const [suggestions, setSuggestions] = useState<Customer[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [service, setService] = useState<Service | null>(null);
  const [barber, setBarber] = useState<Barber | null>(null);
  const [date, setDate] = useState(defaultDate);
  const [showCalendar, setShowCalendar] = useState(false);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [custom, setCustom] = useState(false);
  const [customTime, setCustomTime] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const justPicked = useRef(false);

  // Ao abrir: reseta o formulário e carrega serviços/barbeiros
  useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setPicked(null);
    setService(null);
    setSlot(null);
    setCustom(false);
    setCustomTime('');
    setNotes('');
    setError('');
    setDate(defaultDate);
    setShowCalendar(false);
    api<{ services: Service[]; barbers: Barber[] }>('/admin/appointments/options')
      .then((o) => {
        setOptions(o);
        setBarber(o.barbers.length === 1 ? o.barbers[0]! : null);
      })
      .catch((e) => setError(e.message));
  }, [open, defaultDate]);

  // Autocompletar cliente
  useEffect(() => {
    if (justPicked.current) {
      justPicked.current = false;
      return;
    }
    if (name.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(() => {
      api<{ customers: Customer[] }>(`/admin/customers?q=${encodeURIComponent(name.trim())}`)
        .then((r) => setSuggestions(r.customers))
        .catch(() => setSuggestions([]));
    }, 250);
    return () => clearTimeout(t);
  }, [name]);

  // Horários livres
  useEffect(() => {
    setSlot(null);
    if (!open || !service || !barber) {
      setSlots(null);
      return;
    }
    let cancelled = false;
    setSlots(null);
    const qs = new URLSearchParams({ serviceId: service.id, barberId: barber.id, date });
    api<{ slots: string[] }>(`/admin/appointments/availability?${qs}`)
      .then((r) => !cancelled && setSlots(r.slots))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [open, service, barber, date]);

  function pickCustomer(c: Customer) {
    justPicked.current = true;
    setPicked(c);
    setName(c.name);
    setPhone(c.phone ? formatPhone(c.phone) : '');
    setSuggestions([]);
    setShowSuggestions(false);
  }

  // Nome digitado igual ao de um cliente que já existe: sugere usar o cadastro (para não duplicar)
  const sameName = !picked ? suggestions.filter((c) => normalizeName(c.name) === normalizeName(name)) : [];

  const startsAt = custom ? (customTime ? toZonedIso(date, customTime, tz) : null) : slot;
  const ready = name.trim().length >= 2 && service && barber && startsAt;

  async function submit() {
    if (!ready) return;
    setSaving(true);
    setError('');
    try {
      await api('/admin/appointments', {
        method: 'POST',
        body: JSON.stringify({
          serviceId: service!.id,
          barberId: barber!.id,
          startsAt,
          customer: { id: picked?.id, name: name.trim(), phone },
          notes: notes.trim() || undefined,
        }),
      });
      onCreated(date);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao agendar');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Novo agendamento"
      style={brandStyle(tenant.brandColor)}
      footer={
        <div className="flex flex-col gap-2">
          <ErrorText>{error}</ErrorText>
          <Button onClick={submit} disabled={!ready || saving} className="w-full">
            {saving
              ? 'Agendando…'
              : startsAt && service
                ? `Agendar ${custom ? customTime : formatTime(startsAt, tz)} · ${formatPrice(service.priceCents)}`
                : 'Agendar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Cliente */}
        <div className="relative flex flex-col gap-3">
          <Field label="Cliente">
            <input
              className={inputClass}
              placeholder="Nome ou telefone de quem já veio"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                // Mexeu no nome: deixa de ser o cliente escolhido
                if (picked) {
                  setPicked(null);
                  setPhone('');
                }
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              autoComplete="off"
              required
            />
          </Field>
          {picked && (
            <p className="-mt-1.5 flex items-center gap-1.5 text-xs text-success">
              <Check className="size-3.5" aria-hidden /> Cliente cadastrado: o atendimento entra no histórico dele
            </p>
          )}
          {!showSuggestions && sameName.length > 0 && (
            <div className="-mt-1.5 rounded-control bg-warning-soft px-3 py-2 text-xs text-warning">
              Já existe {sameName.length === 1 ? 'um cliente' : `${sameName.length} clientes`} com esse nome.{' '}
              {sameName.map((c) => (
                <button key={c.id} type="button" onClick={() => pickCustomer(c)} className="mr-2 font-semibold underline underline-offset-2">
                  Usar {c.phone ? formatPhone(c.phone) : 'cadastro sem WhatsApp'}
                </button>
              ))}
            </div>
          )}
          {showSuggestions && suggestions.length > 0 && (
            <ul className="absolute top-[74px] right-0 left-0 z-10 overflow-hidden rounded-control border border-line bg-surface shadow-lg">
              {suggestions.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pickCustomer(c)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-muted"
                  >
                    <UserRound className="size-4 text-muted" aria-hidden />
                    <span className="flex-1 truncate font-medium">{c.name}</span>
                    {c.phone && <span className="text-[13px] text-muted">{formatPhone(c.phone)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <PhoneInput label="WhatsApp (opcional)" value={phone} onChange={setPhone} autoComplete="off" />
        </div>

        {/* Serviço */}
        <div>
          <p className="mb-2 text-[13px] font-medium">Serviço</p>
          {!options && <div className="h-12 animate-pulse rounded-chip bg-surface-muted" />}
          <div className="grid grid-cols-2 gap-2">
            {options?.services.map((s) => (
              <Chip key={s.id} selected={service?.id === s.id} onClick={() => setService(s)} className="px-3 py-2.5 text-left">
                <span className="block truncate">{s.name}</span>
                <span className="block text-xs font-normal text-muted">
                  {s.durationMin} min · {formatPrice(s.priceCents)}
                </span>
              </Chip>
            ))}
          </div>
        </div>

        {/* Barbeiro */}
        {options && options.barbers.length > 1 && (
          <div>
            <p className="mb-2 text-[13px] font-medium">Barbeiro</p>
            <div className="flex flex-wrap gap-2">
              {options.barbers.map((b) => (
                <Chip key={b.id} selected={barber?.id === b.id} onClick={() => setBarber(b)} className="h-10 px-4">
                  {b.name}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {/* Data */}
        <div>
          <p className="mb-2 text-[13px] font-medium">Data</p>
          <button
            type="button"
            onClick={() => setShowCalendar((v) => !v)}
            aria-expanded={showCalendar}
            className={cx(inputClass, 'flex items-center gap-2 text-left')}
          >
            <CalendarDays className="size-5 text-muted" aria-hidden />
            <span className="flex-1 first-letter:uppercase">
              {date === today ? 'Hoje, ' : ''}
              {formatDayLabel(date, { weekday: date === today ? undefined : 'long', day: 'numeric', month: 'long' })}
            </span>
            <ChevronDown className={cx('size-5 text-muted transition-transform', showCalendar && 'rotate-180')} aria-hidden />
          </button>
          {showCalendar && (
            <div className="mt-2 rounded-card border border-line p-2">
              <MonthCalendar
                value={date}
                today={today}
                onChange={(d) => {
                  setDate(d);
                  setShowCalendar(false);
                }}
              />
            </div>
          )}
        </div>

        {/* Horário */}
        {service && barber && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[13px] font-medium">Horário</p>
              <button type="button" onClick={() => setCustom((v) => !v)} className="text-[13px] font-semibold text-brand">
                {custom ? 'Ver horários livres' : 'Encaixe (outro horário)'}
              </button>
            </div>
            {custom ? (
              <div className="flex flex-col gap-1.5">
                <div className="relative">
                  <Clock className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
                  <input type="time" step={300} value={customTime} onChange={(e) => setCustomTime(e.target.value)} className={cx(inputClass, 'pl-10')} aria-label="Horário do encaixe" />
                </div>
                <p className="text-xs text-muted">Pode ser fora do expediente. Só não pode sobrepor outro atendimento.</p>
              </div>
            ) : slots === null ? (
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="h-11 animate-pulse rounded-chip bg-surface-muted" />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <p className="rounded-control bg-surface-muted px-3 py-3 text-sm text-muted">
                Sem horários livres no expediente. Use <strong className="text-ink">Encaixe</strong> para marcar mesmo assim.
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {slots.map((s) => (
                  <Chip key={s} selected={slot === s} onClick={() => setSlot(s)} className="h-11">
                    {formatTime(s, tz)}
                  </Chip>
                ))}
              </div>
            )}
          </div>
        )}

        <Input label="Observação (opcional)" placeholder="Ex.: prefere máquina 2" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
      </div>
    </Sheet>
  );
}
