import { describe, expect, it } from 'vitest';
import { zonedToUtc } from '@salon/shared';
import { computeSlots, pickStylist, type StylistSchedule } from './availability.ts';

const TUESDAY = '2026-12-01';
const local = (time: string, date = TUESDAY) => {
  const [h, m] = time.split(':').map(Number);
  return zonedToUtc(date, h * 60 + m);
};
/** Kvällen innan, så att ingen tid är för tidig. */
const EVENING_BEFORE = local('20:00', '2026-11-30');

const stylist = (id: string, overrides: Partial<StylistSchedule> = {}): StylistSchedule => ({
  id,
  hours: [{ weekday: 2, startMin: 9 * 60, endMin: 11 * 60 }],
  busy: [],
  ...overrides,
});

const times = (slots: { time: string }[]) => slots.map((s) => s.time);

describe('computeSlots', () => {
  it('ger tider var 15:e minut där hela behandlingen ryms inom passet', () => {
    const slots = computeSlots({ date: TUESDAY, durationMin: 60, stylists: [stylist('a')], now: EVENING_BEFORE });
    expect(times(slots)).toEqual(['09:00', '09:15', '09:30', '09:45', '10:00']);
  });

  it('ger tiderna i UTC', () => {
    const [first] = computeSlots({ date: TUESDAY, durationMin: 30, stylists: [stylist('a')], now: EVENING_BEFORE });
    expect(first.startsAt).toBe('2026-12-01T08:00:00.000Z');
  });

  it('ger inga tider en dag frisören inte jobbar', () => {
    expect(computeSlots({ date: '2026-12-02', durationMin: 30, stylists: [stylist('a')], now: EVENING_BEFORE })).toEqual([]);
  });

  it('ger inga tider på en helgdag, även om frisören har arbetstid', () => {
    // Nyårsdagen 2027 är en fredag.
    const s = stylist('a', { hours: [{ weekday: 5, startMin: 9 * 60, endMin: 11 * 60 }] });
    const now = new Date('2026-12-30T12:00:00Z');
    expect(computeSlots({ date: '2027-01-01', durationMin: 30, stylists: [s], now })).toEqual([]);
    expect(computeSlots({ date: '2027-01-08', durationMin: 30, stylists: [s], now })).not.toEqual([]);
  });

  it('hoppar över tider som krockar med bokningar', () => {
    const busy = [{ start: local('09:30'), end: local('10:00') }];
    const slots = computeSlots({ date: TUESDAY, durationMin: 30, stylists: [stylist('a', { busy })], now: EVENING_BEFORE });
    // 09:15, 09:30 och 09:45 överlappar bokningen 09:30–10:00.
    expect(times(slots)).toEqual(['09:00', '10:00', '10:15', '10:30']);
  });

  it('tillåter en tid som börjar exakt när en bokning slutar', () => {
    const busy = [{ start: local('09:00'), end: local('09:30') }];
    const slots = computeSlots({ date: TUESDAY, durationMin: 30, stylists: [stylist('a', { busy })], now: EVENING_BEFORE });
    expect(times(slots)[0]).toBe('09:30');
  });

  it('respekterar lunchrast genom flera pass samma dag', () => {
    const hours = [
      { weekday: 2, startMin: 9 * 60, endMin: 10 * 60 },
      { weekday: 2, startMin: 11 * 60, endMin: 12 * 60 },
    ];
    const slots = computeSlots({ date: TUESDAY, durationMin: 45, stylists: [stylist('a', { hours })], now: EVENING_BEFORE });
    expect(times(slots)).toEqual(['09:00', '09:15', '11:00', '11:15']);
  });

  it('kräver att tiden bokas minst en timme i förväg', () => {
    const slots = computeSlots({ date: TUESDAY, durationMin: 30, stylists: [stylist('a')], now: local('09:10') });
    expect(times(slots)[0]).toBe('10:15');
  });

  it('slår ihop flera frisörer och visar vilka som är lediga', () => {
    const b = stylist('b', { hours: [{ weekday: 2, startMin: 10 * 60, endMin: 11 * 60 }] });
    const slots = computeSlots({ date: TUESDAY, durationMin: 60, stylists: [stylist('a'), b], now: EVENING_BEFORE });
    expect(slots.find((s) => s.time === '09:00')?.stylistIds).toEqual(['a']);
    expect(slots.find((s) => s.time === '10:00')?.stylistIds).toEqual(['a', 'b']);
  });

  it('räknar rätt på dagen då sommartiden börjar', () => {
    const sunday = '2026-03-29';
    const s = stylist('a', { hours: [{ weekday: 7, startMin: 9 * 60, endMin: 10 * 60 }] });
    const [first] = computeSlots({ date: sunday, durationMin: 30, stylists: [s], now: new Date('2026-03-28T12:00:00Z') });
    expect(first.startsAt).toBe('2026-03-29T07:00:00.000Z');
  });
});

describe('pickStylist', () => {
  it('väljer den som har minst bokat', () => {
    expect(pickStylist(['a', 'b'], new Map([['a', 120], ['b', 30]]))).toBe('b');
  });

  it('väljer den första vid lika', () => {
    expect(pickStylist(['a', 'b'], new Map())).toBe('a');
  });
});
