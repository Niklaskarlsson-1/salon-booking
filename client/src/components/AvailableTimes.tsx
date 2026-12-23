import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BOOKING_RULES, formatDuration, formatPrice, todayIn, type DayAvailability, type Service, type Slot, type Stylist } from '@salon/shared';
import { formatInstantDate, relativeDay } from '../lib/format.ts';
import { useAvailability } from '../lib/queries.ts';
import { ErrorBox } from './ui.tsx';

const DAYS_SHOWN = 4;
const TIMES_SHOWN = 4;

/** Tjänsten som flest frisörer utför, så att listan blir så full som möjligt från början. */
export function defaultService(services: Service[], stylists: Stylist[]) {
  const count = (s: Service) => stylists.filter((x) => x.serviceIds.includes(s.id)).length;
  return services.reduce<Service | undefined>((best, s) => (best && count(best) >= count(s) ? best : s), undefined);
}

/** Några tider jämnt fördelade över dagen, alltid med den första och den sista. */
export function spread(slots: Slot[], max = TIMES_SHOWN): Slot[] {
  if (slots.length <= max) return slots;
  return Array.from({ length: max }, (_, i) => slots[Math.round((i * (slots.length - 1)) / (max - 1))]);
}

/** Startsidans första vy: vem som är ledig och när, med ett klick till bekräftelsen. */
export function AvailableTimes({ services, stylists, now }: { services: Service[]; stylists: Stylist[]; now: Date }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const service = services.find((s) => s.id === chosen) ?? defaultService(services, stylists);
  const availability = useAvailability(service?.id ?? null, null, todayIn(now), BOOKING_RULES.maxDaysPerRequest);
  if (!service) return null;

  // Vid byte av tjänst ligger de gamla tiderna kvar tills de nya har hämtats. De ska inte gå att boka.
  const loading = availability.isPending || availability.isPlaceholderData;
  const days = (availability.data ?? []).filter((d) => d.slots.length > 0).slice(0, DAYS_SHOWN);
  const day = days.find((d) => d.date === date) ?? days[0];
  const team = stylists.filter((s) => s.serviceIds.includes(service.id));

  return (
    <div className="times">
      <h1>Lediga tider för {service.name.toLowerCase()}</h1>
      <div className="times-service">
        <label>
          <span className="visually-hidden">Välj tjänst</span>
          <select value={service.id} onChange={(e) => setChosen(e.target.value)}>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <span>
          {formatPrice(service.priceSek)}, {formatDuration(service.durationMin)}. Avboka fram till två timmar innan.
        </span>
      </div>

      <ErrorBox error={availability.error} />
      {!availability.error && (
        <>
          <div className="times-days" role="group" aria-label="Välj dag">
            {days.map((d) => (
              <button key={d.date} aria-pressed={d === day} onClick={() => setDate(d.date)}>
                {dayLabel(d, now)}
              </button>
            ))}
            <Link to={`/boka?tjanst=${service.id}&frisor=valfri`}>Fler dagar</Link>
          </div>
          <ul className={`times-list${loading ? ' loading' : ''}`} aria-label="Frisörer och lediga tider" aria-busy={loading}>
            {team.map((s) => (
              <li key={s.id}>
                <div>
                  <h2>{s.name}</h2>
                  <p className="muted small">{s.title}</p>
                </div>
                {loading ? <span className="skeleton" /> : <Times stylist={s} service={service} day={day} />}
              </li>
            ))}
          </ul>
          {!loading && !day && <p className="muted">Inga lediga tider de närmaste två veckorna.</p>}
        </>
      )}
    </div>
  );
}

function Times({ stylist, service, day }: { stylist: Stylist; service: Service; day?: DayAvailability }) {
  const slots = day?.slots.filter((s) => s.stylistIds.includes(stylist.id)) ?? [];
  if (!day || slots.length === 0) return <p className="muted">Inga lediga tider den här dagen</p>;
  const base = `/boka?tjanst=${service.id}&frisor=${stylist.id}`;
  const shown = spread(slots);
  const rest = slots.length - shown.length;
  return (
    <div className="times-row">
      {shown.map((s) => (
        <Link
          key={s.startsAt}
          className="time"
          to={`${base}&tid=${encodeURIComponent(s.startsAt)}`}
          aria-label={`${s.time} hos ${stylist.name}, ${formatInstantDate(s.startsAt).toLowerCase()}`}
        >
          {s.time}
        </Link>
      ))}
      {rest > 0 && (
        <Link className="times-more" to={`${base}&vecka=${day.date}&datum=${day.date}`} aria-label={`${rest} till hos ${stylist.name}`}>
          {rest} till
        </Link>
      )}
    </div>
  );
}

function dayLabel(d: DayAvailability, now: Date) {
  const label = relativeDay(d.slots[0].startsAt, now);
  return label === 'imorgon' ? 'I morgon' : label === 'idag' ? 'I dag' : label.charAt(0).toUpperCase() + label.slice(1);
}
