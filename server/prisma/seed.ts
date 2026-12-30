/**
 * Fyller databasen med en påhittad salong: tjänster, frisörer, scheman och demokonton.
 * Kan köras flera gånger. Exempelbokningar skapas bara om det inte finns några bokningar.
 */
import { PrismaClient, type Role } from '@prisma/client';
import { addDays, holidayName, todayIn, weekdayOf, zonedToUtc } from '@salon/shared';
import { computeSlots } from '../src/lib/availability.ts';
import { hashPassword } from '../src/lib/auth.ts';
import { VISITOR_HOURS } from '../src/lib/demo.ts';
import { isOverlapError } from '../src/lib/errors.ts';

try {
  process.loadEnvFile('.env');
} catch {
  // Använd miljövariablerna.
}

/** Lösenord för alla demokonton. Står även i README. */
export const DEMO_PASSWORD = 'salongen123';

const services = [
  { id: 'svc-herr', name: 'Herrklippning', description: 'Klippning med maskin och sax, inklusive tvätt.', durationMin: 30, priceSek: 450 },
  { id: 'svc-dam', name: 'Damklippning', description: 'Klippning och styling för kort till medellångt hår.', durationMin: 45, priceSek: 650 },
  { id: 'svc-tvatt', name: 'Klippning, tvätt & fön', description: 'Klippning med hårvård, tvätt och fön.', durationMin: 60, priceSek: 795 },
  { id: 'svc-farg', name: 'Färgning', description: 'Helfärg med inpassning och efterbehandling.', durationMin: 90, priceSek: 1450 },
  { id: 'svc-slingor', name: 'Slingor', description: 'Folieslingor för ljusare och mer levande hår.', durationMin: 120, priceSek: 1850 },
  { id: 'svc-skagg', name: 'Skäggtrimning', description: 'Formning av skägg med varm handduk.', durationMin: 20, priceSek: 250 },
  { id: 'svc-barn', name: 'Barnklippning', description: 'För barn upp till 12 år.', durationMin: 30, priceSek: 350 },
];

const weekdays = (from: number, to: number, shifts: [number, number][]) =>
  Array.from({ length: to - from + 1 }, (_, i) => shifts.map(([startMin, endMin]) => ({ weekday: from + i, startMin, endMin }))).flat();
const h = (hours: number) => hours * 60;

const stylists = [
  {
    id: 'sty-elin',
    name: 'Elin Holm',
    title: 'Salongsansvarig',
    bio: 'Klipper kort och långt. Driver salongen sedan 2011.',
    email: 'elin@salongen.test',
    services: ['svc-herr', 'svc-dam', 'svc-tvatt', 'svc-farg', 'svc-slingor', 'svc-barn'],
    hours: [...weekdays(1, 5, [[h(9), h(12)], [h(13), h(18)]]), { weekday: 6, startMin: h(10), endMin: h(15) }],
  },
  {
    id: 'sty-omar',
    name: 'Omar Said',
    title: 'Barberare',
    bio: 'Skägg, fades och korta klippningar.',
    email: 'omar@salongen.test',
    services: ['svc-herr', 'svc-skagg', 'svc-barn', 'svc-dam'],
    hours: weekdays(2, 6, [[h(10), h(14)], [h(14) + 30, h(19)]]),
  },
  {
    id: 'sty-sara',
    name: 'Sara Lind',
    title: 'Färgspecialist',
    bio: 'Färg och slingor. Boka gärna god tid för en större förändring.',
    email: 'sara@salongen.test',
    services: ['svc-dam', 'svc-tvatt', 'svc-farg', 'svc-slingor'],
    hours: weekdays(1, 4, [[h(8), h(16)]]),
  },
];

// Numren är reserverade av PTS för påhittade personer, så de går inte till någon.
const customers = [
  { name: 'Kim Kund', email: 'kund@salongen.test', phone: '070-174 06 05' },
  { name: 'Anna Berg', email: 'anna@exempel.test', phone: '070-174 06 06' },
  { name: 'Johan Ek', email: 'johan@exempel.test', phone: '070-174 06 07' },
  { name: 'Maja Nord', email: 'maja@exempel.test', phone: null },
  { name: 'Ali Hassan', email: 'ali@exempel.test', phone: '070-174 06 08' },
  { name: 'Sofia Lund', email: 'sofia@exempel.test', phone: '070-174 06 09' },
  { name: 'Erik Sand', email: 'erik@exempel.test', phone: null },
  { name: 'Nora Vik', email: 'nora@exempel.test', phone: '070-174 06 10' },
  { name: 'Leo Strand', email: 'leo@exempel.test', phone: '070-174 06 11' },
  { name: 'Ella Dahl', email: 'ella@exempel.test', phone: null },
];

export async function seed(prisma: PrismaClient, now = new Date()) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const upsertUser = (email: string, name: string, role: Role, phone: string | null = null) =>
    prisma.user.upsert({ where: { email }, update: { name, role, phone }, create: { email, name, role, phone, passwordHash } });

  await upsertUser('admin@salongen.test', 'Admin', 'ADMIN');

  for (const [i, s] of services.entries()) {
    await prisma.service.upsert({ where: { id: s.id }, update: {}, create: { ...s, sortOrder: i } });
  }

  for (const s of stylists) {
    const user = await upsertUser(s.email, s.name, 'STAFF');
    const exists = await prisma.stylist.findUnique({ where: { id: s.id } });
    if (exists) continue;
    await prisma.stylist.create({
      data: {
        id: s.id,
        name: s.name,
        title: s.title,
        bio: s.bio,
        userId: user.id,
        services: { create: s.services.map((serviceId) => ({ serviceId })) },
        hours: { create: s.hours },
      },
    });
  }

  const customerIds: string[] = [];
  for (const c of customers) customerIds.push((await upsertUser(c.email, c.name, 'CUSTOMER', c.phone)).id);

  if ((await prisma.booking.count()) === 0) await seedBookings(prisma, customerIds, now);
}

