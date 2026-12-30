import { beforeEach, describe, expect, it } from 'vitest';
import { holidayName, todayIn, zonedToUtc } from '@salon/shared';
import { createUser, NOW, prisma, resetDb } from '../src/test/helpers.ts';
import { resetDemo, seed } from './seed.ts';

beforeEach(resetDb);

describe('exempeldata', () => {
  it('skapar salongen, demokonton och bokningar utan krockar', async () => {
    await seed(prisma, NOW);

    expect(await prisma.service.count()).toBe(7);
    expect(await prisma.stylist.count()).toBe(3);
    const roles = await prisma.user.groupBy({ by: ['role'], _count: true });
    expect(Object.fromEntries(roles.map((r) => [r.role, r._count]))).toEqual({ ADMIN: 1, STAFF: 3, CUSTOMER: 10 });
    expect(await prisma.booking.count()).toBeGreaterThan(30);
    // Demokunden ska kunna boka själv, utan att redan ha nått maxgränsen.
    expect(await prisma.booking.count({ where: { customer: { email: 'kund@salongen.test' } } })).toBe(0);
  });

  it('lägger inga bokningar på helgdagar', async () => {
    const newYear = zonedToUtc('2026-12-30', 8 * 60);
    await seed(prisma, newYear);
    const dates = (await prisma.booking.findMany()).map((b) => todayIn(b.startsAt));
    expect(new Set(dates)).toContain('2026-12-30');
    expect(dates.filter(holidayName)).toEqual([]);
  });

  it('kan köras flera gånger utan att skapa dubletter', async () => {
    await seed(prisma, NOW);
    const bookings = await prisma.booking.count();
    await seed(prisma, NOW);

    expect(await prisma.user.count()).toBe(14);
    expect(await prisma.booking.count()).toBe(bookings);
  });
});

describe('återställning av demon', () => {
  const hours = (n: number) => new Date(NOW.getTime() - n * 3_600_000);

  it('återställer ändrade priser och scheman och tar bort tillagda tjänster', async () => {
    await seed(prisma, NOW);
    await prisma.service.update({ where: { id: 'svc-herr' }, data: { priceSek: 1, name: 'Hackad', active: false } });
    await prisma.service.create({ data: { name: 'Skräp', durationMin: 30, priceSek: 1 } });
    await prisma.workingHours.deleteMany({ where: { stylistId: 'sty-omar' } });

    await resetDemo(prisma, NOW);

    expect(await prisma.service.findUnique({ where: { id: 'svc-herr' } })).toMatchObject({ name: 'Herrklippning', priceSek: 450, active: true });
    expect(await prisma.service.count()).toBe(7);
    expect(await prisma.workingHours.count({ where: { stylistId: 'sty-omar' } })).toBeGreaterThan(0);
    expect(await prisma.booking.count()).toBeGreaterThan(20);
  });

  it('klarar en databas där demokonton saknas', async () => {
    await seed(prisma, NOW);
    await prisma.booking.deleteMany();
    await prisma.user.deleteMany({ where: { role: 'CUSTOMER' } });
    await resetDemo(prisma, NOW);
    expect(await prisma.booking.count()).toBeGreaterThan(20);
  });

  it('tar bort besökares konton efter ett dygn men behåller nya och deras bokningar', async () => {
    await seed(prisma, NOW);
    await prisma.booking.deleteMany();
    const old = await createUser('gammal@example.com');
    const fresh = await createUser('ny@example.com');
    await prisma.user.update({ where: { id: old.id }, data: { createdAt: hours(25) } });
    await prisma.user.update({ where: { id: fresh.id }, data: { createdAt: hours(1) } });
    const startsAt = new Date(NOW.getTime() + 26 * 3_600_000);
    const booking = { stylistId: 'sty-elin', serviceId: 'svc-herr', startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000), priceSek: 450 };
    await prisma.booking.create({ data: { ...booking, customerId: fresh.id } });

    await resetDemo(prisma, NOW);

    expect(await prisma.user.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.booking.count({ where: { customerId: fresh.id } })).toBe(1);
    expect(await prisma.user.count({ where: { role: 'ADMIN' } })).toBe(1);
  });
});
