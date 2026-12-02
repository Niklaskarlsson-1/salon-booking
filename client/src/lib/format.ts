import { TIME_ZONE, toZoned, formatMinutes } from '@salon/shared';

const dayFormat = new Intl.DateTimeFormat('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortDay = new Intl.DateTimeFormat('sv-SE', { weekday: 'short', timeZone: 'UTC' });
const instantDay = new Intl.DateTimeFormat('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TIME_ZONE });

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** '2026-12-01' → 'Tisdag 1 december' */
export const formatDate = (date: string) => capitalize(dayFormat.format(new Date(`${date}T12:00:00Z`)));

/** '2026-12-01' → 'tis' */
export const formatWeekdayShort = (date: string) => shortDay.format(new Date(`${date}T12:00:00Z`)).replace('.', '');

/** Dagens nummer i månaden. */
export const dayOfMonth = (date: string) => Number(date.slice(8, 10));

/** ISO-tid → '09:15' i svensk tid. */
export const formatTime = (iso: string) => formatMinutes(toZoned(new Date(iso)).minutes);

/** ISO-tid → 'Tisdag 1 december' i svensk tid. */
export const formatInstantDate = (iso: string) => capitalize(instantDay.format(new Date(iso)));

/** ISO-tid → 'idag', 'imorgon' eller 'ons 3 dec', räknat i svensk tid. */
export function relativeDay(iso: string, now = new Date()): string {
  const day = toZoned(new Date(iso)).date;
  const today = toZoned(now).date;
  const tomorrow = toZoned(new Date(now.getTime() + 86_400_000)).date;
  if (day === today) return 'idag';
  if (day === tomorrow) return 'imorgon';
  return new Intl.DateTimeFormat('sv-SE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TIME_ZONE })
    .format(new Date(iso))
    .replace(/\./g, '');
}

/** Kalenderfil (.ics) för en bokning, så att kunden kan lägga in den i sin kalender. */
export function icsFor(b: { id: string; startsAt: string; endsAt: string; service: { name: string }; stylist: { name: string } }) {
  const stamp = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Salongen//Bokning//SV',
    'BEGIN:VEVENT',
    `UID:${b.id}@salongen`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(b.startsAt)}`,
    `DTEND:${stamp(b.endsAt)}`,
    `SUMMARY:${b.service.name} hos ${b.stylist.name}`,
    'LOCATION:Salongen',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
