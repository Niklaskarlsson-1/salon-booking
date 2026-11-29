import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { at, loginAs, makeApp, prisma, resetDb, seedSalon, TUESDAY, WEDNESDAY } from '../test/helpers.ts';

beforeEach(resetDb);

describe('behörighet', () => {
  it('stänger ute kunder och utloggade från admin', async () => {
    await seedSalon();
    const { app } = makeApp();
    const customer = await loginAs(app, 'kund@test.se');
    const staff = await loginAs(app, 'anna@salong.test');

    expect((await request(app).get('/api/admin/overview')).status).toBe(401);
    expect((await customer.get('/api/admin/overview')).status).toBe(403);
    expect((await staff.get('/api/admin/overview')).status).toBe(403);
    expect((await customer.get('/api/schedule').query({ date: TUESDAY })).status).toBe(403);
  });
});

describe('schema', () => {
  async function withBookings() {
    const salon = await seedSalon();
    const ctx = makeApp();
    const customer = await loginAs(ctx.app, 'kund@test.se');
    await customer.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(TUESDAY, '10:00') });
    await customer.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-bo', startsAt: at(TUESDAY, '11:00') });
    return { ...salon, ...ctx };
  }

  it('visar alla frisörers bokningar för admin', async () => {
    const { app } = await withBookings();
    const admin = await loginAs(app, 'admin@salong.test');
    const res = await admin.get('/api/schedule').query({ date: TUESDAY });

    expect(res.status).toBe(200);
    expect(res.body.stylists.map((s: { name: string }) => s.name)).toEqual(['Anna', 'Bo']);
    expect(res.body.stylists[0].hours).toHaveLength(2);
    expect(res.body.bookings).toHaveLength(2);
    expect(res.body.bookings[0].customer).toMatchObject({ name: 'Kim', email: 'kund@test.se' });
  });

  it('visar bara frisörens egna bokningar för personal', async () => {
    const { app } = await withBookings();
    const staff = await loginAs(app, 'anna@salong.test');
    // Försöker se Bos schema, men får sitt eget.
    const res = await staff.get('/api/schedule').query({ date: TUESDAY, stylistId: 'sty-bo' });

    expect(res.body.stylists.map((s: { name: string }) => s.name)).toEqual(['Anna']);
    expect(res.body.bookings.map((b: { stylist: { name: string } }) => b.stylist.name)).toEqual(['Anna']);
  });
});

describe('översikt', () => {
  it('summerar dagens bokningar och de kommande sju dagarna', async () => {
    await seedSalon();
    const { app } = makeApp();
    const customer = await loginAs(app, 'kund@test.se');
    await customer.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(TUESDAY, '10:00') });
    const wed = await customer.post('/api/bookings').send({ serviceId: 'svc-farg', stylistId: 'sty-anna', startsAt: at(WEDNESDAY, '09:00') });
    await customer.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-bo', startsAt: at(TUESDAY, '15:00') });
    await customer.post(`/api/bookings/${wed.body.id}/cancel`).send({});

    const admin = await loginAs(app, 'admin@salong.test');
    const res = await admin.get('/api/admin/overview');

    expect(res.body.today).toEqual({ bookings: 2, revenueSek: 1000 });
    expect(res.body.next7Days).toEqual({ bookings: 2, revenueSek: 1000, cancelled: 1 });
    // Anna jobbar 2 dagar × 7 timmar och har 30 min bokat.
    expect(res.body.utilisation.find((u: { name: string }) => u.name === 'Anna')).toMatchObject({ workingMin: 840, bookedMin: 30 });
    expect(res.body.upcoming).toHaveLength(2);
  });
});

