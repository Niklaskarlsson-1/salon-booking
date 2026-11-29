import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '@salon/shared';
import { useMe } from '../lib/queries.ts';
import { Loading } from './ui.tsx';

/**
 * Släpper bara igenom inloggade användare, och om roles anges bara de rollerna.
 * Utloggade skickas till inloggningen och kommer tillbaka hit efteråt.
 * (Servern kontrollerar alltid behörigheten också. Det här är bara för upplevelsen.)
 */
export function RequireRole({ roles }: { roles?: Role[] }) {
  const { data: me, isPending } = useMe();
  const location = useLocation();

  if (isPending) return <Loading />;
  if (!me) return <Navigate to={`/logga-in?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !roles.includes(me.role)) {
    return (
      <section className="page narrow center">
        <h1>Ingen behörighet</h1>
        <p className="muted">Den här sidan är bara för salongens personal.</p>
      </section>
    );
  }
  return <Outlet />;
}
