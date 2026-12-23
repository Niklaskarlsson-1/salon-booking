import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { RequestHandler, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Role, User } from '@salon/shared';
import { forbidden, unauthorized } from './errors.ts';

export const SESSION_COOKIE = 'sid';
export const SESSION_DAYS = 30;

// ---------------------------------------------------------------------------
// Lösenord: scrypt från Node, med slumpat salt per användare.
// ---------------------------------------------------------------------------

const KEY_LENGTH = 64;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, KEY_LENGTH, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key)))
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, keyB64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64');
  const actual = await scryptAsync(password, Buffer.from(saltB64, 'base64'));
  // Jämförelse i konstant tid, så att svarstiden inte avslöjar något.
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Jämförs mot när e-postadressen inte finns, så att inloggningen tar lika lång tid ändå. */
export const DUMMY_HASH = `scrypt$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(KEY_LENGTH).toString('base64')}`;

// ---------------------------------------------------------------------------
// Sessioner: slumpad token i en httpOnly-cookie. Databasen sparar bara dess hash.
// ---------------------------------------------------------------------------

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createSession(prisma: PrismaClient, userId: string, now: Date) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  // Passa på att städa bort inloggningar som gått ut.
  await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date, secure: boolean) {
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure, expires: expiresAt, path: '/' });
}

export async function deleteSession(prisma: PrismaClient, token: string) {
  await prisma.session.deleteMany({ where: { id: hashToken(token) } });
}

type DbUser = { id: string; name: string; email: string; phone: string | null; role: Role; stylist: { id: string } | null };

export function toUser(u: DbUser): User {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, stylistId: u.stylist?.id ?? null };
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

/** Läser sessionscookien och sätter req.user om den är giltig. Kräver inte inloggning. */
export function loadUser(prisma: PrismaClient, now: () => Date): RequestHandler {
  return async (req, _res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || !token) return next();
    const session = await prisma.session.findUnique({
      where: { id: hashToken(token) },
      include: { user: { include: { stylist: { select: { id: true } } } } },
    });
    if (session && session.expiresAt > now()) req.user = toUser(session.user);
    next();
  };
}

export const requireUser: RequestHandler = (req, _res, next) => {
  if (!req.user) throw unauthorized();
  next();
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
