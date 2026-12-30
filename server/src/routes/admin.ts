import { Router } from 'express';
import { z } from 'zod';
import {
  addDays,
  holidayName,
  isDateString,
  todayIn,
  weekdayOf,
  zonedToUtc,
  type Overview,
  type ScheduleDay,
  type Service,
  type StylistDetails,
} from '@salon/shared';
import { serviceSchema, stylistServicesSchema, timeOffSchema, workingHoursSchema } from '@salon/shared/schemas';
import { requireRole } from '../lib/auth.ts';
import { bookingInclude, toBooking } from '../lib/bookings.ts';
import { badRequest, notFound, parse } from '../lib/errors.ts';
import type { Ctx } from '../app.ts';

const minutesBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 60_000;

/** Dagsschema för personalen. Frisörer ser bara sitt eget, admin ser alla. */
export function scheduleRoutes({ prisma, now, demo }: Ctx) {
  const r = Router();
  r.use(requireRole('STAFF', 'ADMIN'));

  r.get('/', async (req, res) => {
    const q = parse(z.object({ date: z.string().refine(isDateString, 'Ogiltigt datum.'), stylistId: z.string().optional() }), req.query);
    const user = req.user!;
    const stylistId = user.role === 'STAFF' ? user.stylistId : q.stylistId;
    if (user.role === 'STAFF' && !stylistId) throw notFound('Ditt konto är inte kopplat till någon frisör.');

    const from = zonedToUtc(q.date, 0);
    const to = zonedToUtc(addDays(q.date, 1), 0);
    const stylists = await prisma.stylist.findMany({
      where: stylistId ? { id: stylistId } : { active: true },
      include: { hours: true, timeOff: { where: { startsAt: { lt: to }, endsAt: { gt: from } } } },
      orderBy: { name: 'asc' },
    });
    const bookings = await prisma.booking.findMany({
      where: { status: 'BOOKED', startsAt: { gte: from, lt: to }, stylistId: { in: stylists.map((s) => s.id) } },
      include: bookingInclude,
      orderBy: { startsAt: 'asc' },
    });
    const weekday = weekdayOf(q.date);
    const holiday = holidayName(q.date) !== null;

    const body: ScheduleDay = {
      date: q.date,
      stylists: stylists.map((s) => ({
        id: s.id,
        name: s.name,
        hours: s.hours.filter((h) => !holiday && h.weekday === weekday).map(({ weekday, startMin, endMin }) => ({ weekday, startMin, endMin })),
        timeOff: s.timeOff.map((t) => ({ id: t.id, startsAt: t.startsAt.toISOString(), endsAt: t.endsAt.toISOString(), reason: t.reason })),
      })),
      bookings: bookings.map((b) => toBooking(b, user, now(), demo)),
    };
    res.json(body);
  });

  return r;
}

