import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useLogout, useMe } from '../lib/queries.ts';
import { ErrorBoundary } from './ErrorBoundary.tsx';

export function Layout() {
  const { data: me } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Hoppa till innehållet
      </a>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden>
              ✂
            </span>
            Salongen
          </Link>
          <nav className="nav" aria-label="Huvudmeny">
            <NavLink to="/boka" className="nav-cta">
              Boka tid
            </NavLink>
            {me && <NavLink to="/mina-bokningar">Mina bokningar</NavLink>}
            {me?.role === 'STAFF' && <NavLink to="/schema">Mitt schema</NavLink>}
            {me?.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
            {me ? (
              <button
                className="link-button"
                onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/') })}
                disabled={logout.isPending}
              >
                Logga ut
              </button>
            ) : (
              <NavLink to="/logga-in">Logga in</NavLink>
            )}
          </nav>
        </div>
      </header>

      <main id="main">
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="site-footer">
        <p>Salongen · Storgatan 12, Stockholm · 08-123 456 78</p>
        <p className="muted small">Ett portfolioprojekt. Salongen finns inte på riktigt.</p>
      </footer>
    </div>
  );
}
