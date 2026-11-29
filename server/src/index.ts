import { PrismaClient } from '@prisma/client';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { mailerFromEnv } from './lib/mailer.ts';

try {
  process.loadEnvFile('.env');
} catch {
  // Ingen .env-fil. I drift kommer inställningarna från miljövariabler.
}

const production = process.env.NODE_ENV === 'production';
const prisma = new PrismaClient();
const here = path.dirname(fileURLToPath(import.meta.url));

const app = createApp({
  prisma,
  mailer: mailerFromEnv(),
  secureCookies: production,
  clientDist: path.resolve(here, '../../client/dist'),
});

// Under utveckling körs API:t alltid på 3001, dit Vite skickar vidare anropen.
// I drift bestämmer värden porten via PORT.
const port = process.argv.includes('--dev') ? 3001 : Number(process.env.PORT ?? 3001);
const server = app.listen(port, () => console.log(`Servern körs på http://localhost:${port}`));

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
