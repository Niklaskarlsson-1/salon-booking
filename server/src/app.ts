import cookieParser from 'cookie-parser';
import express, { type RequestHandler } from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { loadUser } from './lib/auth.ts';
import { errorHandler, HttpError } from './lib/errors.ts';
import type { Mailer } from './lib/mailer.ts';
import { adminRoutes, scheduleRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { bookingRoutes } from './routes/bookings.ts';
import { publicRoutes } from './routes/public.ts';

export interface AppDeps {
  prisma: PrismaClient;
  mailer: Mailer;
  /** Klockan. Kan bytas ut i tester. */
  now?: () => Date;
  /** Secure-flagga på cookies, för HTTPS i drift. */
  secureCookies?: boolean;
  /** Begränsning av antalet inloggningsförsök. Stängs av i tester. */
  rateLimit?: boolean;
  /** Demoläge: publika demokonton får inte se eller ändra riktiga besökares bokningar. På om inget annat anges. */
  demo?: boolean;
  /** Mapp med den byggda React-appen, som servern då också levererar. */
  clientDist?: string;
}

export type Ctx = Required<Omit<AppDeps, 'clientDist'>>;

/**
 * Skydd mot CSRF: anrop som ändrar något måste skickas som JSON. Ett formulär på
 * en annan webbplats kan inte skicka JSON utan att webbläsaren först frågar servern,
 * och tillsammans med SameSite-cookies stoppar det förfalskade anrop.
 * (DELETE kan inte skickas från en annan webbplats utan den frågan, så det behöver inte kontrolleras.)
 */
const requireJson: RequestHandler = (req, _res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    throw new HttpError(415, 'Anropet måste skickas som JSON.');
  }
  next();
};

export function createApp(deps: AppDeps) {
  const ctx: Ctx = {
    prisma: deps.prisma,
    mailer: deps.mailer,
    now: deps.now ?? (() => new Date()),
    secureCookies: deps.secureCookies ?? false,
    rateLimit: deps.rateLimit ?? true,
    demo: deps.demo ?? true,
  };

  const app = express();
  // Render och liknande ligger bakom en proxy. Behövs för rätt IP i rate limiting.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '20kb' }));
  app.use(cookieParser());

  const api = express.Router();
  api.use(requireJson);
  api.use(loadUser(ctx.prisma, ctx.now));
  api.get('/health', (_req, res) => res.json({ ok: true }));
  api.use('/auth', authRoutes(ctx));
  api.use('/bookings', bookingRoutes(ctx));
  api.use('/schedule', scheduleRoutes(ctx));
  api.use('/admin', adminRoutes(ctx));
  api.use(publicRoutes(ctx));
  api.use(() => {
    throw new HttpError(404, 'Finns inte.');
  });
  app.use('/api', api);

  if (deps.clientDist && existsSync(deps.clientDist)) {
    const dist = deps.clientDist;
    // Filerna i assets får nytt namn när innehållet ändras, så webbläsaren kan spara dem länge.
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }), (_req, res) => {
      res.sendStatus(404);
    });
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    // Alla andra adresser hanteras av React Router.
    app.get('/{*path}', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
