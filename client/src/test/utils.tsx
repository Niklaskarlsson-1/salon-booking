import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import type { Booking, Service, Stylist, User } from '@salon/shared';

type Handler = (body: unknown, url: URL) => unknown;

/**
 * Ersätter fetch med svar per "METOD /sökväg". Ett handler-svar som är en
 * Response skickas som det är, allt annat som JSON med status 200.
 */
export function mockApi(handlers: Record<string, Handler | unknown>) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    const path = url.pathname.replace(/^\/api/, '');
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const handler = handlers[`${method} ${path}`];
    if (handler === undefined) return new Response(JSON.stringify({ error: `Ingen mock för ${method} ${path}` }), { status: 404 });
    const result = typeof handler === 'function' ? (handler as Handler)(body, url) : handler;
    return result instanceof Response ? result : new Response(JSON.stringify(result ?? null), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

export const errorResponse = (status: number, error: string, fields?: Record<string, string>) =>
  new Response(JSON.stringify({ error, fields }), { status });

/** Visar aktuell adress, så att tester kan se vart man navigerades. */
function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

export function renderApp(ui: ReactNode, { route = '/', path = '*' }: { route?: string; path?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="*" element={null} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

// --- Testdata -----------------------------------------------------------------

export const customer: User = { id: 'u1', name: 'Kim Kund', email: 'kim@test.se', phone: null, role: 'CUSTOMER', stylistId: null };
export const admin: User = { ...customer, id: 'u2', name: 'Admin', role: 'ADMIN' };

export const services: Service[] = [
  { id: 'svc-klipp', name: 'Klippning', description: 'Kort eller långt', durationMin: 30, priceSek: 450, active: true },
  { id: 'svc-farg', name: 'Färgning', description: 'Helfärg', durationMin: 90, priceSek: 1450, active: true },
];

export const stylists: Stylist[] = [
  { id: 'sty-anna', name: 'Anna Ek', title: 'Frisör', bio: '', serviceIds: ['svc-klipp', 'svc-farg'] },
  { id: 'sty-bo', name: 'Bo Berg', title: 'Barberare', bio: '', serviceIds: ['svc-klipp'] },
];

export function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'b1',
    startsAt: '2026-12-01T09:00:00.000Z',
    endsAt: '2026-12-01T09:30:00.000Z',
    status: 'BOOKED',
    priceSek: 450,
    note: '',
    service: { id: 'svc-klipp', name: 'Klippning', durationMin: 30 },
    stylist: { id: 'sty-anna', name: 'Anna Ek' },
    customer: { id: 'u1', name: 'Kim Kund', email: 'kim@test.se', phone: '070-123 45 67' },
    canCancel: true,
    ...overrides,
  };
}
