import { Link, useParams } from 'react-router-dom';
import { formatDuration, formatPrice } from '@salon/shared';
import { ErrorBox, Loading } from '../components/ui.tsx';
import { formatInstantDate, formatTime, icsFor } from '../lib/format.ts';
import { useBooking } from '../lib/queries.ts';

export function ConfirmationPage() {
  const { id = '' } = useParams();
  const { data: booking, isPending, error } = useBooking(id);

  if (isPending) return <Loading />;
  if (error || !booking) return <ErrorBox error={error} />;

  const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(icsFor(booking))}`;

  return (
    <section className="page narrow center">
      <div className="success-mark" aria-hidden>
        ✓
      </div>
      <h1>{booking.status === 'CANCELLED' ? 'Bokningen är avbokad' : 'Tack, du är bokad!'}</h1>
      <p className="muted">En bekräftelse har skickats till {booking.customer.email}.</p>

      <dl className="card summary left">
        <div>
          <dt>Tjänst</dt>
          <dd>
            {booking.service.name} <span className="muted">({formatDuration(booking.service.durationMin)})</span>
          </dd>
        </div>
        <div>
          <dt>Frisör</dt>
          <dd>{booking.stylist.name}</dd>
        </div>
        <div>
          <dt>Tid</dt>
          <dd>
            {formatInstantDate(booking.startsAt)} kl. {formatTime(booking.startsAt)}
          </dd>
        </div>
        <div>
          <dt>Pris</dt>
          <dd>{formatPrice(booking.priceSek)}, betalas på plats</dd>
        </div>
      </dl>

      <div className="row center">
        {booking.status === 'BOOKED' && (
          <a className="button ghost" href={ics} download="salongen-bokning.ics">
            Lägg till i kalendern
          </a>
        )}
        <Link className="button primary" to="/mina-bokningar">
          Mina bokningar
        </Link>
      </div>
    </section>
  );
}
