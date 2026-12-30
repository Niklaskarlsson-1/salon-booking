import { Link } from 'react-router-dom';
import { BookingCard } from '../components/BookingCard.tsx';
import { Empty, ErrorBox, Loading } from '../components/ui.tsx';
import { useMyBookings } from '../lib/queries.ts';
import { useTitle } from '../lib/useTitle.ts';

export function MyBookingsPage() {
  const { data, isPending, error } = useMyBookings();
  useTitle('Mina bokningar');
  const now = new Date();
  const upcoming = (data ?? [])
    .filter((b) => b.status === 'BOOKED' && new Date(b.startsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const history = (data ?? []).filter((b) => !upcoming.includes(b));

  return (
    <section className="page narrow">
      <h1>Mina bokningar</h1>
      {isPending && <Loading />}
      <ErrorBox error={error} />

      <h2>Kommande</h2>
      {data && upcoming.length === 0 && (
        <Empty>
          Du har inga kommande bokningar. <Link to="/boka">Boka en tid</Link>
        </Empty>
      )}
      <div className="stack">
        {upcoming.map((b) => (
          <BookingCard key={b.id} booking={b} />
        ))}
      </div>

      {history.length > 0 && (
        <>
          <h2>Tidigare och avbokade</h2>
          <div className="stack">
            {history.map((b) => (
              <BookingCard key={b.id} booking={b} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
