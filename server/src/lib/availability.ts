import { BOOKING_RULES, formatMinutes, holidayName, TIME_ZONE, weekdayOf, zonedToUtc, type Slot, type WorkingHours } from '@salon/shared';

/** Ett upptaget intervall: en bokning eller ledighet. */
export interface Busy {
  start: Date;
  end: Date;
}

export interface StylistSchedule {
  id: string;
  hours: WorkingHours[];
  busy: Busy[];
}

export interface SlotOptions {
  date: string;
  durationMin: number;
  stylists: StylistSchedule[];
  now: Date;
  stepMin?: number;
  minNoticeMin?: number;
  timeZone?: string;
}

const overlaps = (aStart: number, aEnd: number, b: Busy) => aStart < b.end.getTime() && b.start.getTime() < aEnd;

/**
 * Räknar ut lediga starttider för en tjänst en viss dag.
 *
 * En tid är ledig för en frisör om hela behandlingen ryms inom ett av frisörens
 * arbetspass, inte krockar med en bokning eller ledighet, och ligger tillräckligt
 * långt fram i tiden. Varje tid listar vilka frisörer som är lediga, så att
 * "valfri frisör" kan välja bland dem.
 *
 * Helgdagar är salongen stängd, och då finns inga tider alls.
 *
 * Ren funktion utan databas eller klocka, så att den är lätt att testa.
 */
export function computeSlots(opts: SlotOptions): Slot[] {
  if (holidayName(opts.date)) return [];
  const step = opts.stepMin ?? BOOKING_RULES.slotStepMin;
  const earliest = opts.now.getTime() + (opts.minNoticeMin ?? BOOKING_RULES.minNoticeMin) * 60_000;
  const tz = opts.timeZone ?? TIME_ZONE;
  const weekday = weekdayOf(opts.date);
  const byStart = new Map<number, string[]>();

  for (const stylist of opts.stylists) {
    for (const shift of stylist.hours) {
      if (shift.weekday !== weekday) continue;
      // Starttider räknas från passets början, avrundat uppåt till närmaste steg.
      const first = Math.ceil(shift.startMin / step) * step;
      for (let m = first; m + opts.durationMin <= shift.endMin; m += step) {
        const start = zonedToUtc(opts.date, m, tz).getTime();
        const end = start + opts.durationMin * 60_000;
        if (start < earliest) continue;
        if (stylist.busy.some((b) => overlaps(start, end, b))) continue;
        const ids = byStart.get(m) ?? [];
        if (!ids.includes(stylist.id)) ids.push(stylist.id);
        byStart.set(m, ids);
      }
    }
  }

  return [...byStart.entries()]
    .sort(([a], [b]) => a - b)
    .map(([m, stylistIds]) => ({
      startsAt: zonedToUtc(opts.date, m, tz).toISOString(),
      time: formatMinutes(m),
      stylistIds,
    }));
}

/**
 * Väljer frisör när kunden inte har någon preferens: den som har minst bokat
 * den dagen, så att arbetet fördelas jämnt. Vid lika vinner den som listas först.
 */
export function pickStylist(candidates: string[], bookedMinutesToday: Map<string, number>): string | undefined {
  let best: string | undefined;
  let bestLoad = Infinity;
  for (const id of candidates) {
    const load = bookedMinutesToday.get(id) ?? 0;
    if (load < bestLoad) {
      best = id;
      bestLoad = load;
    }
  }
  return best;
}
