import { Link } from 'react-router-dom';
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
import { Avatar } from '../components/Avatar.tsx';
import { ErrorBox, Loading } from '../components/ui.tsx';
import { formatTime, relativeDay } from '../lib/format.ts';
import { mapsHref, phoneHref, SALON } from '../lib/salon.ts';
import { useNextSlot, useOpeningHours, useServices, useStylists } from '../lib/queries.ts';


export function HomePage({ now = new Date() }: { now?: Date }) {
  const services = useServices();
  const stylists = useStylists();
  const hours = useOpeningHours();
  const today = todayIn(now);

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-text">
            <p className="eyebrow">Frisör i centrala Stockholm</p>
            <h1>Ett hantverk du märker varje morgon.</h1>
            <p className="lead">Klippning, färg och skägg av erfarna frisörer. Se lediga tider direkt och boka på en minut.</p>
            <div className="hero-actions">
              <Link to="/boka" className="button primary large">
                Boka tid
              </Link>
              <a href="#tjanster" className="button ghost large">
                Se priser
              </a>
            </div>
            {hours.data && <OpenStatus hours={hours.data} now={now} />}
          </div>
          <div className="hero-visual">
            <HeroArt />
            <NextSlotCard service={services.data?.[0]} today={today} now={now} />
          </div>
        </div>
      </section>

      <section className="perks" aria-label="Därför bokar du hos oss">
        <Perk icon="clock" title="Boka dygnet runt" text="Se alla lediga tider och boka när det passar dig." />
        <Perk icon="mail" title="Bekräftelse direkt" text="Du får ett mejl och kan lägga tiden i kalendern." />
        <Perk icon="undo" title="Avboka själv" text="Ändrade planer? Avboka fram till två timmar innan." />
      </section>

      <section className="page home" id="tjanster">
        <div className="section-head">
          <div>
            <p className="eyebrow">Tjänster</p>
            <h2>Priser och behandlingar</h2>
          </div>
          <Link to="/boka" className="text-link">
            Se alla lediga tider →
          </Link>
        </div>
        {services.isPending && <Loading />}
        <ErrorBox error={services.error} />
        <ul className="service-grid">
          {services.data?.map((s) => <ServiceCard key={s.id} service={s} />)}
        </ul>
      </section>

      <section className="page home band">
        <div className="section-head">
          <div>
            <p className="eyebrow">Teamet</p>
            <h2>Våra frisörer</h2>
          </div>
        </div>
        <ErrorBox error={stylists.error} />
        <div className="stylist-grid">
          {stylists.data?.map((s) => (
            <StylistCard key={s.id} stylist={s} services={services.data ?? []} today={today} now={now} />
          ))}
        </div>
      </section>

      <section className="page home" id="hitta-hit">
        <div className="section-head">
          <div>
            <p className="eyebrow">Besök oss</p>
            <h2>Öppettider och hitta hit</h2>
          </div>
        </div>
        <div className="visit-grid">
          <div className="card">
            <h3>Öppettider</h3>
            <table className="hours-table">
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
          <div className="card visit-card">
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
        <h2>Dags för en ny frisyr?</h2>
        <p>Det tar en minut att boka, och du ser direkt vilka tider som är lediga.</p>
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

function NextSlotCard({ service, today, now }: { service?: Service; today: string; now: Date }) {
  const { slot, isPending } = useNextSlot(service?.id ?? null, null, today);
  return (
    <div className="next-slot card" aria-live="polite">
      <span className="next-label">Nästa lediga tid</span>
      {!service || isPending ? (
        <span className="next-time skeleton" aria-label="Hämtar nästa lediga tid" />
      ) : slot ? (
        <>
          <span className="next-time">
            {relativeDay(slot.startsAt, now)} <strong>{formatTime(slot.startsAt)}</strong>
          </span>
          <span className="muted small">
            {service.name} · {formatPrice(service.priceSek)}
          </span>
          <Link className="button primary block" to={`/boka?tjanst=${service.id}&frisor=valfri&tid=${encodeURIComponent(slot.startsAt)}`}>
            Boka den här tiden
          </Link>
        </>
      ) : (
        <span className="muted">Inga lediga tider de närmaste två veckorna.</span>
      )}
    </div>
  );
}

function ServiceCard({ service: s }: { service: Service }) {
  return (
    <li className="service-card">
      <span className="service-icon" aria-hidden>
        <Icon name={iconFor(s.name)} />
      </span>
      <div className="service-body">
        <h3>{s.name}</h3>
        <p className="muted">{s.description}</p>
      </div>
      <div className="service-foot">
        <span className="price">{formatPrice(s.priceSek)}</span>
        <span className="chip">{formatDuration(s.durationMin)}</span>
        <Link to={`/boka?tjanst=${s.id}`} className="button small" aria-label={`Boka ${s.name}`}>
          Boka
        </Link>
      </div>
    </li>
  );
}

function StylistCard({ stylist: s, services, today, now }: { stylist: Stylist; services: Service[]; today: string; now: Date }) {
  // Frisörens första tjänst i prislistan, för att visa när hen har tid härnäst.
  const service = services.find((x) => s.serviceIds.includes(x.id));
  const { slot } = useNextSlot(service?.id ?? null, s.id, today);
  const firstName = s.name.split(' ')[0];
  return (
    <article className="card stylist-card">
      <div className="portrait">
        <Avatar name={s.name} size={72} />
      </div>
      <h3>{s.name}</h3>
      <p className="eyebrow">{s.title}</p>
      <p className="muted">{s.bio}</p>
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

function Perk({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <div className="perk">
      <span className="perk-icon" aria-hidden>
        <Icon name={icon} />
      </span>
      <div>
        <strong>{title}</strong>
        <p className="muted small">{text}</p>
      </div>
    </div>
  );
}

// --- Ikoner och illustrationer ---------------------------------------------------

type IconName = 'scissors' | 'color' | 'beard' | 'child' | 'clock' | 'mail' | 'undo';

/** Väljer en ikon efter vad tjänsten heter. Allt som inte känns igen blir en sax. */
export function iconFor(name: string): IconName {
  const n = name.toLowerCase();
  if (/färg|slingor|toning/.test(n)) return 'color';
  if (/skägg|rakning/.test(n)) return 'beard';
  if (/barn/.test(n)) return 'child';
  return 'scissors';
}

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    scissors: (
      <>
        <circle cx="6" cy="6" r="3" />
        <circle cx="6" cy="18" r="3" />
        <path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12" />
      </>
    ),
    color: (
      <>
        <path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z" />
        <path d="M9 15a3 3 0 003 3" />
      </>
    ),
    beard: (
      <>
        <path d="M5 8v3a7 7 0 0014 0V8" />
        <path d="M9 14c1 1 2 1.3 3 1.3s2-.3 3-1.3M8 5h8" />
      </>
    ),
    child: (
      <>
        <circle cx="12" cy="9" r="5" />
        <path d="M10 9h.01M14 9h.01M10.5 11.5a2 2 0 003 0M7 20c1-2.5 3-3.5 5-3.5s4 1 5 3.5" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </>
    ),
    undo: <path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11" />,
  };
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

/** Dekorativa ringar bakom "Nästa lediga tid"-kortet, med en liten sax i guld. */
function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 400 400" aria-hidden>
      <circle cx="200" cy="200" r="175" className="ring" />
      <circle cx="200" cy="200" r="135" className="ring faint" />
      <g className="lines" transform="translate(300 40) rotate(35) scale(0.9)">
        <circle cx="0" cy="0" r="13" />
        <circle cx="0" cy="42" r="13" />
        <path d="M11 7L62 36M11 35L62 6" />
      </g>
      <circle cx="62" cy="318" r="6" className="spark" />
      <circle cx="340" cy="290" r="4" className="spark" />
    </svg>
  );
}

/** En stiliserad karta (inga externa kartbilder behövs). */
function MapArt() {
  return (
    <svg className="map-art" viewBox="0 0 320 180" role="img" aria-label="Karta över området runt salongen">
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