export function adminRoutes({ prisma, now, demo }: Ctx) {
  const r = Router();
  r.use(requireRole('ADMIN'));

  r.get('/overview', async (req, res) => {
    const current = now();
    const today = todayIn(current);
    const range = (from: string, days: number) => ({ gte: zonedToUtc(from, 0), lt: zonedToUtc(addDays(from, days), 0) });

    // De kommande sju dagarna (i dag inräknad) säger mer om läget än en kalendervecka,
    // som på en söndag redan nästan är slut.
    const [todays, upcomingWeek, cancelled, newCustomers, stylists, upcoming] = await Promise.all([
      prisma.booking.findMany({ where: { status: 'BOOKED', startsAt: range(today, 1) }, select: { priceSek: true } }),
      prisma.booking.findMany({ where: { status: 'BOOKED', startsAt: range(today, 7) }, select: { priceSek: true, stylistId: true, startsAt: true, endsAt: true } }),
      prisma.booking.count({ where: { status: 'CANCELLED', startsAt: range(today, 7) } }),
      prisma.user.count({ where: { role: 'CUSTOMER', createdAt: { gte: new Date(current.getTime() - 30 * 86_400_000) } } }),
      prisma.stylist.findMany({ where: { active: true }, include: { hours: true }, orderBy: { name: 'asc' } }),
      prisma.booking.findMany({ where: { status: 'BOOKED', startsAt: { gte: current } }, include: bookingInclude, orderBy: { startsAt: 'asc' }, take: 8 }),
    ]);

    const openWeekdays = Array.from({ length: 7 }, (_, i) => addDays(today, i))
      .filter((date) => !holidayName(date))
      .map(weekdayOf);

    const sum = (list: { priceSek: number }[]) => list.reduce((s, b) => s + b.priceSek, 0);
    const body: Overview = {
      today: { bookings: todays.length, revenueSek: sum(todays) },
      next7Days: { bookings: upcomingWeek.length, revenueSek: sum(upcomingWeek), cancelled },
      newCustomers30d: newCustomers,
      utilisation: stylists.map((s) => ({
        stylistId: s.id,
        name: s.name,
        // Sju dagar i följd innehåller varje veckodag en gång. Helgdagar räknas bort.
        workingMin: s.hours.filter((h) => openWeekdays.includes(h.weekday)).reduce((m, h) => m + h.endMin - h.startMin, 0),
        bookedMin: upcomingWeek.filter((b) => b.stylistId === s.id).reduce((m, b) => m + minutesBetween(b.startsAt, b.endsAt), 0),
      })),
      upcoming: upcoming.map((b) => toBooking(b, req.user!, current, demo)),
    };
    res.json(body);
  });

  // --- Tjänster -------------------------------------------------------------

  r.get('/services', async (_req, res) => {
    const services = await prisma.service.findMany({ orderBy: [{ active: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }] });
    res.json(services.map(({ sortOrder: _s, ...s }): Service => s));
  });

  r.post('/services', async (req, res) => {
    const input = parse(serviceSchema, req.body);
    const last = await prisma.service.aggregate({ _max: { sortOrder: true } });
    const { sortOrder: _s, ...service } = await prisma.service.create({ data: { ...input, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
    res.status(201).json(service satisfies Service);
  });

  r.patch('/services/:id', async (req, res) => {
    const input = parse(serviceSchema.partial(), req.body);
    const existing = await prisma.service.findUnique({ where: { id: req.params.id } });
    if (!existing) throw notFound('Tjänsten finns inte.');
    // Tjänster tas aldrig bort, bara inaktiveras, eftersom gamla bokningar pekar på dem.
    const { sortOrder: _s, ...service } = await prisma.service.update({ where: { id: existing.id }, data: input });
    res.json(service satisfies Service);
  });

  // --- Personal -------------------------------------------------------------

  async function stylistDetails(id?: string): Promise<StylistDetails[]> {
    const stylists = await prisma.stylist.findMany({
      where: id ? { id } : {},
      include: {
        services: { select: { serviceId: true } },
        hours: { orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] },
        timeOff: { where: { endsAt: { gt: now() } }, orderBy: { startsAt: 'asc' } },
      },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    return stylists.map((s) => ({
      id: s.id,
      name: s.name,
      title: s.title,
      bio: s.bio,
      active: s.active,
      serviceIds: s.services.map((x) => x.serviceId),
      hours: s.hours.map(({ weekday, startMin, endMin }) => ({ weekday, startMin, endMin })),
      timeOff: s.timeOff.map((t) => ({ id: t.id, startsAt: t.startsAt.toISOString(), endsAt: t.endsAt.toISOString(), reason: t.reason })),
    }));
  }

  async function requireStylist(id: string) {
    const stylist = await prisma.stylist.findUnique({ where: { id } });
    if (!stylist) throw notFound('Frisören finns inte.');
    return stylist;
  }

  r.get('/stylists', async (_req, res) => {
    res.json(await stylistDetails());
  });

  r.put('/stylists/:id/hours', async (req, res) => {
    const hours = parse(workingHoursSchema, req.body);
    const stylist = await requireStylist(req.params.id);
    // Byt ut hela veckoschemat i en transaktion, så att det aldrig är halvt uppdaterat.
    await prisma.$transaction([
      prisma.workingHours.deleteMany({ where: { stylistId: stylist.id } }),
      prisma.workingHours.createMany({ data: hours.map((h) => ({ ...h, stylistId: stylist.id })) }),
    ]);
    res.json((await stylistDetails(stylist.id))[0]);
  });

  r.put('/stylists/:id/services', async (req, res) => {
    const { serviceIds } = parse(stylistServicesSchema, req.body);
    const stylist = await requireStylist(req.params.id);
    const found = await prisma.service.count({ where: { id: { in: serviceIds } } });
    if (found !== new Set(serviceIds).size) throw badRequest('En eller flera tjänster finns inte.');
    await prisma.$transaction([
      prisma.stylistService.deleteMany({ where: { stylistId: stylist.id } }),
      prisma.stylistService.createMany({ data: [...new Set(serviceIds)].map((serviceId) => ({ serviceId, stylistId: stylist.id })) }),
    ]);
    res.json((await stylistDetails(stylist.id))[0]);
  });

  r.post('/stylists/:id/time-off', async (req, res) => {
    const input = parse(timeOffSchema, req.body);
    const stylist = await requireStylist(req.params.id);
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    const created = await prisma.timeOff.create({ data: { stylistId: stylist.id, startsAt, endsAt, reason: input.reason } });
    // Befintliga bokningar ligger kvar. Admin får veta hur många som krockar och kan flytta eller avboka dem.
    const conflicting = await prisma.booking.count({
      where: { stylistId: stylist.id, status: 'BOOKED', startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
    });
    res.status(201).json({
      timeOff: { id: created.id, startsAt: created.startsAt.toISOString(), endsAt: created.endsAt.toISOString(), reason: created.reason },
      conflictingBookings: conflicting,
    });
  });

  r.delete('/time-off/:id', async (req, res) => {
    const { count } = await prisma.timeOff.deleteMany({ where: { id: req.params.id } });
    if (count === 0) throw notFound('Ledigheten finns inte.');
    res.status(204).end();
  });

  return r;
}
