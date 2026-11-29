import { execSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { TestProject } from 'vitest/node';
import { startLocalDb, urlFor } from '../../scripts/embedded.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/**
 * Ger testerna en tom databas med alla migrationer körda. Lokalt startas en
 * tillfällig PostgreSQL som tas bort efteråt; i CI används TEST_DATABASE_URL.
 */
export default async function setup(project: TestProject) {
  let url = process.env.TEST_DATABASE_URL;
  let pg: Awaited<ReturnType<typeof startLocalDb>> | undefined;

  if (!url) {
    const opts = {
      port: 5434,
      database: 'salongen_test',
      dataDir: path.join(os.tmpdir(), `salongen-test-${process.pid}`),
      persistent: false,
    };
    pg = await startLocalDb(opts);
    url = urlFor(opts);
  }

  try {
    // Databasen är ny och tom, så det räcker att köra migrationerna.
    execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  } catch (err) {
    await pg?.stop();
    throw err;
  }
  project.provide('databaseUrl', url);

  return async () => {
    await pg?.stop();
  };
}
