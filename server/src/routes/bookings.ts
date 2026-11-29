import { Router } from 'express';
import { createBookingSchema } from '@salon/shared';
import { requireUser } from '../lib/auth.ts';
import { bookingInclude, canCancel, createBooking, sendCancellation, sendConfirmation, toBooking } from '../lib/bookings.ts';
import { conflict, forbidden, notFound, parse } from '../lib/errors.ts';
import type { Ctx } from '../app.ts';

export function bookingRoutes({ prisma, mailer, now }: Ctx) {
  const r = Router();
  r.use(requireUser);

  r.post('/', async (req, res) => {
    const input = parse(createBookingSchema, req.body);
    const booking = await createBooking(prisma, input, req.user!, now());
    // Ett mejl som inte går iväg ska inte göra bokningen ogiltig.
    sendConfirmation(mailer, booking).catch((err) => console.error('Kunde inte skicka bekräftelse:', err));
    res.status(201).json(toBooking(booking, req.user!, now()));
  });

  r.get('/mine', async (req, res) => {
    const bookings = await prisma.booking.findMany({
      where: { customerId: req.user!.id },
      include: bookingInclude,
      orderBy: { startsAt: 'desc' },
      take: 50,
    });
    res.json(bookings.map((b) => toBooking(b, req.user!, now())));
  });

  r.get('/:id', async (req, res) => {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: bookingInclude });
    const user = req.user!;
    const allowed =
      booking && (booking.customerId === user.id || user.role === 'ADMIN' || (user.role === 'STAFF' && user.stylistId === booking.stylistId));
    // Svara 404 även när bokningen finns men tillhör någon annan, så att id:n inte går att gissa fram.
    if (!allowed) throw notFound('Bokningen finns inte.');
    res.json(toBooking(booking, user, now()));
  });

  r.post('/:id/cancel', async (req, res) => {
    const user = req.user!;
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: bookingInclude });
    const involved =
      booking && (booking.customerId === user.id || user.role === 'ADMIN' || (user.role === 'STAFF' && user.stylistId === booking.stylistId));
    if (!involved) throw notFound('Bokningen finns inte.');
    if (booking.status === 'CANCELLED') throw conflict('Bokningen är redan avbokad.');
    if (!canCancel(user, booking, now())) {
      throw booking.customerId === user.id && booking.startsAt > now()
        ? conflict('Det är för sent att avboka på nätet. Ring salongen.')
        : forbidden('Bokningen kan inte avbokas.');
    }
    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED', cancelledAt: now() },
      include: bookingInclude,
    });
    sendCancellation(mailer, updated, booking.customerId === user.id).catch((err) => console.error('Kunde inte skicka avbokning:', err));
    res.json(toBooking(updated, user, now()));
  });

  return r;
}
