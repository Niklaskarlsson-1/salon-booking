import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { RequireRole } from '../components/RequireRole.tsx';
import { admin, customer, errorResponse, mockApi, renderApp } from '../test/utils.tsx';
import { LoginPage, RegisterPage, safeNext } from './AuthPages.tsx';

const location = () => screen.getByTestId('location').textContent;

describe('inloggning', () => {
  it('visar fel direkt utan att fråga servern', async () => {
    const { calls } = mockApi({ 'GET /auth/me': null });
    renderApp(<LoginPage />, { route: '/logga-in' });

    await userEvent.click(await screen.findByRole('button', { name: 'Logga in' }));

    expect(screen.getByLabelText('E-post')).toHaveAccessibleDescription('Ange en giltig e-postadress.');
    expect(screen.getByLabelText('Lösenord')).toHaveAccessibleDescription('Ange ditt lösenord.');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('visar serverns felmeddelande', async () => {
    mockApi({ 'GET /auth/me': null, 'POST /auth/login': () => errorResponse(401, 'Fel e-postadress eller lösenord.') });
    renderApp(<LoginPage />, { route: '/logga-in' });

    await userEvent.type(await screen.findByLabelText('E-post'), 'kim@test.se');
    await userEvent.type(screen.getByLabelText('Lösenord'), 'fel');
    await userEvent.click(screen.getByRole('button', { name: 'Logga in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Fel e-postadress eller lösenord.');
  });

  it('skickar en tillbaka dit man var på väg', async () => {
    mockApi({ 'GET /auth/me': null, 'POST /auth/login': customer });
    renderApp(<LoginPage />, { route: '/logga-in?next=%2Fboka%3Ftjanst%3Dx' });

    await userEvent.type(await screen.findByLabelText('E-post'), 'kim@test.se');
    await userEvent.type(screen.getByLabelText('Lösenord'), 'hemligt123');
    await userEvent.click(screen.getByRole('button', { name: 'Logga in' }));

    await screen.findByText('/boka?tjanst=x');
  });

  it.each([
    ['kund', 'kund@salongen.test', '/logga-in', '/mina-bokningar'],
    ['kund', 'kund@salongen.test', '/logga-in?next=%2Fboka%3Ftjanst%3Dx', '/boka?tjanst=x'],
    ['kund', 'kund@salongen.test', '/logga-in?next=%2Fadmin', '/mina-bokningar'],
    ['frisör', 'elin@salongen.test', '/logga-in?next=%2Fadmin', '/schema'],
    ['admin', 'admin@salongen.test', '/logga-in', '/admin'],
  ])('loggar in som demo-%s (%s) från %s till %s', async (role, email, route, target) => {
    const { calls } = mockApi({ 'GET /auth/me': null, 'POST /auth/login': customer });
    renderApp(<LoginPage />, { route, path: '/logga-in' });

    await userEvent.click(await screen.findByRole('button', { name: `Prova som ${role}` }));

    await screen.findByText(target);
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ email });
  });

  it('godtar bara interna adresser som mål', () => {
    expect(safeNext('/boka?tjanst=x')).toBe('/boka?tjanst=x');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext(null)).toBe('/');
  });

  it('följer inte länkar till andra webbplatser', async () => {
    mockApi({ 'GET /auth/me': customer });
    renderApp(<LoginPage />, { route: '/logga-in?next=%2F%2Fevil.example' });
    await screen.findByText('/');
    expect(location()).toBe('/');
  });
});

describe('registrering', () => {
  it('visar fel per fält från servern', async () => {
    mockApi({
      'GET /auth/me': null,
      'POST /auth/register': () => errorResponse(409, 'Det finns redan ett konto.', { email: 'Adressen används redan.' }),
    });
    renderApp(<RegisterPage />, { route: '/skapa-konto' });

    await userEvent.type(await screen.findByLabelText('Namn'), 'Kim Kund');
    await userEvent.type(screen.getByLabelText('E-post'), 'kim@test.se');
    await userEvent.type(screen.getByLabelText('Lösenord'), 'hemligt123');
    await userEvent.click(screen.getByRole('button', { name: 'Skapa konto' }));

    expect(await screen.findByText('Adressen används redan.')).toBeInTheDocument();
  });
});

describe('RequireRole', () => {
  const routes = (
    <Routes>
      <Route element={<RequireRole roles={['ADMIN']} />}>
        <Route path="/admin" element={<h1>Adminpanel</h1>} />
      </Route>
    </Routes>
  );

  it('skickar utloggade till inloggningen', async () => {
    mockApi({ 'GET /auth/me': null });
    renderApp(routes, { route: '/admin' });
    await screen.findByText('/logga-in?next=%2Fadmin');
  });

  it('stänger ute kunder från admin', async () => {
    mockApi({ 'GET /auth/me': customer });
    renderApp(routes, { route: '/admin' });
    expect(await screen.findByRole('heading', { name: 'Ingen behörighet' })).toBeInTheDocument();
  });

  it('släpper in admin', async () => {
    mockApi({ 'GET /auth/me': admin });
    renderApp(routes, { route: '/admin' });
    expect(await screen.findByRole('heading', { name: 'Adminpanel' })).toBeInTheDocument();
  });
});
