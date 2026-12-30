import { Router } from 'express';
import { type OpeningHours, type Service, type SiteInfo, type Stylist } from '@salon/shared';
import { availabilityQuerySchema } from '@salon/shared/schemas';
import { getAvailability } from '../lib/bookings.ts';
import { parse } from '../lib/errors.ts';
import type { Ctx } from '../app.ts';

/** Det som syns utan inloggning: tjänster, frisörer, öppettider och lediga tider. */
export function publicRoutes({ prisma, mailer, now }: Ctx) {
  const r = Router();

  r.get('/info', (_req, res) => {
    res.json({ sendsMail: mailer.delivers } satisfies SiteInfo);
  });

  r.get('/services', async (_req, res) => {
    const services = await prisma.service.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
    res.json(services.map(({ sortOrder: _s, ...s }): Service => s));
  });

  r.get('/stylists', async (_req, res) => {
    const stylists = await prisma.stylist.findMany({
      where: { active: true },
      include: { services: { where: { service: { active: true } }, select: { serviceId: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(
      stylists.map((s): Stylist => ({ id: s.id, name: s.name, title: s.title, bio: s.bio, serviceIds: s.services.map((x) => x.serviceId) }))
    );
  });

  /** Salongens öppettider: från första frisörens start till sista frisörens slut varje veckodag. */
  r.get('/opening-hours', async (_req, res) => {
    const hours = await prisma.workingHours.findMany({ where: { stylist: { active: true } } });
    const result: OpeningHours[] = [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
      const day = hours.filter((h) => h.weekday === weekday);
      return day.length
        ? { weekday, startMin: Math.min(...day.map((h) => h.startMin)), endMin: Math.max(...day.map((h) => h.endMin)) }
        : { weekday, startMin: null, endMin: null };
    });
    res.json(result);
  });

  r.get('/availability', async (req, res) => {
    const q = parse(availabilityQuerySchema, req.query);
    res.json(await getAvailability(prisma, q, now()));
  });

  return r;
}
