import { addDays, weekdayOf } from './time.ts';

/** Helgdagar som alltid har samma datum, och de aftnar då salongen har stängt. */
const FIXED: Record<string, string> = {
  '01-01': 'nyårsdagen',
  '01-06': 'trettondedag jul',
  '05-01': 'första maj',
  '06-06': 'nationaldagen',
  '12-24': 'julafton',
  '12-25': 'juldagen',
  '12-26': 'annandag jul',
  '12-31': 'nyårsafton',
};

/** Helgdagar som följer påsken, i dagar från påskdagen. */
const FROM_EASTER: Record<number, string> = {
  [-2]: 'långfredagen',
  0: 'påskdagen',
  1: 'annandag påsk',
  39: 'Kristi himmelsfärdsdag',
  49: 'pingstdagen',
};

/** Påskdagen ett visst år, med den vanliga formeln för den gregorianska kalendern. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7;
  const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  return `${year}-${String(Math.floor(f / 31)).padStart(2, '0')}-${String((f % 31) + 1).padStart(2, '0')}`;
}

/** Den första dagen med en viss veckodag från och med ett datum. */
const firstWeekday = (from: string, weekday: number) => addDays(from, (weekday - weekdayOf(from) + 7) % 7);

/** Namnet på helgdagen, eller null en vanlig dag. Salongen har stängt alla helgdagar. */
export function holidayName(date: string): string | null {
  const fixed = FIXED[date.slice(5)];
  if (fixed) return fixed;

  const year = Number(date.slice(0, 4));
  const easter = easterSunday(year);
  for (const [days, name] of Object.entries(FROM_EASTER)) if (addDays(easter, Number(days)) === date) return name;

  if (date === firstWeekday(`${year}-06-19`, 5)) return 'midsommarafton';
  if (date === firstWeekday(`${year}-06-20`, 6)) return 'midsommardagen';
  if (date === firstWeekday(`${year}-10-31`, 6)) return 'alla helgons dag';
  return null;
}
