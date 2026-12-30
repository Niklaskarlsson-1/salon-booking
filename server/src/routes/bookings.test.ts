import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { at, createUser, loginAs, makeApp, prisma, resetDb, seedSalon, TUESDAY, WEDNESDAY } from '../test/helpers.ts';

beforeEach(resetDb);

describe('lediga tider', () => {
  it('visar tider för alla frisörer som utför tjänsten', async () => {
    await seedSalon();
    const { app } = makeApp();
    const res = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: TUESDAY, days: 2 });

    expect(res.status).toBe(200);
    const [tue, wed] = res.body;
    expect(tue.date).toBe(TUESDAY);
    expect(tue.slots[0]).toMatchObject({ time: '09:00', stylistIds: ['sty-anna', 'sty-bo'] });
    // Bo jobbar inte på onsdagar.
    expect(wed.slots.every((s: { stylistIds: string[] }) => s.stylistIds.join() === 'sty-anna')).toBe(true);
  });

  it('kan filtreras på frisör', async () => {
    await seedSalon();
    const { app } = makeApp();
    const res = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: TUESDAY, days: 1, stylistId: 'sty-bo' });
    expect(res.body[0].slots[0].stylistIds).toEqual(['sty-bo']);
  });

  it('visar inga tider bakåt i tiden eller för långt fram', async () => {
    await seedSalon();
    const { app } = makeApp();
    const past = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: '2026-11-24', days: 1 });
    const far = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: '2027-01-05', days: 1 });
    expect(past.body[0].slots).toEqual([]);
    expect(far.body[0].slots).toEqual([]);
  });

  it('tar bort tider när frisören är ledig', async () => {
    const { bo, anna } = await seedSalon();
    await prisma.timeOff.createMany({
      data: [anna, bo].map((s) => ({ stylistId: s.id, startsAt: new Date(at(TUESDAY, '09:00')), endsAt: new Date(at(TUESDAY, '12:00')) })),
    });
    const { app } = makeApp();
    const res = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: TUESDAY, days: 1 });
    expect(res.body[0].slots[0].time).toBe('13:00');
  });

  it('säger om dagen är stängd eller bara fullbokad', async () => {
    const { anna, bo } = await seedSalon();
    await prisma.timeOff.createMany({
      data: [anna, bo].map((s) => ({ stylistId: s.id, startsAt: new Date(at(TUESDAY, '00:00')), endsAt: new Date(at(WEDNESDAY, '00:00')) })),
    });
    const { app } = makeApp();
    const res = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: TUESDAY, days: 3 });
    expect(res.body.map((d: { closed: boolean }) => d.closed)).toEqual([false, false, true]);
  });

  it('talar om ifall mejl skickas', async () => {
    const { app } = makeApp();
    expect((await request(app).get('/api/info')).body).toEqual({ sendsMail: true });
  });

  it('validerar frågan', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/availability').query({ serviceId: 'x', from: '2026-13-01', days: 99 });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields).sort()).toEqual(['days', 'from']);
  });
});

