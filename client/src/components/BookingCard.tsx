import { useState } from 'react';
import { BOOKING_RULES, formatPrice, type Booking } from '@salon/shared';
import { formatInstantDate, formatTime } from '../lib/format.ts';
import { useCancelBooking } from '../lib/queries.ts';
import { ErrorBox } from './ui.tsx';

/** En bokning med möjlighet att avboka, med en extra bekräftelse innan. */
export function BookingCard({ booking, now = new Date() }: { booking: Booking; now?: Date }) {
  const cancel = useCancelBooking();
  const [confirming, setConfirming] = useState(false);
  const upcoming = booking.status === 'BOOKED' && new Date(booking.startsAt) > now;

  return (
    <article className={`card booking-card${booking.status === 'CANCELLED' ? ' cancelled' : ''}`}>
      <div className="booking-when">
        <span className="booking-time">{formatTime(booking.startsAt)}</span>
        <span className="muted small">{formatInstantDate(booking.startsAt)}</span>
      </div>
      <div className="booking-what">
        <strong>{booking.service.name}</strong>
        <span className="muted">
          hos {booking.stylist.name} · {formatPrice(booking.priceSek)}
        </span>
        {booking.status === 'CANCELLED' && <span className="badge">Avbokad</span>}
      </div>
      {upcoming && (
        <div className="booking-actions">
          {booking.canCancel ? (
            confirming ? (
              <>
                <span className="small">Avboka tiden?</span>
                <button className="button small danger" onClick={() => cancel.mutate(booking.id)} disabled={cancel.isPending}>
                  {cancel.isPending ? 'Avbokar…' : 'Ja, avboka'}
                </button>
                <button className="button small ghost" onClick={() => setConfirming(false)} disabled={cancel.isPending}>
                  Nej
                </button>
              </>
            ) : (
              <button className="button small ghost" onClick={() => setConfirming(true)}>
                Avboka
              </button>
            )
          ) : (
            <span className="muted small">
              Mindre än {BOOKING_RULES.cancelDeadlineMin / 60} timmar kvar. Ring oss för att avboka.
            </span>
          )}
        </div>
      )}
      <ErrorBox error={cancel.error} />
    </article>
  );
}
