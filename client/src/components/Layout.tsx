import { Suspense, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useLogout, useMe } from '../lib/queries.ts';
import { phoneHref, SALON } from '../lib/salon.ts';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { Loading } from './ui.tsx';

export function Layout() {
  const { data: me } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();

  // Länkar till en del av startsidan (/#frisorer) sköter sin egen rullning, se HomePage.
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Hoppa till innehållet
      </a>
      <header className="site-header">
        <Link to="/" className="brand">
          {SALON.name}
        </Link>
        <nav className="nav" aria-label="Huvudmeny">
          <NavLink to="/boka">Boka tid</NavLink>
          {me ? (
            <>
              <NavLink to="/mina-bokningar">Mina bokningar</NavLink>
              {me.role === 'STAFF' && <NavLink to="/schema">Mitt schema</NavLink>}
              {me.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
            </>
          ) : (
            <>
              <Link to="/#tjanster">Priser</Link>
              <Link to="/#frisorer">Frisörer</Link>
              <Link to="/#hitta-hit">Öppettider</Link>
            </>
          )}
        </nav>
        {me ? (
          <button
            className="account"
            onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/') })}
            disabled={logout.isPending}
          >
            Logga ut
          </button>
        ) : (
          <Link to="/logga-in" className="account">
            Logga in
          </Link>
        )}
      </header>

      <main id="main">
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      <footer className="site-footer">
        <p>
          {SALON.address}
          <br />
          <a href={phoneHref(SALON.phone)}>{SALON.phone}</a>
          <br />
          <a href={`mailto:${SALON.email}`}>{SALON.email}</a>
        </p>
        <p>Salongen är ett portfolioprojekt och finns inte på riktigt.</p>
      </footer>
    </div>
  );
}