describe('tjänster', () => {
  it('skapar, ändrar och inaktiverar en tjänst', async () => {
    await seedSalon();
    const { app } = makeApp();
    const admin = await loginAs(app, 'admin@salong.test');

    const created = await admin.post('/api/admin/services').send({ name: 'Skägg', durationMin: 15, priceSek: 200 });
    expect(created.status).toBe(201);

    const updated = await admin.patch(`/api/admin/services/${created.body.id}`).send({ priceSek: 250 });
    expect(updated.body).toMatchObject({ name: 'Skägg', priceSek: 250 });

    await admin.patch(`/api/admin/services/${created.body.id}`).send({ active: false });
    const pub = await request(app).get('/api/services');
    expect(pub.body.map((s: { name: string }) => s.name)).not.toContain('Skägg');
    expect((await admin.get('/api/admin/services')).body.map((s: { name: string }) => s.name)).toContain('Skägg');
  });

  it('validerar tjänster', async () => {
    await seedSalon();
    const { app } = makeApp();
    const admin = await loginAs(app, 'admin@salong.test');
    const res = await admin.post('/api/admin/services').send({ name: '', durationMin: 25, priceSek: -5 });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields).sort()).toEqual(['durationMin', 'name', 'priceSek']);
  });

  it('behåller priset på gamla bokningar när priset ändras', async () => {
    await seedSalon();
    const { app } = makeApp();
    const customer = await loginAs(app, 'kund@test.se');
    const booking = await customer.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(TUESDAY, '10:00') });
    const admin = await loginAs(app, 'admin@salong.test');
    await admin.patch('/api/admin/services/svc-klipp').send({ priceSek: 9999 });

    expect((await customer.get(`/api/bookings/${booking.body.id}`)).body.priceSek).toBe(500);
  });
});

describe('personal', () => {
  it('byter arbetstider och påverkar lediga tider direkt', async () => {
    await seedSalon();
    const { app } = makeApp();
    const admin = await loginAs(app, 'admin@salong.test');

    const res = await admin.put('/api/admin/stylists/sty-bo/hours').send([{ weekday: 3, startMin: 16 * 60, endMin: 18 * 60 }]);
    expect(res.status).toBe(200);
    expect(res.body.hours).toEqual([{ weekday: 3, startMin: 960, endMin: 1080 }]);

    const slots = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: WEDNESDAY, days: 1, stylistId: 'sty-bo' });
    expect(slots.body[0].slots[0].time).toBe('16:00');
  });

  it('nekar överlappande arbetspass', async () => {
    await seedSalon();
    const { app } = makeApp();
    const admin = await loginAs(app, 'admin@salong.test');
    const res = await admin.put('/api/admin/stylists/sty-bo/hours').send([
      { weekday: 1, startMin: 540, endMin: 720 },
      { weekday: 1, startMin: 700, endMin: 900 },
    ]);
    expect(res.status).toBe(400);
  });

  it('lägger in ledighet och säger till om den krockar med bokningar', async () => {
    await seedSalon();
    const { app } = makeApp();
    const customer = await loginAs(app, 'kund@test.se');
    await customer.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(WEDNESDAY, '10:00') });
    const admin = await loginAs(app, 'admin@salong.test');

    const res = await admin
      .post('/api/admin/stylists/sty-anna/time-off')
      .send({ startsAt: at(WEDNESDAY, '09:00'), endsAt: at(WEDNESDAY, '17:00'), reason: 'Sjuk' });
    expect(res.status).toBe(201);
    expect(res.body.conflictingBookings).toBe(1);

    const slots = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: WEDNESDAY, days: 1 });
    expect(slots.body[0].slots).toEqual([]);

    expect((await admin.delete(`/api/admin/time-off/${res.body.timeOff.id}`)).status).toBe(204);
    expect(await prisma.timeOff.count()).toBe(0);
  });

  it('ändrar vilka tjänster en frisör utför', async () => {
    await seedSalon();
    const { app } = makeApp();
    const admin = await loginAs(app, 'admin@salong.test');
    const res = await admin.put('/api/admin/stylists/sty-bo/services').send({ serviceIds: ['svc-klipp', 'svc-farg'] });
    expect(res.body.serviceIds.sort()).toEqual(['svc-farg', 'svc-klipp']);
    expect((await admin.put('/api/admin/stylists/sty-bo/services').send({ serviceIds: ['finns-inte'] })).status).toBe(400);
  });
});
