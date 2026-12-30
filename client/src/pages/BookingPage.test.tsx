import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { addDays, zonedToUtc, type DayAvailability } from '@salon/shared';
import { booking, customer, errorResponse, mockApi, renderApp, services, stylists } from '../test/utils.tsx';
import { BookingPage } from './BookingPage.tsx';

/** Lediga tider 10:00 och 14:30 första dagen, resten av veckan fullbokad. */
function availability(_body: unknown, url: URL): DayAvailability[] {
  const from = url.searchParams.get('from')!;
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i);
    const slots =
      i === 0
        ? [
            { startsAt: zonedToUtc(date, 600).toISOString(), time: '10:00', stylistIds: ['sty-anna'] },
            { startsAt: zonedToUtc(date, 870).toISOString(), time: '14:30', stylistIds: ['sty-anna', 'sty-bo'] },
          ]
        : [];
    return { date, closed: false, slots };
  });
}

function api(me: typeof customer | null, extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /auth/me': me,
    'GET /services': services,
    'GET /stylists': stylists,
    'GET /availability': availability,
    ...extra,
  });
}

const location = () => screen.getByTestId('location').textContent!;

describe('bokningsflödet', () => {
  it('går igenom tjänst, frisör och tid och ber utloggade logga in', async () => {
    const { calls } = api(null);
    renderApp(<BookingPage />, { route: '/boka' });

    await userEvent.click(await screen.findByRole('button', { name: /Klippning/ }));
    expect(screen.getByRole('heading', { name: 'Vem vill du gå till?' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Valfri frisör/ }));
    // Första dagen med lediga tider väljs automatiskt.
    await userEvent.click(await screen.findByRole('button', { name: '14:30' }));

    expect(screen.getByRole('heading', { name: 'Stämmer det här?' })).toBeInTheDocument();
    expect(screen.getByText('Valfri frisör', { selector: 'dd' })).toBeInTheDocument();
    expect(screen.getByText('450 kr, betalas på plats')).toBeInTheDocument();

    const login = screen.getByRole('link', { name: 'Logga in' });
    // Valen följer med till inloggningen, så att man kommer tillbaka hit.
    expect(decodeURIComponent(login.getAttribute('href')!)).toContain('/boka?tjanst=svc-klipp&frisor=valfri&tid=');
    expect(calls.find((c) => c.path === '/availability')).toBeDefined();
  });

  it('visar bara frisörer som utför tjänsten', async () => {
    api(null);
    renderApp(<BookingPage />, { route: '/boka?tjanst=svc-farg' });

    await screen.findByRole('heading', { name: 'Vem vill du gå till?' });
    expect(screen.getByRole('button', { name: /Anna Ek/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bo Berg/ })).not.toBeInTheDocument();
  });

  it('markerar dagar utan lediga tider', async () => {
    api(null);
    renderApp(<BookingPage />, { route: '/boka?tjanst=svc-klipp&frisor=sty-anna' });

    const list = await screen.findByRole('group', { name: 'Välj dag' });
    await screen.findByRole('button', { name: '10:00' });
    const days = within(list).getAllByRole('button');
    expect(days[0]).toHaveAccessibleName(/2 tider/);
    expect(days[1]).toBeDisabled();
    expect(days[1]).toHaveAccessibleName(/Fullt/);
  });

  it('bokar och går till bekräftelsen när man är inloggad', async () => {
    const startsAt = '2026-12-01T13:30:00.000Z';
    const { calls } = api(customer, { 'POST /bookings': booking({ id: 'b42' }) });
    renderApp(<BookingPage />, { route: `/boka?tjanst=svc-klipp&frisor=sty-bo&tid=${startsAt}` });

    await userEvent.type(await screen.findByLabelText(/Meddelande till frisören/), 'Kort i nacken');
    await userEvent.click(screen.getByRole('button', { name: 'Bekräfta bokning' }));

    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ serviceId: 'svc-klipp', stylistId: 'sty-bo', startsAt, note: 'Kort i nacken' });
    await screen.findByText('/bokning/b42');
    expect(location()).toBe('/bokning/b42');
  });

  it('låter en välja ny tid om den hann bli bokad', async () => {
    api(customer, { 'POST /bookings': () => errorResponse(409, 'Tiden är inte längre ledig. Välj en annan tid.') });
    renderApp(<BookingPage />, { route: '/boka?tjanst=svc-klipp&frisor=valfri&tid=2026-12-01T13:30:00.000Z' });

    await userEvent.click(await screen.findByRole('button', { name: 'Bekräfta bokning' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('inte längre ledig');

    await userEvent.click(screen.getByRole('button', { name: 'Välj en annan tid' }));
    expect(location()).not.toContain('tid=');
    expect(await screen.findByRole('heading', { name: 'Välj tid' })).toBeInTheDocument();
  });

  it('låter en ändra ett tidigare steg', async () => {
    api(null);
    renderApp(<BookingPage />, { route: '/boka?tjanst=svc-klipp&frisor=sty-bo' });

    const steps = await screen.findByRole('list', { name: 'Steg' });
    await userEvent.click(within(steps).getByRole('button', { name: 'Ändra tjänst' }));
    expect(screen.getByRole('heading', { name: /Vad vill du boka/ })).toBeInTheDocument();
    // Bo är fortfarande vald, så bara hans tjänster visas.
    expect(screen.queryByRole('button', { name: /Färgning/ })).not.toBeInTheDocument();
  });
});
