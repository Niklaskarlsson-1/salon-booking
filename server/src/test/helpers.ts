import { PrismaClient, type Role } from '@prisma/client';
import request from 'supertest';
import { inject } from 'vitest';
import { zonedToUtc } from '@salon/shared';
import { createApp } from '../app.ts';
import { hashPassword } from '../lib/auth.ts';
import { MemoryMailer } from '../lib/mailer.ts';

export const prisma = new PrismaClient({ datasourceUrl: inject('databaseUrl') });

export const PASSWORD = 'hemligt123';

/** Tisdag 1 december 2026 kl. 08:00 svensk tid. */
export const NOW = zonedToUtc('2026-12-01', 8 * 60);
export const TUESDAY = '2026-12-01';
export const WEDNESDAY = '2026-12-02';

export async function resetDb() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Booking", "TimeOff", "WorkingHours", "StylistService", "Stylist", "Service", "Session", "User" CASCADE'
  );
}

/** En app med inställbar klocka och mejl som sparas i en lista. */
export function makeApp(start = NOW, { demo = false } = {}) {
  const clock = { now: start };
  const mailer = new MemoryMailer();
  const app = createApp({ prisma, mailer, now: () => clock.now, rateLimit: false, demo });
  return { app, mailer, clock };
}

let passwordHash: string | undefined;
export async function createUser(email: string, role: Role = 'CUSTOMER', name = email.split('@')[0]) {
  passwordHash ??= await hashPassword(PASSWORD);
  return prisma.user.create({ data: { email, name, role, passwordHash } });
}

/**
 * En liten salong: en tjänst på 30 min och två frisörer som jobbar
 * tisdagar och onsdagar 09–12 och 13–17. Bo jobbar bara på tisdagar.
 */
export async function seedSalon() {
  const service = await prisma.service.create({ data: { id: 'svc-klipp', name: 'Klippning', durationMin: 30, priceSek: 500 } });
  const long = await prisma.service.create({ data: { id: 'svc-farg', name: 'Färgning', durationMin: 90, priceSek: 1400 } });
  const staffUser = await createUser('anna@salong.test', 'STAFF', 'Anna');
  const shifts = (weekday: number) => [
    { weekday, startMin: 9 * 60, endMin: 12 * 60 },
    { weekday, startMin: 13 * 60, endMin: 17 * 60 },
  ];
  const anna = await prisma.stylist.create({
    data: {
      id: 'sty-anna',
      name: 'Anna',
      userId: staffUser.id,
      services: { create: [{ serviceId: service.id }, { serviceId: long.id }] },
      hours: { create: [...shifts(2), ...shifts(3)] },
    },
  });
  const bo = await prisma.stylist.create({
    data: { id: 'sty-bo', name: 'Bo', services: { create: [{ serviceId: service.id }] }, hours: { create: shifts(2) } },
  });
  const customer = await createUser('kund@test.se', 'CUSTOMER', 'Kim');
  const admin = await createUser('admin@salong.test', 'ADMIN', 'Admin');
  return { service, long, anna, bo, customer, admin, staffUser };
}

/** Loggar in och returnerar en agent som skickar med sessionscookien. */
export async function loginAs(app: Parameters<typeof request.agent>[0], email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`Inloggning misslyckades: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

/** Lokal tid som ISO-sträng i UTC, t.ex. at(TUESDAY, '10:00'). */
export function at(date: string, time: string) {
  const [h, m] = time.split(':').map(Number);
  return zonedToUtc(date, h * 60 + m).toISOString();
}
