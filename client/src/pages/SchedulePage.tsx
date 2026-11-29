import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDays, formatPrice, isDateString, todayIn, type Booking } from '@salon/shared';
import { DaySchedule } from '../components/DaySchedule.tsx';
import { Empty, ErrorBox, Loading } from '../components/ui.tsx';
import { formatDate, formatTime } from '../lib/format.ts';
import { useCancelBooking, useMe, useSchedule } from '../lib/queries.ts';

/** Dagsschema. Frisörer ser sitt eget, admin ser hela salongen. */
export function SchedulePage() {
  const [params, setParams] = useSearchParams();
  const { data: me } = useMe();
  const today = todayIn(new Date());
  const param = params.get('datum');
  const date = param && isDateString(param) ? param : today;
  const schedule = useSchedule(date);
  const [selected, setSelected] = useState<Booking | null>(null);
  const go = (d: string) => {
    setSelected(null);
    setParams(d === today ? {} : { datum: d });
  };

  const day = schedule.data;
  const current = selected && day?.bookings.find((b) => b.id === selected.id);
  const revenue = day?.bookings.reduce((s, b) => s + b.priceSek, 0) ?? 0;

  return (
    <section className={me?.role === 'ADMIN' ? '' : 'page wide'}>
      <div className="toolbar">
        <h1>{me?.role === 'ADMIN' ? 'Schema' : 'Mitt schema'}</h1>
        <div className="date-nav">
          <button className="icon-button" onClick={() => go(addDays(date, -1))} aria-label="Föregående dag">
            ‹
          </button>
          <input type="date" value={date} onChange={(e) => isDateString(e.target.value) && go(e.target.value)} aria-label="Välj datum" />
          <button className="icon-button" onClick={() => go(addDays(date, 1))} aria-label="Nästa dag">
            ›
          </button>
          <button className="button small ghost" onClick={() => go(today)} disabled={date === today}>
            Idag
          </button>
        </div>
      </div>

      <p className="muted">
        {formatDate(date)}
        {day && ` · ${day.bookings.length} bokningar · ${formatPrice(revenue)}`}
      </p>

      {schedule.isPending && <Loading />}
      <ErrorBox error={schedule.error} />
      {day && day.stylists.every((s) => s.hours.length === 0) && day.bookings.length === 0 && <Empty>Ingen arbetar den här dagen.</Empty>}

      {day && (
        <div className="schedule-layout">
          <div className="schedule-scroll">
            <DaySchedule day={day} selectedId={current?.id ?? null} onSelect={setSelected} />
          </div>
          {current && <BookingDetails booking={current} onClose={() => setSelected(null)} />}
        </div>
      )}
    </section>
  );
}

function BookingDetails({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const cancel = useCancelBooking();
  return (
    <aside className="card details" aria-label="Bokningsdetaljer">
      <div className="details-head">
        <h2>{booking.customer.name}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Stäng">
          ×
        </button>
      </div>
      <dl className="summary compact">
        <div>
          <dt>Tid</dt>
          <dd>
            {formatTime(booking.startsAt)}–{formatTime(booking.endsAt)}
          </dd>
        </div>
        <div>
          <dt>Tjänst</dt>
          <dd>
            {booking.service.name}, {formatPrice(booking.priceSek)}
          </dd>
        </div>
        <div>
          <dt>Frisör</dt>
          <dd>{booking.stylist.name}</dd>
        </div>
        <div>
          <dt>E-post</dt>
          <dd>
            <a href={`mailto:${booking.customer.email}`}>{booking.customer.email}</a>
          </dd>
        </div>
        {booking.customer.phone && (
          <div>
            <dt>Telefon</dt>
            <dd>
              <a href={`tel:${booking.customer.phone.replace(/[\s-]/g, '')}`}>{booking.customer.phone}</a>
            </dd>
          </div>
        )}
        {booking.note && (
          <div>
            <dt>Meddelande</dt>
            <dd>{booking.note}</dd>
          </div>
        )}
      </dl>
      {booking.canCancel && (
        <button
          className="button danger block"
          disabled={cancel.isPending}
          onClick={() => {
            if (window.confirm(`Avboka ${booking.customer.name} kl. ${formatTime(booking.startsAt)}? Kunden får ett mejl.`)) {
              cancel.mutate(booking.id, { onSuccess: onClose });
            }
          }}
        >
          {cancel.isPending ? 'Avbokar…' : 'Avboka'}
        </button>
      )}
      <ErrorBox error={cancel.error} />
    </aside>
  );
}
