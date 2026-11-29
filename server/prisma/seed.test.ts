import { beforeEach, describe, expect, it } from 'vitest';
import { NOW, prisma, resetDb } from '../src/test/helpers.ts';
import { seed } from './seed.ts';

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

  it('kan köras flera gånger utan att skapa dubletter', async () => {
    await seed(prisma, NOW);
    const bookings = await prisma.booking.count();
    await seed(prisma, NOW);

    expect(await prisma.user.count()).toBe(14);
    expect(await prisma.booking.count()).toBe(bookings);
  });
});
