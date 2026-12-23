import { beforeEach, describe, expect, it } from 'vitest';
import { at, createUser, loginAs, makeApp, NOW, prisma, resetDb, seedSalon, TUESDAY } from '../test/helpers.ts';

beforeEach(resetDb);

/** En riktig besökare och en demokund har bokat var sin tid. Alla kan logga in som admin. */
async function setup() {
  await seedSalon();
  await createUser('demo@salong.test', 'CUSTOMER', 'Demokund');
  const { app, mailer } = makeApp(NOW, { demo: true });
  const book = async (email: string, time: string) =>
    (await (await loginAs(app, email)).post('/api/bookings').send({ serviceId: 'svc-klipp', stylistId: 'sty-anna', startsAt: at(TUESDAY, time), note: 'Allergisk mot parfym' })).body;
  const visitor = await book('kund@test.se', '10:00');
  const demo = await book('demo@salong.test', '11:00');
  mailer.sent.length = 0;
  return { app, mailer, visitor, demo };
}

describe('publika demokonton', () => {
  it.each(['admin@salong.test', 'anna@salong.test'])('%s ser inte uppgifter om riktiga besökare', async (email) => {
    const { app, visitor } = await setup();
    const agent = await loginAs(app, email);
    const responses = [
      (await agent.get('/api/schedule').query({ date: TUESDAY })).body,
      (await agent.get(`/api/bookings/${visitor.id}`)).body,
      ...(email.startsWith('admin') ? [(await agent.get('/api/admin/overview')).body] : []),
    ];
    for (const body of responses) {
      const text = JSON.stringify(body);
      expect(text).toContain('Besökare');
      expect(text).not.toContain('kund@test.se');
      expect(text).not.toContain('"Kim"');
    }
    expect(responses[1].note).toBe('');
    expect(JSON.stringify(responses[0])).toContain('Demokund');
  });

  it('kan inte avboka en riktig besökares tid, men väl demokundens', async () => {
    const { app, mailer, visitor, demo } = await setup();
    const admin = await loginAs(app, 'admin@salong.test');
    expect((await admin.post(`/api/bookings/${visitor.id}/cancel`).send({})).status).toBe(403);
    expect(mailer.sent).toHaveLength(0);
    expect((await admin.post(`/api/bookings/${demo.id}/cancel`).send({})).status).toBe(200);
  });

  it('låter besökaren se och avboka sin egen tid', async () => {
    const { app, visitor } = await setup();
    const me = await loginAs(app, 'kund@test.se');
    const res = await me.get(`/api/bookings/${visitor.id}`);
    expect(res.body).toMatchObject({ customer: { email: 'kund@test.se' }, note: 'Allergisk mot parfym', canCancel: true });
    expect((await me.post(`/api/bookings/${visitor.id}/cancel`).send({})).status).toBe(200);
  });
});

describe('avbokning', () => {
  it('avbokar en gång och skickar ett mejl även vid två samtidiga anrop', async () => {
    const { app, mailer, demo } = await setup();
    const admin = await loginAs(app, 'admin@salong.test');
    const res = await Promise.all([1, 2].map(() => admin.post(`/api/bookings/${demo.id}/cancel`).send({})));
    expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(mailer.sent).toHaveLength(1);
    expect(await prisma.booking.count({ where: { status: 'CANCELLED' } })).toBe(1);
  });
});
