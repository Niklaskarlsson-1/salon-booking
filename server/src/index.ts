import { PrismaClient } from '@prisma/client';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resetDemo } from '../prisma/seed.ts';
import { createApp } from './app.ts';
import { mailerFromEnv } from './lib/mailer.ts';

try {
  process.loadEnvFile('.env');
} catch {
  // Ingen .env-fil. I drift kommer inställningarna från miljövariabler.
}

const production = process.env.NODE_ENV === 'production';
// Sätt DEMO_MODE=false om appen ska användas på riktigt.
const demo = process.env.DEMO_MODE !== 'false';
const prisma = new PrismaClient();
const here = path.dirname(fileURLToPath(import.meta.url));

const app = createApp({
  prisma,
  mailer: mailerFromEnv(),
  secureCookies: production,
  demo,
  clientDist: path.resolve(here, '../../client/dist'),
});

// Under utveckling körs API:t alltid på 3001, dit Vite skickar vidare anropen.
// I drift bestämmer värden porten via PORT.
const port = process.argv.includes('--dev') ? 3001 : Number(process.env.PORT ?? 3001);
const server = app.listen(port, () => console.log(`Servern körs på http://localhost:${port}`));

// Återställ demon vid start och därefter en gång per dygn. Inte under utveckling, där man vill ha kvar sin data.
if (production && demo) {
  const reset = () => resetDemo(prisma).catch((err) => console.error('Kunde inte återställa demon:', err));
  void reset();
  setInterval(reset, 24 * 3_600_000).unref();
}

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
