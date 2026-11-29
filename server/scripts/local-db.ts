/** Startar den lokala databasen och håller den igång tills processen avslutas. */
import { DEV_DB, startLocalDb, urlFor } from './embedded.ts';

const pg = await startLocalDb(DEV_DB);
console.log(`PostgreSQL körs på ${urlFor(DEV_DB)}`);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await pg.stop().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
// Håll processen vid liv.
setInterval(() => {}, 1 << 30);
