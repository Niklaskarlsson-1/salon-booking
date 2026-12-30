import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { loginSchema, registerSchema } from '@salon/shared/schemas';
import {
  createSession,
  deleteSession,
  DUMMY_HASH,
  hashPassword,
  SESSION_COOKIE,
  setSessionCookie,
  toUser,
  verifyPassword,
} from '../lib/auth.ts';
import { HttpError, parse } from '../lib/errors.ts';
import type { Ctx } from '../app.ts';

export function authRoutes({ prisma, now, secureCookies, rateLimit: limit }: Ctx) {
  const r = Router();

  // Begränsa antalet försök, så att lösenord inte kan gissas i stor skala.
  const limiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => !limit,
    handler: (_req, res) => res.status(429).json({ error: 'För många försök. Vänta en stund och försök igen.' }),
  });

  r.post('/register', limiter, async (req, res) => {
    const input = parse(registerSchema, req.body);
    if (await prisma.user.findUnique({ where: { email: input.email } })) {
      throw new HttpError(409, 'Det finns redan ett konto med den e-postadressen.', { email: 'Adressen används redan.' });
    }
    const user = await prisma.user.create({
      data: { name: input.name, email: input.email, phone: input.phone, passwordHash: await hashPassword(input.password) },
      include: { stylist: { select: { id: true } } },
    });
    const session = await createSession(prisma, user.id, now());
    setSessionCookie(res, session.token, session.expiresAt, secureCookies);
    res.status(201).json(toUser(user));
  });

  r.post('/login', limiter, async (req, res) => {
    const input = parse(loginSchema, req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email }, include: { stylist: { select: { id: true } } } });
    // Kör alltid en lösenordskontroll, så att svarstiden inte avslöjar vilka adresser som finns.
    const ok = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'Fel e-postadress eller lösenord.');
    const session = await createSession(prisma, user.id, now());
    setSessionCookie(res, session.token, session.expiresAt, secureCookies);
    res.json(toUser(user));
  });

  r.post('/logout', async (req, res) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string') await deleteSession(prisma, token);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.status(204).end();
  });

  r.get('/me', (req, res) => {
    res.json(req.user ?? null);
  });

  return r;
}