describe('bokning', () => {
  it('kräver inloggning', async () => {
    await seedSalon();
    const { app } = makeApp();
    const res = await request(app).post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: null, startsAt: at(TUESDAY, '10:00') });
    expect(res.status).toBe(401);
  });

  it('bokar en ledig tid och skickar en bekräftelse', async () => {
    await seedSalon();
    const { app, mailer } = makeApp();
    const agent = await loginAs(app, 'kund@test.se');

    const res = await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-bo', startsAt: at(TUESDAY, '10:00'), note: 'Kort i nacken' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      startsAt: at(TUESDAY, '10:00'),
      endsAt: at(TUESDAY, '10:30'),
      priceSek: 500,
      note: 'Kort i nacken',
      stylist: { name: 'Bo' },
      canCancel: true,
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({ to: 'kund@test.se', subject: 'Bokningsbekräftelse: Klippning' });
    expect(mailer.sent[0].text).toContain('tisdag 1 december kl. 10:00');
  });

  it('tar bort den bokade tiden från de lediga', async () => {
    await seedSalon();
    const { app } = makeApp();
    const agent = await loginAs(app, 'kund@test.se');
    await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-bo', startsAt: at(TUESDAY, '10:00') });

    const res = await request(app).get('/api/availability').query({ serviceId: 'svc-klipp', from: TUESDAY, days: 1, stylistId: 'sty-bo' });
    const times = res.body[0].slots.map((s: { time: string }) => s.time);
    expect(times).not.toContain('09:45');
    expect(times).not.toContain('10:00');
    expect(times).not.toContain('10:15');
    expect(times).toContain('10:30');
  });

  it('nekar en tid som redan är bokad', async () => {
    await seedSalon();
    await createUser('annan@test.se');
    const { app } = makeApp();
    const first = await loginAs(app, 'kund@test.se');
    const second = await loginAs(app, 'annan@test.se');
    const body = { serviceId: 'svc-klipp', stylistId: 'sty-bo', startsAt: at(TUESDAY, '10:00') };

    expect((await first.post('/api/bookings').send(body)).status).toBe(201);
    const res = await second.post('/api/bookings').send(body);
    expect(res.status).toBe(409);
  });

  it('släpper bara igenom en av två samtidiga bokningar av samma tid', async () => {
    await seedSalon();
    const emails = ['a@test.se', 'b@test.se', 'c@test.se', 'd@test.se', 'e@test.se'];
    for (const email of emails) await createUser(email);
    const { app } = makeApp();
    const agents = await Promise.all(emails.map((e) => loginAs(app, e)));
    const body = { serviceId: 'svc-klipp', stylistId: 'sty-bo', startsAt: at(TUESDAY, '11:00') };

    const results = await Promise.all(agents.map((a) => a.post('/api/bookings').send(body)));

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(await prisma.booking.count()).toBe(1);
  });

  it('väljer den minst bokade frisören vid "valfri frisör"', async () => {
    await seedSalon();
    const { app } = makeApp();
    const agent = await loginAs(app, 'kund@test.se');

    const first = await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: null, startsAt: at(TUESDAY, '09:00') });
    const second = await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: null, startsAt: at(TUESDAY, '14:00') });

    expect(first.body.stylist.name).toBe('Anna');
    expect(second.body.stylist.name).toBe('Bo');
  });

  it('räknar med frisörernas befintliga bokningar när en väljs', async () => {
    const { anna, bo, customer } = await seedSalon();
    const { app } = makeApp();
    const agent = await loginAs(app, 'kund@test.se');
    // Bo har redan en timme bokad, Anna är helt ledig.
    await prisma.booking.create({
      data: { customerId: customer.id, stylistId: bo.id, serviceId: 'svc-klipp', startsAt: new Date(at(TUESDAY, '15:00')), endsAt: new Date(at(TUESDAY, '16:00')), priceSek: 0 },
    });

    const res = await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: null, startsAt: at(TUESDAY, '09:00') });
    expect(res.body.stylist.id).toBe(anna.id);
  });

  it('nekar tider som inte går att boka', async () => {
    await seedSalon();
    const { app } = makeApp();
    const agent = await loginAs(app, 'kund@test.se');
    const book = (startsAt: string, serviceId = 'svc-klipp') => agent.post('/api/bookings').send({ serviceId, stylistId: 'sty-anna', startsAt });

    // Mindre än en timme kvar (klockan är 08:00).
    expect((await book(at(TUESDAY, '08:45'))).status).toBe(409);
    // Under lunchrasten.
    expect((await book(at(TUESDAY, '12:00'))).status).toBe(409);
    // Ryms inte före lunch (90 min från 11:00).
    expect((await book(at(TUESDAY, '11:00'), 'svc-farg')).status).toBe(409);
    // Inte på en kvart.
    expect((await book(at(TUESDAY, '10:05'))).status).toBe(409);
    // För långt fram.
    expect((await book(at('2027-01-05', '10:00'))).status).toBe(409);
    // Frisören utför inte tjänsten.
    expect((await agent.post('/api/bookings').send({ serviceId: 'svc-farg', stylistId: 'sty-bo', startsAt: at(TUESDAY, '10:00') })).status).toBe(404);
  });

  it('begränsar antalet kommande bokningar per kund', async () => {
    await seedSalon();
    const { app } = makeApp();
    const agent = await loginAs(app, 'kund@test.se');
    for (const time of ['09:00', '10:00', '11:00']) {
      expect((await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(WEDNESDAY, time) })).status).toBe(201);
    }
    const res = await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(WEDNESDAY, '14:00') });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('högst 3');
  });
});

describe('mina bokningar och avbokning', () => {
  async function bookedByCustomer() {
    const salon = await seedSalon();
    const ctx = makeApp();
    const agent = await loginAs(ctx.app, 'kund@test.se');
    const res = await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(TUESDAY, '14:00') });
    return { ...salon, ...ctx, agent, booking: res.body };
  }

  it('listar kundens egna bokningar', async () => {
    const { agent, booking } = await bookedByCustomer();
    const res = await agent.get('/api/bookings/mine');
    expect(res.body.map((b: { id: string }) => b.id)).toEqual([booking.id]);
  });

  it('låter kunden avboka i god tid', async () => {
    const { agent, booking, mailer } = await bookedByCustomer();
    const res = await agent.post(`/api/bookings/${booking.id}/cancel`).send({});

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');
    await new Promise((r) => setTimeout(r, 10));
    expect(mailer.sent.at(-1)?.subject).toBe('Avbokad: Klippning');
  });

  it('gör tiden ledig igen efter avbokning', async () => {
    const { agent, booking } = await bookedByCustomer();
    await agent.post(`/api/bookings/${booking.id}/cancel`).send({});
    const again = await agent.post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(TUESDAY, '14:00') });
    expect(again.status).toBe(201);
  });

  it('nekar avbokning på nätet mindre än två timmar innan', async () => {
    const { agent, booking, clock } = await bookedByCustomer();
    clock.now = new Date(at(TUESDAY, '12:30'));

    expect((await agent.get('/api/bookings/mine')).body[0].canCancel).toBe(false);
    const res = await agent.post(`/api/bookings/${booking.id}/cancel`).send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('för sent');
  });

  it('låter personalen avboka även sent', async () => {
    const { app, booking, clock } = await bookedByCustomer();
    clock.now = new Date(at(TUESDAY, '13:30'));
    const staff = await loginAs(app, 'anna@salong.test');
    expect((await staff.post(`/api/bookings/${booking.id}/cancel`).send({})).status).toBe(200);
  });

  it('visar inte andras bokningar', async () => {
    const { app, booking } = await bookedByCustomer();
    await createUser('nyfiken@test.se');
    const other = await loginAs(app, 'nyfiken@test.se');

    expect((await other.get(`/api/bookings/${booking.id}`)).status).toBe(404);
    expect((await other.post(`/api/bookings/${booking.id}/cancel`).send({})).status).toBe(404);
    expect((await other.get('/api/bookings/mine')).body).toEqual([]);
  });

  it('låter inte en annan frisör avboka', async () => {
    const { app, booking, bo } = await bookedByCustomer();
    const boUser = await createUser('bo@salong.test', 'STAFF', 'Bo');
    await prisma.stylist.update({ where: { id: bo.id }, data: { userId: boUser.id } });
    const agent = await loginAs(app, 'bo@salong.test');
    expect((await agent.post(`/api/bookings/${booking.id}/cancel`).send({})).status).toBe(404);
  });
});
