import { formatPrice, todayIn } from '@salon/shared';
import { ErrorBox, Loading } from '../../components/ui.tsx';
import { formatInstantDate, formatTime } from '../../lib/format.ts';
import { useOverview } from '../../lib/queries.ts';
import { DayView } from '../SchedulePage.tsx';
import { useTitle } from '../../lib/useTitle.ts';

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function OverviewPage() {
  useTitle('Admin');
  const { data, isPending, error } = useOverview();

  return (
    <div className="overview">
      <section>
        <h1>I dag</h1>
        <DayView date={todayIn(new Date())} />
      </section>

      <aside aria-label="Sju dagar framåt">
        {isPending && <Loading />}
        <ErrorBox error={error} />
        {data && (
          <>
            <h2>Sju dagar framåt</h2>
            <dl className="figures">
              <Figure label="Bokningar" value={data.next7Days.bookings} />
              <Figure label="Avbokade" value={data.next7Days.cancelled} />
              <Figure label="Bokat värde" value={formatPrice(data.next7Days.revenueSek)} />
              <Figure label="Nya kunder, 30 dagar" value={data.newCustomers30d} />
            </dl>

            <h2>Bokad arbetstid</h2>
            <ul className="bars">
              {data.utilisation.map((u) => {
                const p = percent(u.bookedMin, u.workingMin);
                return (
                  <li key={u.stylistId}>
                    <span>{u.name}</span>
                    <span>{p} %</span>
                    <span
                      className="bar"
                      role="meter"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.min(p, 100)}
                      aria-label={`Bokad arbetstid ${u.name}`}
                    >
                      <span style={{ width: `${Math.min(p, 100)}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>

            {/* En dag med bokningar syns de redan i schemat bredvid. */}
            {data.today.bookings === 0 && data.upcoming.length > 0 && (
              <>
                <h2>Närmast på tur</h2>
                <ul className="upcoming">
                {data.upcoming.map((b) => (
                  <li key={b.id}>
                    <strong>
                      {formatInstantDate(b.startsAt)} {formatTime(b.startsAt)}
                    </strong>
                    <span>
                      {b.customer.name}, {b.service.name.toLowerCase()} hos {b.stylist.name}
                    </span>
                  </li>
                ))}
                </ul>
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
