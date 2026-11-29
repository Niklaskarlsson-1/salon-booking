import { z } from 'zod';
import { isDateString } from './time.ts';

export * from './time.ts';

// ---------------------------------------------------------------------------
// Affärsregler som både klient och server följer
// ---------------------------------------------------------------------------

export const BOOKING_RULES = {
  /** Lediga tider börjar var 15:e minut. */
  slotStepMin: 15,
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

// ---------------------------------------------------------------------------
// Validering (samma regler i formulär och på servern)
// ---------------------------------------------------------------------------

const email = z.string().trim().toLowerCase().pipe(z.email('Ange en giltig e-postadress.'));
const date = z.string().refine(isDateString, 'Ogiltigt datum.');
const id = z.string().min(1);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Ange ditt namn.').max(60, 'Namnet är för långt.'),
  email,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s-]{7,20}$/, 'Ange ett giltigt telefonnummer.')
    .or(z.literal(''))
    .optional()
    .transform((v) => (v ? v : null)),
  password: z.string().min(8, 'Lösenordet måste vara minst 8 tecken.').max(100),
});
export type RegisterInput = z.input<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Ange ditt lösenord.'),
});
export type LoginInput = z.input<typeof loginSchema>;

export const availabilityQuerySchema = z.object({
  serviceId: id,
  stylistId: id.optional(),
  from: date,
  days: z.coerce.number().int().min(1).max(BOOKING_RULES.maxDaysPerRequest).default(7),
});

export const createBookingSchema = z.object({
  serviceId: id,
  /** null = valfri frisör */
  stylistId: id.nullable(),
  startsAt: z.iso.datetime({ message: 'Ogiltig tid.' }),
  note: z.string().trim().max(300, 'Meddelandet får vara högst 300 tecken.').default(''),
});
export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Ange ett namn.').max(60),
  description: z.string().trim().max(200).default(''),
  durationMin: z.coerce
    .number()
    .int()
    .min(BOOKING_RULES.slotStepMin, `Minst ${BOOKING_RULES.slotStepMin} minuter.`)
    .max(480, 'Högst 8 timmar.')
    .refine((v) => v % BOOKING_RULES.slotStepMin === 0, `Måste vara jämnt delbart med ${BOOKING_RULES.slotStepMin}.`),
  priceSek: z.coerce.number().int('Ange ett heltal.').min(0, 'Priset kan inte vara negativt.').max(100_000),
  active: z.boolean().default(true),
});
export type ServiceInput = z.input<typeof serviceSchema>;

export const workingHoursSchema = z
  .array(
    z
      .object({
        weekday: z.number().int().min(1).max(7),
        startMin: z.number().int().min(0).max(24 * 60),
        endMin: z.number().int().min(0).max(24 * 60),
      })
      .refine((h) => h.endMin > h.startMin, 'Sluttiden måste vara efter starttiden.')
  )
  .max(28)
  .refine((list) => {
    // Pass samma dag får inte överlappa varandra.
    const sorted = [...list].sort((a, b) => a.weekday - b.weekday || a.startMin - b.startMin);
    return sorted.every((h, i) => i === 0 || sorted[i - 1].weekday !== h.weekday || sorted[i - 1].endMin <= h.startMin);
  }, 'Arbetspassen överlappar varandra.');

export const timeOffSchema = z
  .object({
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    reason: z.string().trim().max(100).default(''),
  })
  .refine((t) => new Date(t.endsAt) > new Date(t.startsAt), { message: 'Slutet måste vara efter starten.', path: ['endsAt'] });

export const stylistServicesSchema = z.object({ serviceIds: z.array(id).max(50) });

/** Gör om zod-fel till ett meddelande per fält, för att visa i formulär. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    out[key] ??= issue.message;
  }
  return out;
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
