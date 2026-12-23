import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useLogout, useMe } from '../lib/queries.ts';
import { mapsHref, phoneHref, SALON } from '../lib/salon.ts';
import { ErrorBoundary } from './ErrorBoundary.tsx';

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
        <div className="header-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden>
              ✂
            </span>
            Salongen
          </Link>
          <nav className="nav" aria-label="Huvudmeny">
            <Link to="/#tjanster" className="nav-section">
              Priser
            </Link>
            <Link to="/#frisorer" className="nav-section">
              Frisörer
            </Link>
            {/* På startsidan är hela första vyn en bokning, så knappen behövs bara på de andra sidorna. */}
            {pathname !== '/' && (
              <NavLink to="/boka" className="nav-cta">
                Boka tid
              </NavLink>
            )}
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
        <div className="footer-inner">
          <div>
            <Link to="/" className="brand footer-brand">
              <span className="brand-mark" aria-hidden>
                ✂
              </span>
              {SALON.name}
            </Link>
            <p className="muted small">Klippning, färg och skägg i centrala Stockholm.</p>
          </div>
          <div>
            <h2 className="footer-title">Kontakt</h2>
            <p>
              <a href={mapsHref(SALON.address)} target="_blank" rel="noreferrer">
                {SALON.address}
              </a>
            </p>
            <p>
              <a href={phoneHref(SALON.phone)}>{SALON.phone}</a>
            </p>
            <p>
              <a href={`mailto:${SALON.email}`}>{SALON.email}</a>
            </p>
          </div>
          <nav aria-label="Sidfot">
            <h2 className="footer-title">Genvägar</h2>
            <p>
              <Link to="/boka">Boka tid</Link>
            </p>
            <p>
              <Link to="/mina-bokningar">Mina bokningar</Link>
            </p>
            <p>
              <Link to="/#hitta-hit">Öppettider</Link>
            </p>
          </nav>
        </div>
        <p className="footer-note muted small">Ett portfolioprojekt. Salongen finns inte på riktigt.</p>
      </footer>
    </div>
  );
}
