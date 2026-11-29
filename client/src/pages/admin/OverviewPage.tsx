import { Link } from 'react-router-dom';
import { formatPrice } from '@salon/shared';
import { Empty, ErrorBox, Loading } from '../../components/ui.tsx';
import { formatInstantDate, formatTime } from '../../lib/format.ts';
import { useOverview } from '../../lib/queries.ts';

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function OverviewPage() {
  const { data, isPending, error } = useOverview();
  if (isPending) return <Loading />;
  if (error || !data) return <ErrorBox error={error} />;

  return (
    <>
      <h1>Översikt</h1>
      <div className="stats">
        <Stat label="Bokningar idag" value={String(data.today.bookings)} sub={formatPrice(data.today.revenueSek)} />
        <Stat label="Bokningar 7 dagar framåt" value={String(data.next7Days.bookings)} sub={`${data.next7Days.cancelled} avbokade`} />
        <Stat label="Intäkt 7 dagar framåt" value={formatPrice(data.next7Days.revenueSek)} sub="bokade tider" />
        <Stat label="Nya kunder" value={String(data.newCustomers30d)} sub="senaste 30 dagarna" />
      </div>

      <div className="overview-grid">
        <section className="card">
          <h2>Beläggning 7 dagar framåt</h2>
          <ul className="bars">
            {data.utilisation.map((u) => {
              const p = percent(u.bookedMin, u.workingMin);
              return (
                <li key={u.stylistId}>
                  <span className="bar-label">{u.name}</span>
                  <span
                    className="bar-track"
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={p}
                    aria-label={`Beläggning ${u.name}`}
                  >
                    <span className="bar-fill" style={{ width: `${p}%` }} />
                  </span>
                  <span className="bar-value">{p}%</span>
                </li>
              );
            })}
          </ul>
          <p className="muted small">Bokad tid som andel av arbetstiden, i dag och sex dagar framåt.</p>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Närmast på tur</h2>
            <Link to="/admin/schema" className="small">
              Visa schema
            </Link>
          </div>
          {data.upcoming.length === 0 ? (
            <Empty>Inga kommande bokningar.</Empty>
          ) : (
            <ul className="upcoming">
              {data.upcoming.map((b) => (
                <li key={b.id}>
                  <span className="upcoming-time">
                    <strong>{formatTime(b.startsAt)}</strong>
                    <span className="muted small">{formatInstantDate(b.startsAt)}</span>
                  </span>
                  <span>
                    {b.customer.name}
                    <span className="muted small">
                      {' '}
                      · {b.service.name} hos {b.stylist.name}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      <span className="muted small">{sub}</span>
    </div>
  );
}
