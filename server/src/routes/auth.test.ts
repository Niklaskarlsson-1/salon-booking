import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createUser, makeApp, PASSWORD, prisma, resetDb } from '../test/helpers.ts';

beforeEach(resetDb);

describe('registrering', () => {
  it('skapar ett kundkonto och loggar in direkt', async () => {
    const { app } = makeApp();
    const agent = request.agent(app);

    const res = await agent
      .post('/api/auth/register')
      .send({ name: 'Kim Kund', email: ' Kim@Exempel.se ', phone: '070-123 45 67', password: 'langtlosen' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Kim Kund', email: 'kim@exempel.se', role: 'CUSTOMER' });
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(res.headers['set-cookie'][0]).toMatch(/sid=.+HttpOnly/);
    expect((await agent.get('/api/auth/me')).body.email).toBe('kim@exempel.se');
  });

  it('sparar inte lösenordet i klartext', async () => {
    const { app } = makeApp();
    await request(app).post('/api/auth/register').send({ name: 'Kim', email: 'kim@exempel.se', password: 'langtlosen' });
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'kim@exempel.se' } });
    expect(user.passwordHash).not.toContain('langtlosen');
    expect(user.passwordHash).toMatch(/^scrypt\$/);
  });

  it('ger fel per fält vid ogiltiga uppgifter', async () => {
    const { app } = makeApp();
    const res = await request(app).post('/api/auth/register').send({ name: 'K', email: 'inte-en-adress', password: 'kort' });

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields).sort()).toEqual(['email', 'name', 'password']);
  });

  it('nekar en e-postadress som redan används', async () => {
    const { app } = makeApp();
    await createUser('kim@exempel.se');
    const res = await request(app).post('/api/auth/register').send({ name: 'Kim', email: 'kim@exempel.se', password: 'langtlosen' });

    expect(res.status).toBe(409);
    expect(res.body.fields.email).toBeDefined();
  });

  it('kan inte användas för att skapa en admin', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Hackare', email: 'h@exempel.se', password: 'langtlosen', role: 'ADMIN' });
    expect(res.body.role).toBe('CUSTOMER');
  });
});

describe('inloggning', () => {
  it('loggar in med rätt lösenord', async () => {
    const { app } = makeApp();
    await createUser('kim@exempel.se');
    const res = await request(app).post('/api/auth/login').send({ email: 'KIM@exempel.se', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.email).toBe('kim@exempel.se');
  });

  it('ger samma svar för fel lösenord som för okänd adress', async () => {
    const { app } = makeApp();
    await createUser('kim@exempel.se');
    const wrong = await request(app).post('/api/auth/login').send({ email: 'kim@exempel.se', password: 'fel-losen' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'okand@exempel.se', password: 'fel-losen' });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('loggar ut och tar bort sessionen', async () => {
    const { app } = makeApp();
    await createUser('kim@exempel.se');
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'kim@exempel.se', password: PASSWORD });

    expect((await agent.post('/api/auth/logout').send({})).status).toBe(204);
    expect((await agent.get('/api/auth/me')).body).toBeNull();
    expect(await prisma.session.count()).toBe(0);
  });

  it('godtar inte en utgången session', async () => {
    const { app, clock } = makeApp();
    await createUser('kim@exempel.se');
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'kim@exempel.se', password: PASSWORD });

    clock.now = new Date(clock.now.getTime() + 31 * 86_400_000);
    expect((await agent.get('/api/auth/me')).body).toBeNull();
  });

  it('kräver JSON för anrop som ändrar något (skydd mot CSRF)', async () => {
    const { app } = makeApp();
    const res = await request(app).post('/api/auth/login').type('form').send({ email: 'kim@exempel.se', password: PASSWORD });
    expect(res.status).toBe(415);
  });
});
