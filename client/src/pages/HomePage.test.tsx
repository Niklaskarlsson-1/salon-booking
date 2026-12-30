import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { zonedToUtc, type DayAvailability, type OpeningHours } from '@salon/shared';
import { spread } from '../components/AvailableTimes.tsx';
import { relativeDay } from '../lib/format.ts';
import { mockApi, renderApp, services, stylists } from '../test/utils.tsx';
import { HomePage, openStatus, upcomingHolidays } from './HomePage.tsx';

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
    expect(openStatus(hours, at('2026-12-01', '12:00'))).toEqual({ open: true, text: 'Öppet nu, stänger 18:00' });
  });

  it('säger när det öppnar senare samma dag', () => {
    expect(openStatus(hours, at('2026-12-01', '07:30')).text).toBe('Stängt, öppnar idag 09:00');
  });

  it('säger när det öppnar imorgon efter stängning', () => {
    expect(openStatus(hours, at('2026-12-01', '18:00')).text).toBe('Stängt, öppnar imorgon 10:00');
  });

  it('hoppar över stängda dagar till nästa öppning', () => {
    // Fredag kväll: lördag och söndag är stängda, så nästa öppning är måndag.
    expect(openStatus(hours, at('2026-12-04', '20:00')).text).toBe('Stängt, öppnar måndag 09:00');
  });
});

describe('helgdagar', () => {
  it('har stängt på nyårsdagen fast det är en fredag', () => {
    expect(openStatus(hours, at('2027-01-01', '12:00')).text).toBe('Stängt, öppnar måndag 09:00');
  });

  it('listar helgdagarna inom bokningstiden', () => {
    expect(upcomingHolidays('2026-12-30')).toEqual([
      { date: '2026-12-31', name: 'nyårsafton' },
      { date: '2027-01-01', name: 'nyårsdagen' },
      { date: '2027-01-06', name: 'trettondedag jul' },
    ]);
  });
});

describe('hjälpfunktioner', () => {
  it('sprider tiderna över dagen med första och sista', () => {
    const slots = Array.from({ length: 10 }, (_, i) => ({ startsAt: String(i), time: String(i), stylistIds: [] }));
    expect(spread(slots).map((s) => s.time)).toEqual(['0', '3', '6', '9']);
    expect(spread(slots.slice(0, 2))).toHaveLength(2);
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
      'GET /auth/me': null,
      'GET /services': services,
      'GET /stylists': stylists,
      'GET /opening-hours': hours,
      'GET /availability': (_: unknown, url: URL): DayAvailability[] => [
        { date: url.searchParams.get('from')!, closed: false, slots: [] },
        { date: '2026-12-02', closed: false, slots: [{ startsAt: slotAt, time: '10:15', stylistIds: ['sty-anna'] }] },
      ],
    });
  }

  it('visar vem som är ledig och länkar direkt till bekräftelsen', async () => {
    api();
    renderApp(<HomePage now={now} />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Lediga tider för klippning' })).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: /^10:15 hos Anna Ek/ });
    expect(decodeURIComponent(link.getAttribute('href')!)).toBe(`/boka?tjanst=svc-klipp&frisor=sty-anna&tid=${slotAt}`);
    expect(screen.getByRole('button', { name: 'I morgon' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Inga lediga tider den här dagen')).toBeInTheDocument(); // Bo är upptagen
  });

  it('byter tjänst och visar bara frisörer som utför den', async () => {
    api();
    renderApp(<HomePage now={now} />);
    const list = await screen.findByRole('list', { name: 'Frisörer och lediga tider' });
    expect(list).toHaveTextContent('Bo Berg');

    await userEvent.selectOptions(screen.getByLabelText('Välj tjänst'), 'svc-farg');

    expect(await screen.findByRole('heading', { level: 1, name: 'Lediga tider för färgning' })).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: /^10:15 hos Anna Ek/ });
    expect(link).toHaveAttribute('href', expect.stringContaining('tjanst=svc-farg'));
    expect(within(list).queryByText('Bo Berg')).not.toBeInTheDocument();
  });

  it('rullar till den del av sidan som länken pekar på', async () => {
    api();
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.id);
    };
    renderApp(<HomePage now={now} />, { route: '/#frisorer' });
    await waitFor(() => expect(scrolled).toEqual(['frisorer']));
  });

  it('visar vägen till demokontona för den som inte är inloggad', async () => {
    api();
    renderApp(<HomePage now={now} />);
    expect(await screen.findByRole('link', { name: 'Prova som kund, frisör eller admin' })).toHaveAttribute('href', '/logga-in');
  });

  it('visar om salongen är öppen och markerar dagens öppettider', async () => {
    api();
    renderApp(<HomePage now={now} />);

    expect(await screen.findByText('Öppet nu, stänger 18:00')).toBeInTheDocument();
    const today = screen.getByRole('row', { current: 'date' });
    expect(today).toHaveTextContent('Tisdag');
    expect(today).toHaveTextContent('09:00–18:00');
  });

  it('visar en prislista med tid, pris och bokningsknapp per tjänst', async () => {
    api();
    renderApp(<HomePage now={now} />);

    const list = await screen.findByRole('list', { name: 'Prislista' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(services.length));
    const link = within(list).getByRole('link', { name: 'Boka Färgning' });
    expect(link).toHaveAttribute('href', '/boka?tjanst=svc-farg');
    const row = link.closest('li') as HTMLElement;
    expect(row).toHaveTextContent('1 h 30 min');
    expect(row).toHaveTextContent(/\d kr/);
  });

  it('visar när varje frisör har tid härnäst', async () => {
    api();
    renderApp(<HomePage now={now} />);

    const anna = (await screen.findByRole('heading', { level: 3, name: 'Anna Ek' })).closest('article') as HTMLElement;
    expect(await within(anna).findByText('Ledig imorgon 10:15')).toBeInTheDocument();
  });
});