/**
 * Återställer demon: tjänster, scheman och exempelbokningar blir som från början, och
 * konton som besökare har skapat tas bort efter ett dygn. Besökares egna bokningar
 * ligger kvar så länge kontot finns.
 */
export async function resetDemo(prisma: PrismaClient, now = new Date()) {
  // Skapar demokonton och frisörer som saknas.
  await seed(prisma, now);
  await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.user.deleteMany({
    where: { role: 'CUSTOMER', email: { not: { endsWith: '.test' } }, createdAt: { lt: new Date(now.getTime() - VISITOR_HOURS * 3_600_000) } },
  });
  await prisma.$transaction(async (tx) => {
    await tx.booking.deleteMany({ where: { customer: { email: { in: customers.map((c) => c.email) } } } });
    // Tjänster som någon lagt till i demon. De som en besökare har bokat döljs bara.
    const extra = { id: { notIn: services.map((s) => s.id) } };
    await tx.service.deleteMany({ where: { ...extra, bookings: { none: {} } } });
    await tx.service.updateMany({ where: extra, data: { active: false } });
    for (const [i, s] of services.entries()) {
      await tx.service.updateMany({ where: { id: s.id }, data: { ...s, sortOrder: i, active: true } });
    }
    await tx.timeOff.deleteMany({});
    for (const s of stylists) {
      const stylistId = s.id;
      if (!(await tx.stylist.count({ where: { id: stylistId } }))) continue;
      await tx.stylist.update({ where: { id: stylistId }, data: { name: s.name, title: s.title, bio: s.bio } });
      await tx.workingHours.deleteMany({ where: { stylistId } });
      await tx.workingHours.createMany({ data: s.hours.map((x) => ({ ...x, stylistId })) });
      await tx.stylistService.deleteMany({ where: { stylistId } });
      await tx.stylistService.createMany({ data: s.services.map((serviceId) => ({ serviceId, stylistId })) });
    }
  }, { timeout: 30_000 });
  const customerIds = await Promise.all(
    customers.map(async (c) => (await prisma.user.findUniqueOrThrow({ where: { email: c.email }, select: { id: true } })).id)
  );
  await seedBookings(prisma, customerIds, now);
}

/** Exempelbokningar de närmaste dagarna, så att schemat och översikten inte är tomma. */
async function seedBookings(prisma: PrismaClient, customerIds: string[], now: Date) {
  let state = 42;
  const random = () => ((state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];

  const allServices = await prisma.service.findMany();
  const allStylists = await prisma.stylist.findMany({ include: { hours: true, services: true } });
  const busy = new Map(allStylists.map((s) => [s.id, [] as { start: Date; end: Date }[]]));
  // Riktiga besökares bokningar ligger kvar när demon återställs.
  for (const b of await prisma.booking.findMany({ where: { status: 'BOOKED', endsAt: { gt: now } } })) {
    busy.get(b.stylistId)?.push({ start: b.startsAt, end: b.endsAt });
  }
  const today = todayIn(now);
  // Kim Kund (demokontot) får inga exempelbokningar, så att man själv kan prova att boka.
  const others = customerIds.slice(1);

  for (let day = 0; day < 7; day++) {
    const date = addDays(today, day);
    for (const stylist of allStylists) {
      for (let attempt = 0; attempt < 9; attempt++) {
        const serviceId = pick(stylist.services).serviceId;
        const service = allServices.find((x) => x.id === serviceId)!;
        const slots = computeSlots({
          date,
          durationMin: service.durationMin,
          stylists: [{ id: stylist.id, hours: stylist.hours, busy: busy.get(stylist.id)! }],
          now,
        });
        if (slots.length === 0 || random() < 0.25) continue;
        const customerId = pick(others);
        const startsAt = new Date(pick(slots).startsAt);
        const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
        busy.get(stylist.id)!.push({ start: startsAt, end: endsAt });
        try {
          await prisma.booking.create({
            data: { customerId, stylistId: stylist.id, serviceId: service.id, startsAt, endsAt, priceSek: service.priceSek },
          });
        } catch (err) {
          // En besökare hann boka tiden medan demon fylldes på.
          if (!isOverlapError(err)) throw err;
        }
      }
    }
  }

  // Elin är ledig förmiddagen nästa fredag som inte är helgdag, som exempel på ledighet.
  let friday = addDays(today, (5 - weekdayOf(today) + 7) % 7 || 7);
  while (holidayName(friday)) friday = addDays(friday, 7);
  await prisma.timeOff.create({
    data: { stylistId: 'sty-elin', startsAt: zonedToUtc(friday, h(8)), endsAt: zonedToUtc(friday, h(12)), reason: 'Utbildning' },
  });
}

// Kör direkt när filen startas med "tsx prisma/seed.ts".
if (process.argv[1]?.replace(/\\/g, '/').endsWith('prisma/seed.ts')) {
  const prisma = new PrismaClient();
  seed(prisma)
    .then(() => console.log('Databasen är fylld med exempeldata.'))
    .finally(() => prisma.$disconnect());
}
