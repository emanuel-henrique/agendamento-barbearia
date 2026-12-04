export type AppointmentStatus = 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELED' | 'NO_SHOW';

export interface Service {
  id: string;
  name: string;
  durationMin: number;
  priceCents: number;
  active?: boolean;
}

export interface WorkingHour {
  weekday: number;
  startMin: number;
  endMin: number;
}

export interface Barber {
  id: string;
  name: string;
  active?: boolean;
  workingHours?: WorkingHour[];
  /** Folgas que ainda não acabaram (datas AAAA-MM-DD) */
  timeOffs?: TimeOff[];
}

export interface TimeOff {
  id: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

export interface PublicShop {
  name: string;
  slug: string;
  phone: string | null;
  address: string | null;
  timezone: string;
  brandColor: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  maxDaysAhead: number;
  services: Service[];
  barbers: Barber[];
}

export interface Appointment {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  priceCents: number;
  notes: string | null;
  /** Coberto pelo plano mensal do cliente */
  subscriptionId: string | null;
  customer: { id: string; name: string; phone: string | null };
  service: { id: string; name: string };
  barber: { id: string; name: string };
}

export type Role = 'OWNER' | 'BARBER' | 'PLATFORM';

/** Resposta de /auth/me: o dono da plataforma não tem barbearia */
export interface MeResponse {
  user: { id: string; name: string; email: string; role: Role };
  assisted: boolean;
  tenant: { id: string; name: string; slug: string; timezone: string; brandColor: string; logoUrl: string | null } | null;
}

/** Sessão dentro do painel de uma barbearia */
export interface Me extends MeResponse {
  user: MeResponse['user'] & { role: 'OWNER' | 'BARBER' };
  tenant: NonNullable<MeResponse['tenant']>;
}

export interface ShopSettings {
  name: string;
  slug: string;
  phone: string | null;
  address: string | null;
  brandColor: string;
  /** De quantos em quantos minutos os horários aparecem para o cliente */
  slotStepMin: number;
  logoUrl: string | null;
  bannerUrl: string | null;
}
