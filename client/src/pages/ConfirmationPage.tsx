import { Link, useParams } from 'react-router-dom';
import { formatDuration, formatPrice } from '@salon/shared';
import { ErrorBox, Loading } from '../components/ui.tsx';
import { formatInstantDate, formatTime, icsFor } from '../lib/format.ts';
import { useBooking, useSiteInfo } from '../lib/queries.ts';
import { useTitle } from '../lib/useTitle.ts';

export function ConfirmationPage() {
  const { id = '' } = useParams();
  const { data: booking, isPending, error } = useBooking(id);
  const { data: info } = useSiteInfo();
  useTitle('Din bokning');

  if (isPending) return <Loading />;
  if (error || !booking) return <ErrorBox error={error} />;

  const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(icsFor(booking))}`;

  return (
    <section className="page narrow">
      <h1>{booking.status === 'CANCELLED' ? 'Bokningen är avbokad' : 'Tack, du är bokad!'}</h1>
      {booking.status === 'BOOKED' && info && (
        <p>
          {info.sendsMail
            ? `En bekräftelse har skickats till ${booking.customer.email}.`
            : 'Du hittar tiden under Mina bokningar. Det här är en demo, så inget mejl skickas.'}
        </p>
      )}

      <dl className="summary">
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

      <div className="row">
        {booking.status === 'BOOKED' && (
          <a className="button" href={ics} download="salongen-bokning.ics">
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
