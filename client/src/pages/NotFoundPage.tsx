import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <section className="page narrow center">
      <h1>Sidan finns inte</h1>
      <p className="muted">Adressen kan vara felstavad, eller så har sidan flyttats.</p>
      <Link to="/" className="button primary">
        Till startsidan
      </Link>
    </section>
  );
}
