/**
 * Tidszonshjälp utan externa beroenden.
 *
 * Salongens öppettider gäller i svensk tid, men tidpunkter sparas i UTC. Funktionerna här
 * översätter mellan de två, och klarar övergången till och från sommartid.
 * Datum skrivs som 'YYYY-MM-DD' och tid på dagen som minuter efter midnatt.
 */

export const TIME_ZONE = 'Europe/Stockholm';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Datum, minut på dagen och veckodag (1 = måndag … 7 = söndag) för en tidpunkt i given tidszon. */
export function toZoned(instant: Date, timeZone = TIME_ZONE) {
  const parts: Record<string, string> = {};
  for (const p of partsFormatter(timeZone).formatToParts(instant)) parts[p.type] = p.value;
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    date,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    seconds: Number(parts.second),
    weekday: weekdayOf(date),
  };
}

/** Hur många minuter tidszonen ligger före UTC vid en viss tidpunkt (60 på vintern, 120 på sommaren). */
export function offsetMinutes(instant: Date, timeZone = TIME_ZONE): number {
  const z = toZoned(instant, timeZone);
  const asUtc = Date.UTC(
    Number(z.date.slice(0, 4)),
    Number(z.date.slice(5, 7)) - 1,
    Number(z.date.slice(8, 10)),
    0,
    z.minutes,
    z.seconds
  );
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

/** Omvandlar lokal tid (datum + minut på dagen) till en tidpunkt i UTC. */
export function zonedToUtc(date: string, minutes: number, timeZone = TIME_ZONE): Date {
  const [y, m, d] = date.split('-').map(Number);
  const naive = Date.UTC(y, m - 1, d, 0, minutes);
  // Första gissningen använder förskjutningen vid "naiv" tid, andra rättar till
  // om gissningen hamnade på andra sidan om ett byte till eller från sommartid.
  let result = naive - offsetMinutes(new Date(naive), timeZone) * 60_000;
  result = naive - offsetMinutes(new Date(result), timeZone) * 60_000;
  return new Date(result);
}

export function weekdayOf(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Måndagen i samma vecka som datumet. */
export function startOfWeek(date: string): string {
  return addDays(date, 1 - weekdayOf(date));
}

export function todayIn(now: Date, timeZone = TIME_ZONE): string {
  return toZoned(now, timeZone).date;
}

/** 545 → '09:05' */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** '09:05' → 545. Returnerar null för ogiltig tid. */
export function parseMinutes(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
