import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  formatDuration,
  formatMinutes,
  formatPrice,
  todayIn,
  toZoned,
  WEEKDAYS,
  type OpeningHours,
  type Service,
  type Stylist,
} from '@salon/shared';
import { AvailableTimes } from '../components/AvailableTimes.tsx';
import { Avatar } from '../components/Avatar.tsx';
import { ErrorBox, Loading } from '../components/ui.tsx';
import { formatTime, relativeDay } from '../lib/format.ts';
import { mapsHref, phoneHref, SALON } from '../lib/salon.ts';
import { useMe, useNextSlot, useOpeningHours, useServices, useStylists } from '../lib/queries.ts';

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
  const today = todayIn(now);

  return (
    <>
      <section className="hero">
        {services.data && stylists.data ? (
          <AvailableTimes services={services.data} stylists={stylists.data} now={now} />
        ) : (
          <div className="times">
            <h1>Lediga tider</h1>
            {!services.error && !stylists.error && <Loading />}
            <ErrorBox error={services.error ?? stylists.error} />
          </div>
        )}
        {hours.data && (
          <div className="hero-foot">
            <OpenStatus hours={hours.data} now={now} />
            {me === null && (
              <p>
                Tittar du på projektet? <Link to="/logga-in">Prova som kund, frisör eller admin</Link>
              </p>
            )}
          </div>
        )}
      </section>

      <section className="page home" id="tjanster">
        <div className="section-head">
          <h2>Priser och behandlingar</h2>
          <Link to="/boka" className="text-link">
            Se alla lediga tider
          </Link>
        </div>
        {services.isPending && <Loading />}
        <ErrorBox error={services.error} />
        <ul className="price-list" aria-label="Prislista">
          {services.data?.map((s) => <PriceRow key={s.id} service={s} />)}
        </ul>
      </section>

      <section className="page home band" id="frisorer">
        <div className="section-head">
          <h2>Våra frisörer</h2>
        </div>
        <ErrorBox error={stylists.error} />
        <div className="team">
          {stylists.data?.map((s) => (
            <StylistProfile key={s.id} stylist={s} services={services.data ?? []} today={today} now={now} />
          ))}
        </div>
      </section>

      <section className="page home" id="hitta-hit">
        <div className="section-head">
          <h2>Öppettider och hitta hit</h2>
        </div>
        <div className="visit-grid">
          <div>
            <table className="hours-table" aria-label="Öppettider">
              <tbody>
                {hours.data?.map((h) => {
                  const isToday = h.weekday === toZoned(now).weekday;
                  return (
                    <tr key={h.weekday} className={isToday ? 'today' : ''} aria-current={isToday ? 'date' : undefined}>
                      <th scope="row">
                        {WEEKDAYS[h.weekday - 1]}
                        {isToday && <span className="today-tag">Idag</span>}
                      </th>
                      <td>{h.startMin === null ? 'Stängt' : `${formatMinutes(h.startMin)}–${formatMinutes(h.endMin!)}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="visit-place">
            <MapArt />
            <div className="visit-info">
              <h3>Salongen</h3>
              <p>{SALON.address}</p>
              <p className="muted small">Tre minuter från T-Centralen, uppgång Sergels torg.</p>
              <div className="row">
                <a className="button small" href={phoneHref(SALON.phone)}>
                  Ring {SALON.phone}
                </a>
                <a className="button small ghost" href={mapsHref(SALON.address)} target="_blank" rel="noreferrer">
                  Vägbeskrivning
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="cta">
        <div>
          <h2>Dags för en ny frisyr?</h2>
          <p>Det tar en minut att boka, och du ser direkt vilka tider som är lediga.</p>
        </div>
        <Link to="/boka" className="button light large">
          Boka tid nu
        </Link>
      </section>
    </>
  );
}

/** "Öppet nu, stänger 18:00" eller "Stängt, öppnar imorgon 09:00", i svensk tid. */
export function openStatus(hours: OpeningHours[], now: Date): { open: boolean; text: string } {
  const z = toZoned(now);
  const todays = hours.find((h) => h.weekday === z.weekday);
  if (todays?.startMin != null && todays.endMin != null && z.minutes >= todays.startMin && z.minutes < todays.endMin) {
    return { open: true, text: `Öppet nu · stänger ${formatMinutes(todays.endMin)}` };
  }
  // Leta upp nästa öppning, idag (om den inte har börjat än) eller de kommande dagarna.
  for (let i = 0; i < 7; i++) {
    const weekday = ((z.weekday - 1 + i) % 7) + 1;
    const h = hours.find((x) => x.weekday === weekday);
    if (h?.startMin == null) continue;
    if (i === 0 && z.minutes >= h.startMin) continue;
    const when = i === 0 ? 'idag' : i === 1 ? 'imorgon' : WEEKDAYS[weekday - 1].toLowerCase();
    return { open: false, text: `Stängt · öppnar ${when} ${formatMinutes(h.startMin)}` };
  }
  return { open: false, text: 'Stängt' };
}

function OpenStatus({ hours, now }: { hours: OpeningHours[]; now: Date }) {
  const status = openStatus(hours, now);
  return (
    <p className={`open-status${status.open ? ' open' : ''}`}>
      <span className="dot" aria-hidden />
      {status.text}
    </p>
  );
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
  const firstName = s.name.split(' ')[0];
  return (
    <article className="stylist">
      <header>
        <Avatar name={s.name} size={56} />
        <div>
          <h3>{s.name}</h3>
          <p className="muted small">{s.title}</p>
        </div>
      </header>
      <p>{s.bio}</p>
      <p className="stylist-next small">
        {slot && service ? (
          <>
            Ledig {relativeDay(slot.startsAt, now)} {formatTime(slot.startsAt)}
          </>
        ) : (
          <span className="muted">&nbsp;</span>
        )}
      </p>
      <Link to={`/boka?frisor=${s.id}`} className="button small ghost">
        Boka hos {firstName}
      </Link>
    </article>
  );
}

/** En stiliserad karta (inga externa kartbilder behövs). */
function MapArt() {
  return (
    <svg className="map-art" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Karta över området runt salongen">
      <rect width="320" height="180" className="map-bg" />
      <path d="M0 120 C80 100 140 150 220 110 S320 90 320 90" className="map-water" />
      <path d="M0 60H320M0 150H320M70 0V180M180 0V180M260 0V180M20 0L140 180" className="map-street" />
      <path d="M0 95H320M120 0V180" className="map-main" />
      <g transform="translate(120 95)">
        <circle r="22" className="map-pulse" />
        <path d="M0 -4c-6 0-10 4-10 9 0 7 10 17 10 17s10-10 10-17c0-5-4-9-10-9z" transform="translate(0 -18)" className="map-pin" />
      </g>
    </svg>
  );
}
