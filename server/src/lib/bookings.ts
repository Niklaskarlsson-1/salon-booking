import type { Prisma, PrismaClient } from '@prisma/client';
import {
  addDays,
  BOOKING_RULES,
  formatPrice,
  holidayName,
  todayIn,
  toZoned,
  weekdayOf,
  formatMinutes,
  type Booking,
  type DayAvailability,
  type User,
} from '@salon/shared';
import { computeSlots, pickStylist, type Busy, type StylistSchedule } from './availability.ts';
import { HIDDEN_CUSTOMER, hidesCustomer } from './demo.ts';
import { conflict, isOverlapError, notFound } from './errors.ts';
import type { Mailer } from './mailer.ts';

export const bookingInclude = {
  service: { select: { id: true, name: true, durationMin: true } },
  stylist: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true, email: true, phone: true } },
} satisfies Prisma.BookingInclude;

export type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

/** Vem får avboka? Personal och admin alltid, kunden fram till två timmar innan. */
export function canCancel(viewer: User, b: Pick<BookingRow, 'status' | 'startsAt' | 'customerId' | 'stylistId' | 'customer'>, now: Date, demo: boolean) {
  if (b.status !== 'BOOKED' || b.startsAt <= now) return false;
  if (hidesCustomer(viewer, b.customer, demo)) return false;
  if (viewer.role === 'ADMIN') return true;
  if (viewer.role === 'STAFF' && viewer.stylistId === b.stylistId) return true;
  return viewer.id === b.customerId && b.startsAt.getTime() - now.getTime() >= BOOKING_RULES.cancelDeadlineMin * 60_000;
}

export function toBooking(b: BookingRow, viewer: User, now: Date, demo: boolean): Booking {
  const hidden = hidesCustomer(viewer, b.customer, demo);
  return {
    id: b.id,
    startsAt: b.startsAt.toISOString(),
    endsAt: b.endsAt.toISOString(),
    status: b.status,
    priceSek: b.priceSek,
    note: hidden ? '' : b.note,
    service: b.service,
    stylist: b.stylist,
    customer: hidden ? { id: b.customer.id, ...HIDDEN_CUSTOMER } : b.customer,
    canCancel: canCancel(viewer, b, now, demo),
  };
}

/** Datum som går att boka: från i dag och 30 dagar framåt. */
export function isWithinHorizon(date: string, now: Date) {
  const today = todayIn(now);
  return date >= today && date <= addDays(today, BOOKING_RULES.horizonDays);
}

async function schedulesFor(
  db: PrismaClient | Prisma.TransactionClient,
  serviceId: string,
  stylistId: string | undefined,
  from: Date,
  to: Date
): Promise<StylistSchedule[]> {
  const stylists = await db.stylist.findMany({
    where: { active: true, services: { some: { serviceId } }, ...(stylistId ? { id: stylistId } : {}) },
    include: {
      hours: true,
      bookings: { where: { status: 'BOOKED', startsAt: { lt: to }, endsAt: { gt: from } }, select: { startsAt: true, endsAt: true } },
      timeOff: { where: { startsAt: { lt: to }, endsAt: { gt: from } } },
    },
    orderBy: { name: 'asc' },
  });
  return stylists.map((s) => ({
    id: s.id,
    hours: s.hours,
    busy: [
      ...s.bookings.map((b): Busy => ({ start: b.startsAt, end: b.endsAt })),
      ...s.timeOff.map((t): Busy => ({ start: t.startsAt, end: t.endsAt })),
    ],
  }));
}

export async function getAvailability(
  prisma: PrismaClient,
  q: { serviceId: string; stylistId?: string; from: string; days: number },
  now: Date
): Promise<DayAvailability[]> {
  const service = await prisma.service.findFirst({ where: { id: q.serviceId, active: true } });
  if (!service) throw notFound('Tjänsten finns inte.');

  const dates = Array.from({ length: q.days }, (_, i) => addDays(q.from, i));
  // Hämta allt för hela perioden på en gång, med ett dygns marginal åt båda håll för tidszonen.
  const from = new Date(`${addDays(q.from, -1)}T00:00:00Z`);
  const to = new Date(`${addDays(q.from, q.days + 1)}T00:00:00Z`);
  const stylists = await schedulesFor(prisma, service.id, q.stylistId, from, to);

  return dates.map((date) => ({
    date,
    closed: holidayName(date) !== null || !stylists.some((s) => s.hours.some((h) => h.weekday === weekdayOf(date))),
    slots: isWithinHorizon(date, now) ? computeSlots({ date, durationMin: service.durationMin, stylists, now }) : [],
  }));
}

