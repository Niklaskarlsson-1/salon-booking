import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDays, formatPrice, isDateString, todayIn, type Booking } from '@salon/shared';
import { DaySchedule } from '../components/DaySchedule.tsx';
import { Empty, ErrorBox, Loading } from '../components/ui.tsx';
import { formatDate, formatTime } from '../lib/format.ts';
import { useCancelBooking, useMe, useSchedule } from '../lib/queries.ts';
import { useTitle } from '../lib/useTitle.ts';

/** Dagsschema. Frisörer ser sitt eget, admin ser hela salongen. */
export function SchedulePage() {
  const [params, setParams] = useSearchParams();
  const { data: me } = useMe();
  useTitle('Schema');
  const today = todayIn(new Date());
  const param = params.get('datum');
  const date = param && isDateString(param) ? param : today;
  const go = (d: string) => setParams(d === today ? {} : { datum: d });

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
          <button className="button small" onClick={() => go(today)} disabled={date === today}>
            Idag
          </button>
        </div>
      </div>
      <DayView key={date} date={date} />
    </section>
  );
}

/** En dags bokningar, med kontaktuppgifter för den man klickar på. */
export function DayView({ date }: { date: string }) {
  const schedule = useSchedule(date);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const day = schedule.data;
  const current = day?.bookings.find((b) => b.id === selectedId);
  const revenue = day?.bookings.reduce((sum, b) => sum + b.priceSek, 0) ?? 0;
  const closed = day?.stylists.every((s) => s.hours.length === 0) && day.bookings.length === 0;

  return (
    <>
      <p className="day-summary">
        {formatDate(date)}
        {day && `: ${day.bookings.length} ${day.bookings.length === 1 ? 'bokning' : 'bokningar'}, ${formatPrice(revenue)}`}
      </p>
      {schedule.isPending && <Loading />}
      <ErrorBox error={schedule.error} />
      {closed && <Empty>Ingen arbetar den här dagen.</Empty>}
      {day && !closed && (
        <div className="schedule-layout">
          <div className="schedule-scroll">
            <DaySchedule day={day} selectedId={current?.id ?? null} onSelect={(b) => setSelectedId(b.id)} />
          </div>
          {current && <BookingDetails booking={current} onClose={() => setSelectedId(null)} />}
        </div>
      )}
    </>
  );
}

function BookingDetails({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const cancel = useCancelBooking();

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  return (
    <aside className="details" aria-label="Bokningsdetaljer">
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
            if (window.confirm(`Avboka ${booking.customer.name} kl. ${formatTime(booking.startsAt)}?`)) {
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
