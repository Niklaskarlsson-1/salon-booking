/** Väntar tills databasen svarar, så att servern inte startar före den. */
import net from 'node:net';

try {
  process.loadEnvFile('.env');
} catch {
  // Ingen .env-fil, använd miljövariablerna som de är.
}

const url = new URL(process.env.DATABASE_URL ?? 'postgresql://localhost:5433');
const port = Number(url.port || 5432);
const deadline = Date.now() + 60_000;

function tryConnect(): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: url.hostname, port }, () => {
      socket.end();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

while (!(await tryConnect())) {
  if (Date.now() > deadline) {
    console.error(`Databasen på port ${port} svarar inte.`);
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 500));
}
