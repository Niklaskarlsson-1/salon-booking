import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { zonedToUtc, type DayAvailability, type OpeningHours } from '@salon/shared';
import { relativeDay } from '../lib/format.ts';
import { mockApi, renderApp, services, stylists } from '../test/utils.tsx';
import { HomePage, iconFor, openStatus } from './HomePage.tsx';

// Tisdag 1 december 2026, i svensk tid.
const at = (date: string, time: string) => {
  const [h, m] = time.split(':').map(Number);
  return zonedToUtc(date, h * 60 + m);
};

const hours: OpeningHours[] = [
  { weekday: 1, startMin: 540, endMin: 1080 },
  { weekday: 2, startMin: 540, endMin: 1080 },
  { weekday: 3, startMin: 600, endMin: 1140 },
  { weekday: 4, startMin: 540, endMin: 1080 },
  { weekday: 5, startMin: 540, endMin: 1080 },
  { weekday: 6, startMin: null, endMin: null },
  { weekday: 7, startMin: null, endMin: null },
];

describe('openStatus', () => {
  it('säger att det är öppet och när det stänger', () => {
    expect(openStatus(hours, at('2026-12-01', '12:00'))).toEqual({ open: true, text: 'Öppet nu · stänger 18:00' });
  });

  it('säger när det öppnar senare samma dag', () => {
    expect(openStatus(hours, at('2026-12-01', '07:30')).text).toBe('Stängt · öppnar idag 09:00');
  });

  it('säger när det öppnar imorgon efter stängning', () => {
    expect(openStatus(hours, at('2026-12-01', '18:00')).text).toBe('Stängt · öppnar imorgon 10:00');
  });

  it('hoppar över stängda dagar till nästa öppning', () => {
    // Fredag kväll: lördag och söndag är stängda, så nästa öppning är måndag.
    expect(openStatus(hours, at('2026-12-04', '20:00')).text).toBe('Stängt · öppnar måndag 09:00');
  });
});

describe('hjälpfunktioner', () => {
  it('väljer ikon efter tjänstens namn', () => {
    expect(iconFor('Färgning')).toBe('color');
    expect(iconFor('Slingor')).toBe('color');
    expect(iconFor('Skäggtrimning')).toBe('beard');
    expect(iconFor('Barnklippning')).toBe('child');
    expect(iconFor('Herrklippning')).toBe('scissors');
    expect(iconFor('Något nytt')).toBe('scissors');
  });

  it('skriver dagar som idag, imorgon eller datum', () => {
    const now = at('2026-12-01', '20:00');
    expect(relativeDay(at('2026-12-01', '21:00').toISOString(), now)).toBe('idag');
    expect(relativeDay(at('2026-12-02', '09:00').toISOString(), now)).toBe('imorgon');
    expect(relativeDay(at('2026-12-04', '09:00').toISOString(), now)).toBe('fre 4 dec');
  });
});

describe('HomePage', () => {
  const now = at('2026-12-01', '12:00');
  const slotAt = at('2026-12-02', '10:15').toISOString();

  function api() {
    return mockApi({
      'GET /services': services,
      'GET /stylists': stylists,
      'GET /opening-hours': hours,
      'GET /availability': (_: unknown, url: URL): DayAvailability[] => [
        { date: url.searchParams.get('from')!, slots: [] },
        { date: '2026-12-02', slots: [{ startsAt: slotAt, time: '10:15', stylistIds: ['sty-anna'] }] },
      ],
    });
  }

  it('visar nästa lediga tid och länkar direkt till bekräftelsen', async () => {
    api();
    renderApp(<HomePage now={now} />);

    const card = (await screen.findByText('Nästa lediga tid')).closest('.next-slot') as HTMLElement;
    expect(await within(card).findByText('10:15')).toBeInTheDocument();
    expect(within(card).getByText(/imorgon/)).toBeInTheDocument();
    const link = within(card).getByRole('link', { name: 'Boka den här tiden' });
    expect(decodeURIComponent(link.getAttribute('href')!)).toBe(`/boka?tjanst=svc-klipp&frisor=valfri&tid=${slotAt}`);
  });

  it('visar om salongen är öppen och markerar dagens öppettider', async () => {
    api();
    renderApp(<HomePage now={now} />);

    expect(await screen.findByText('Öppet nu · stänger 18:00')).toBeInTheDocument();
    const today = screen.getByRole('row', { current: 'date' });
    expect(today).toHaveTextContent('Tisdag');
    expect(today).toHaveTextContent('09:00–18:00');
  });

  it('visar tjänsterna som kort med pris, tid och bokningsknapp', async () => {
    api();
    renderApp(<HomePage now={now} />);

    expect(await screen.findByRole('heading', { name: 'Klippning' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Boka Färgning' })).toHaveAttribute('href', '/boka?tjanst=svc-farg');
    expect(screen.getByText('1 h 30 min')).toBeInTheDocument();
  });

  it('visar när varje frisör har tid härnäst', async () => {
    api();
    renderApp(<HomePage now={now} />);

    const anna = (await screen.findByRole('heading', { name: 'Anna Ek' })).closest('article') as HTMLElement;
    expect(await within(anna).findByText('Ledig imorgon 10:15')).toBeInTheDocument();
  });
});