export interface NewBooking {
  serviceId: string;
  stylistId: string | null;
  startsAt: string;
  note: string;
}

/**
 * Skapar en bokning. Kontrollerar att tiden faktiskt är ledig enligt samma regler
 * som visas för kunden, och låter databasens constraint ta hand om fallet där
 * någon annan hann boka samma tid under tiden.
 */
export async function createBooking(prisma: PrismaClient, input: NewBooking, customer: User, now: Date) {
  const service = await prisma.service.findFirst({ where: { id: input.serviceId, active: true } });
  if (!service) throw notFound('Tjänsten finns inte.');

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
  const { date } = toZoned(startsAt);
  if (!isWithinHorizon(date, now)) throw conflict(`Du kan boka upp till ${BOOKING_RULES.horizonDays} dagar framåt.`);

  const active = await prisma.booking.count({ where: { customerId: customer.id, status: 'BOOKED', startsAt: { gt: now } } });
  if (active >= BOOKING_RULES.maxActivePerCustomer) {
    throw conflict(`Du kan ha högst ${BOOKING_RULES.maxActivePerCustomer} kommande bokningar samtidigt.`);
  }

  const dayStart = new Date(`${addDays(date, -1)}T00:00:00Z`);
  const dayEnd = new Date(`${addDays(date, 2)}T00:00:00Z`);
  const stylists = await schedulesFor(prisma, service.id, input.stylistId ?? undefined, dayStart, dayEnd);
  if (input.stylistId && stylists.length === 0) throw notFound('Frisören utför inte den här tjänsten.');

  const slot = computeSlots({ date, durationMin: service.durationMin, stylists, now }).find(
    (s) => s.startsAt === startsAt.toISOString()
  );
  if (!slot) throw conflict('Tiden är inte längre ledig. Välj en annan tid.');

  // Vid "valfri frisör": prova den som har minst bokat först, och nästa om någon hann före.
  const load = new Map(
    stylists.map((s) => [s.id, s.busy.filter((b) => toZoned(b.start).date === date).reduce((sum, b) => sum + (b.end.getTime() - b.start.getTime()) / 60_000, 0)])
  );
  const candidates = [...slot.stylistIds];
  while (candidates.length > 0) {
    const stylistId = pickStylist(candidates, load)!;
    try {
      return await prisma.booking.create({
        data: { customerId: customer.id, stylistId, serviceId: service.id, startsAt, endsAt, priceSek: service.priceSek, note: input.note },
        include: bookingInclude,
      });
    } catch (err) {
      if (!isOverlapError(err)) throw err;
      candidates.splice(candidates.indexOf(stylistId), 1);
    }
  }
  throw conflict('Någon hann boka tiden precis före dig. Välj en annan tid.');
}

function describe(b: BookingRow) {
  const z = toZoned(b.startsAt);
  const day = new Intl.DateTimeFormat('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Stockholm' }).format(b.startsAt);
  return `${b.service.name} hos ${b.stylist.name}\n${day} kl. ${formatMinutes(z.minutes)} (${b.service.durationMin} min)\nPris: ${formatPrice(b.priceSek)}, betalas på plats.`;
}

export async function sendConfirmation(mailer: Mailer, b: BookingRow) {
  await mailer.send({
    to: b.customer.email,
    subject: `Bokningsbekräftelse: ${b.service.name}`,
    text: `Hej ${b.customer.name}!\n\nTack för din bokning.\n\n${describe(b)}\n\nDu kan avboka fram till ${BOOKING_RULES.cancelDeadlineMin / 60} timmar innan under "Mina bokningar".\n\nVälkommen!\nSalongen`,
  });
}

export async function sendCancellation(mailer: Mailer, b: BookingRow, byCustomer: boolean) {
  await mailer.send({
    to: b.customer.email,
    subject: `Avbokad: ${b.service.name}`,
    text: `Hej ${b.customer.name}!\n\n${byCustomer ? 'Din bokning är avbokad.' : 'Tyvärr har salongen behövt avboka din tid.'}\n\n${describe(b)}\n\nVälkommen att boka en ny tid.\nSalongen`,
  });
}
