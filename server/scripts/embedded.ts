/**
 * Lokal PostgreSQL utan Docker eller installation, via paketet embedded-postgres.
 * Används bara under utveckling och i tester. I drift pekar DATABASE_URL på en riktig databas.
 */
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface LocalDbOptions {
  port: number;
  database: string;
  /** Mapp för datan. Ligger utanför projektet så att OneDrive/Dropbox inte synkar den. */
  dataDir: string;
  persistent: boolean;
}

export const DEV_DB: LocalDbOptions = {
  port: 5433,
  database: 'salongen',
  dataDir: path.join(os.homedir(), '.salongen', 'pgdata'),
  persistent: true,
};

export function urlFor(opts: Pick<LocalDbOptions, 'port' | 'database'>) {
  return `postgresql://postgres:postgres@localhost:${opts.port}/${opts.database}`;
}

export async function startLocalDb(opts: LocalDbOptions) {
  const pg = new EmbeddedPostgres({
    databaseDir: opts.dataDir,
    user: 'postgres',
    password: 'postgres',
    port: opts.port,
    persistent: opts.persistent,
    onLog: () => {},
    onError: (message) => {
      const text = String(message);
      if (/error|fatal/i.test(text)) console.error(text);
    },
  });
  if (!existsSync(path.join(opts.dataDir, 'PG_VERSION'))) await pg.initialise();
  await pg.start();
  try {
    await pg.createDatabase(opts.database);
  } catch {
    // Databasen finns redan.
  }
  return pg;
}
