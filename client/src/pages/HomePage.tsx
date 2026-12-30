import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  addDays,
  BOOKING_RULES,
  formatDuration,
  formatMinutes,
  formatPrice,
  holidayName,
  todayIn,
  toZoned,
  WEEKDAYS,
  type OpeningHours,
  type Service,
  type Stylist,
} from '@salon/shared';
import { AvailableTimes } from '../components/AvailableTimes.tsx';
import { ErrorBox, Loading } from '../components/ui.tsx';
import { formatDate, formatTime, relativeDay } from '../lib/format.ts';
import { phoneHref, SALON } from '../lib/salon.ts';
import { useMe, useNextSlot, useOpeningHours, useServices, useStylists } from '../lib/queries.ts';
import { useTitle } from '../lib/useTitle.ts';

export function HomePage({ now = new Date() }: { now?: Date }) {
  const services = useServices();
  const stylists = useStylists();
  const hours = useOpeningHours();
  const { data: me } = useMe();
  const { hash, key } = useLocation();
  const ready = !services.isPending && !stylists.isPending && !hours.isPending;

  // Rulla till rätt del först när innehållet har hämtats, annars flyttar det sig efteråt.
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [ready, hash, key]);
  useTitle('Lediga tider hos frisören');
  const today = todayIn(now);
  const error = services.error ?? stylists.error ?? hours.error;

  // Hela sidan visas på en gång. Annars skulle varje del knuffa ner nästa när den kommer.
  if (!services.data || !stylists.data || !hours.data) {
    return (
      <section className="hero">
        <div className="hero-inner">
          <h1>Lediga tider</h1>
          {error ? <ErrorBox error={error} /> : <Loading />}
        </div>
      </section>
    );
  }

  const holidays = upcomingHolidays(today);
  const weekday = toZoned(now).weekday;

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <AvailableTimes services={services.data} stylists={stylists.data} now={now} />
          <div className="hero-foot">
            <p className="open-status">{openStatus(hours.data, now).text}</p>
            {!me && (
              <p>
                Tittar du på projektet? <Link to="/logga-in">Prova som kund, frisör eller admin</Link>
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="home" id="tjanster">
        <h2>Priser</h2>
        <ul className="price-list" aria-label="Prislista">
          {services.data.map((s) => (
            <PriceRow key={s.id} service={s} />
          ))}
        </ul>
      </section>

      <section className="home" id="frisorer">
        <h2>Frisörer</h2>
        {stylists.data.map((s) => (
          <StylistProfile key={s.id} stylist={s} services={services.data} today={today} now={now} />
        ))}
      </section>

      <section className="home" id="hitta-hit">
        <h2>Öppettider</h2>
        <div className="visit">
          <table className="hours-table" aria-label="Öppettider">
            <tbody>
              {hours.data.map((h) => (
                <tr key={h.weekday} aria-current={h.weekday === weekday ? 'date' : undefined}>
                  <th scope="row">{WEEKDAYS[h.weekday - 1]}</th>
                  <td>{h.startMin === null ? 'Stängt' : `${formatMinutes(h.startMin)}–${formatMinutes(h.endMin!)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            {holidays.length > 0 && (
              <>
                <h3>Stängt på helgdagar</h3>
                <ul className="holidays">
                  {holidays.map((h) => (
                    <li key={h.date}>
                      {formatDate(h.date)}, {h.name}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h3>Kontakt</h3>
            <p>
              {SALON.address}
              <br />
              <a href={phoneHref(SALON.phone)}>{SALON.phone}</a>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

/** Helgdagar som ligger inom den tid man kan boka. */
export function upcomingHolidays(today: string) {
  return Array.from({ length: BOOKING_RULES.horizonDays + 1 }, (_, i) => addDays(today, i)).flatMap((date) => {
    const name = holidayName(date);
    return name ? [{ date, name }] : [];
  });
}

/** "Öppet nu, stänger 18:00" eller "Stängt, öppnar imorgon 09:00", i svensk tid. */
export function openStatus(hours: OpeningHours[], now: Date): { open: boolean; text: string } {
  const z = toZoned(now);
  const todays = holidayName(z.date) ? undefined : hours.find((h) => h.weekday === z.weekday);
  if (todays?.startMin != null && todays.endMin != null && z.minutes >= todays.startMin && z.minutes < todays.endMin) {
    return { open: true, text: `Öppet nu, stänger ${formatMinutes(todays.endMin)}` };
  }
  // Leta upp nästa öppning, idag (om den inte har börjat än) eller de kommande dagarna.
  for (let i = 0; i < 7; i++) {
    const weekday = ((z.weekday - 1 + i) % 7) + 1;
    if (holidayName(addDays(z.date, i))) continue;
    const h = hours.find((x) => x.weekday === weekday);
    if (h?.startMin == null) continue;
    if (i === 0 && z.minutes >= h.startMin) continue;
    const when = i === 0 ? 'idag' : i === 1 ? 'imorgon' : WEEKDAYS[weekday - 1].toLowerCase();
    return { open: false, text: `Stängt, öppnar ${when} ${formatMinutes(h.startMin)}` };
  }
  return { open: false, text: 'Stängt' };
}

function PriceRow({ service: s }: { service: Service }) {
  return (
    <li>
      <div className="price-what">
        <h3>{s.name}</h3>
        <p className="muted">{s.description}</p>
      </div>
      <span className="price-time muted">{formatDuration(s.durationMin)}</span>
      <span className="price">{formatPrice(s.priceSek)}</span>
      <Link to={`/boka?tjanst=${s.id}`} className="button small" aria-label={`Boka ${s.name}`}>
        Boka
      </Link>
    </li>
  );
}

function StylistProfile({ stylist: s, services, today, now }: { stylist: Stylist; services: Service[]; today: string; now: Date }) {
  // Frisörens första tjänst i prislistan, för att visa när hen har tid härnäst.
  const service = services.find((x) => s.serviceIds.includes(x.id));
  const { slot } = useNextSlot(service?.id ?? null, s.id, today);
  return (
    <article className="stylist">
      <div>
        <h3>{s.name}</h3>
        <p className="muted">{s.title}</p>
      </div>
      <p>{s.bio}</p>
      <p className="stylist-next">{slot && `Ledig ${relativeDay(slot.startsAt, now)} ${formatTime(slot.startsAt)}`}</p>
      <Link to={`/boka?frisor=${s.id}`} className="button small" aria-label={`Boka hos ${s.name}`}>
        Boka
      </Link>
    </article>
  );
}
