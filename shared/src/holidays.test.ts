import { describe, expect, it } from 'vitest';
import { easterSunday, holidayName } from './holidays.ts';

describe('easterSunday', () => {
  it.each([
    [2024, '2024-03-31'],
    [2025, '2025-04-20'],
    [2026, '2026-04-05'],
    [2027, '2027-03-28'],
    [2038, '2038-04-25'],
  ])('räknar ut påskdagen %i', (year, date) => {
    expect(easterSunday(year)).toBe(date);
  });
});

describe('holidayName', () => {
  it.each([
    ['2027-01-01', 'nyårsdagen'],
    ['2026-04-03', 'långfredagen'],
    ['2026-05-14', 'Kristi himmelsfärdsdag'],
    ['2026-06-19', 'midsommarafton'],
    ['2026-06-20', 'midsommardagen'],
    ['2026-10-31', 'alla helgons dag'],
    ['2026-12-24', 'julafton'],
  ])('%s är %s', (date, name) => {
    expect(holidayName(date)).toBe(name);
  });

  it('är null en vanlig dag', () => {
    expect(holidayName('2026-12-01')).toBeNull();
    expect(holidayName('2026-12-30')).toBeNull();
  });
});
