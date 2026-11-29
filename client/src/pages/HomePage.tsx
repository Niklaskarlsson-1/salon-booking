import { Link } from 'react-router-dom';
import { formatDuration, formatMinutes, formatPrice, WEEKDAYS } from '@salon/shared';
import { Avatar } from '../components/Avatar.tsx';
import { ErrorBox, Loading } from '../components/ui.tsx';
import { useOpeningHours, useServices, useStylists } from '../lib/queries.ts';

export function HomePage() {
  const services = useServices();
  const stylists = useStylists();
  const hours = useOpeningHours();

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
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
        </div>
      </section>

      <section className="page" id="tjanster">
        <h2>Tjänster och priser</h2>
        {services.isPending && <Loading />}
        <ErrorBox error={services.error} />
        <ul className="service-list">
          {services.data?.map((s) => (
            <li key={s.id} className="service-row">
              <div>
                <h3>{s.name}</h3>
                <p className="muted">{s.description}</p>
              </div>
              <div className="service-meta">
                <span className="price">{formatPrice(s.priceSek)}</span>
                <span className="muted small">{formatDuration(s.durationMin)}</span>
              </div>
              <Link to={`/boka?tjanst=${s.id}`} className="button small" aria-label={`Boka ${s.name}`}>
                Boka
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="page">
        <h2>Våra frisörer</h2>
        <ErrorBox error={stylists.error} />
        <div className="stylist-grid">
          {stylists.data?.map((s) => (
            <article key={s.id} className="card stylist-card">
              <Avatar name={s.name} size={64} />
              <h3>{s.name}</h3>
              <p className="eyebrow">{s.title}</p>
              <p className="muted">{s.bio}</p>
              <Link to={`/boka?frisor=${s.id}`} className="button small ghost">
                Boka hos {s.name.split(' ')[0]}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="page">
        <h2>Öppettider</h2>
        <table className="hours-table">
          <tbody>
            {hours.data?.map((h) => (
              <tr key={h.weekday}>
                <th scope="row">{WEEKDAYS[h.weekday - 1]}</th>
                <td>{h.startMin === null ? 'Stängt' : `${formatMinutes(h.startMin)}–${formatMinutes(h.endMin!)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
