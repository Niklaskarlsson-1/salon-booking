export * from './holidays.ts';
export * from './time.ts';

// ---------------------------------------------------------------------------
// Affärsregler som både klient och server följer
// ---------------------------------------------------------------------------

export const BOOKING_RULES = {
  /** Lediga tider börjar var 15:e minut. */
  slotStepMin: 15,
  /** En tjänsts längd anges i hela femtal minuter. */
  durationStepMin: 5,
  /** Man kan boka upp till 30 dagar framåt. */
  horizonDays: 30,
  /** En tid måste bokas minst en timme i förväg. */
  minNoticeMin: 60,
  /** Kunder kan avboka fram till två timmar innan. */
  cancelDeadlineMin: 120,
  /** Max antal kommande bokningar per kund. */
  maxActivePerCustomer: 3,
  /** Hur många dagar tillgänglighet kan hämtas för åt gången. */
  maxDaysPerRequest: 14,
} as const;

export const ROLES = ['CUSTOMER', 'STAFF', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const BOOKING_STATUSES = ['BOOKED', 'CANCELLED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const WEEKDAYS = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag'] as const;

// ---------------------------------------------------------------------------
// Data som API:et skickar
// ---------------------------------------------------------------------------

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  /** Satt om användaren är frisör. */
  stylistId: string | null;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  priceSek: number;
  active: boolean;
}

export interface Stylist {
  id: string;
  name: string;
  title: string;
  bio: string;
  serviceIds: string[];
}

export interface WorkingHours {
  weekday: number;
  startMin: number;
  endMin: number;
}

export interface TimeOff {
  id: string;
  startsAt: string;
  endsAt: string;
  reason: string;
}

export interface StylistDetails extends Stylist {
  active: boolean;
  hours: WorkingHours[];
  timeOff: TimeOff[];
}

export interface Slot {
  /** ISO-tidpunkt i UTC. */
  startsAt: string;
  /** Lokal tid, t.ex. '09:15'. */
  time: string;
  /** Frisörer som är lediga just då. */
  stylistIds: string[];
}

export interface DayAvailability {
  date: string;
  /** Helgdag, eller en dag då ingen av frisörerna arbetar. */
  closed: boolean;
  slots: Slot[];
}

export interface Booking {
  id: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  priceSek: number;
  note: string;
  service: { id: string; name: string; durationMin: number };
  stylist: { id: string; name: string };
  customer: { id: string; name: string; email: string; phone: string | null };
  /** Om den inloggade användaren får avboka just nu. */
  canCancel: boolean;
}

export interface OpeningHours {
  weekday: number;
  /** null = stängt */
  startMin: number | null;
  endMin: number | null;
}

/** Hur just den här installationen är inställd. */
export interface SiteInfo {
  /** Falskt när ingen mejlserver är inställd, som i demon. */
  sendsMail: boolean;
}

export interface Overview {
  today: { bookings: number; revenueSek: number };
  /** I dag och sex dagar framåt. */
  next7Days: { bookings: number; revenueSek: number; cancelled: number };
  newCustomers30d: number;
  /** Andel av arbetstiden som är bokad de kommande sju dagarna, per frisör. */
  utilisation: { stylistId: string; name: string; bookedMin: number; workingMin: number }[];
  upcoming: Booking[];
}

/** En dags schema för personalen: frisörerna, deras arbetstid och bokningar. */
export interface ScheduleDay {
  date: string;
  stylists: { id: string; name: string; hours: WorkingHours[]; timeOff: TimeOff[] }[];
  bookings: Booking[];
}

export interface ApiErrorBody {
  error: string;
  /** Fel per fält, för formulär. */
  fields?: Record<string, string>;
}

export function formatPrice(sek: number): string {
  return `${sek.toLocaleString('sv-SE')} kr`;
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
