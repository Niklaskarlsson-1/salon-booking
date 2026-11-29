import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatMinutes,
  isDateString,
  offsetMinutes,
  parseMinutes,
  startOfWeek,
  toZoned,
  weekdayOf,
  zonedToUtc,
} from './time.ts';

describe('zonedToUtc', () => {
  it('räknar med vintertid (UTC+1)', () => {
    expect(zonedToUtc('2026-12-01', 9 * 60).toISOString()).toBe('2026-12-01T08:00:00.000Z');
  });

  it('räknar med sommartid (UTC+2)', () => {
    expect(zonedToUtc('2026-07-01', 9 * 60).toISOString()).toBe('2026-07-01T07:00:00.000Z');
  });

  it('klarar dagen då sommartiden börjar', () => {
    // 29 mars 2026: klockan hoppar från 02:00 till 03:00.
    expect(zonedToUtc('2026-03-29', 60).toISOString()).toBe('2026-03-29T00:00:00.000Z');
    expect(zonedToUtc('2026-03-29', 4 * 60).toISOString()).toBe('2026-03-29T02:00:00.000Z');
  });

  it('klarar dagen då sommartiden slutar', () => {
    // 25 oktober 2026: klockan går tillbaka från 03:00 till 02:00.
    expect(zonedToUtc('2026-10-25', 9 * 60).toISOString()).toBe('2026-10-25T08:00:00.000Z');
  });

  it('är motsatsen till toZoned', () => {
    const instant = zonedToUtc('2026-06-15', 14 * 60 + 45);
    expect(toZoned(instant)).toMatchObject({ date: '2026-06-15', minutes: 14 * 60 + 45, weekday: 1 });
  });
});

describe('offsetMinutes', () => {
  it('är 60 på vintern och 120 på sommaren', () => {
    expect(offsetMinutes(new Date('2026-01-15T12:00:00Z'))).toBe(60);
    expect(offsetMinutes(new Date('2026-07-15T12:00:00Z'))).toBe(120);
  });
});

describe('datumhjälp', () => {
  it('validerar datumsträngar', () => {
    expect(isDateString('2026-02-28')).toBe(true);
    expect(isDateString('2026-02-30')).toBe(false);
    expect(isDateString('2026-2-3')).toBe(false);
  });

  it('räknar veckodagar med måndag = 1', () => {
    expect(weekdayOf('2026-11-30')).toBe(1);
    expect(weekdayOf('2026-12-06')).toBe(7);
  });

  it('lägger till dagar över månadsskiften', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('hittar veckans måndag', () => {
    expect(startOfWeek('2026-12-03')).toBe('2026-11-30');
    expect(startOfWeek('2026-11-30')).toBe('2026-11-30');
  });

  it('formaterar och tolkar klockslag', () => {
    expect(formatMinutes(545)).toBe('09:05');
    expect(parseMinutes('09:05')).toBe(545);
    expect(parseMinutes('24:00')).toBeNull();
  });
});
