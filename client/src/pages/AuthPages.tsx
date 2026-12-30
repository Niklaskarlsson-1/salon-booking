import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { fieldErrors, loginSchema, registerSchema } from '@salon/shared/schemas';
import { ErrorBox, Field, fieldError } from '../components/ui.tsx';
import { ApiError } from '../lib/api.ts';
import { useLogin, useMe, useRegister } from '../lib/queries.ts';
import { useTitle } from '../lib/useTitle.ts';

/**
 * Vart man ska efter inloggning. Bara interna adresser, så att en länk inte kan
 * skicka iväg en till en annan sajt. Webbläsare tolkar "//" och "/\" som en annan domän.
 */
export function safeNext(next: string | null) {
  return next && next.startsWith('/') && !/^\/[/\\]/.test(next) && !next.includes('\\') ? next : '/';
}

/** Publika konton, så att den som tittar på projektet kan prova alla tre rollerna. Lösenordet finns i seed.ts. */
const DEMO_PASSWORD = 'salongen123';
const DEMO_ROLES = [
  { role: 'kund', email: 'kund@salongen.test', start: '/mina-bokningar', text: 'Se och avboka dina tider' },
  { role: 'frisör', email: 'elin@salongen.test', start: '/schema', text: 'Se dagens schema' },
  { role: 'admin', email: 'admin@salongen.test', start: '/admin', text: 'Styr priser, personal och bokningar' },
];

function useNext() {
  const [params] = useSearchParams();
  return safeNext(params.get('next'));
}

export function LoginPage() {
  useTitle('Logga in');
  const { data: me } = useMe();
  const login = useLogin();
  const navigate = useNavigate();
  const next = useNext();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (me && !login.isSuccess) return <Navigate to={next} replace />;

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = loginSchema.safeParse(form);
    setErrors(result.success ? {} : fieldErrors(result.error));
    if (result.success) login.mutate(result.data, { onSuccess: () => navigate(next, { replace: true }) });
  }

  function loginAs({ role, email, start }: (typeof DEMO_ROLES)[number]) {
    setErrors({});
    // En kund kan vara mitt i en bokning och ska tillbaka dit. De andra hamnar på sin egen sida.
    const target = role === 'kund' && next !== '/' && !next.startsWith('/admin') && !next.startsWith('/schema') ? next : start;
    login.mutate({ email, password: DEMO_PASSWORD }, { onSuccess: () => navigate(target, { replace: true }) });
  }

  return (
    <section className="page narrow">
      <h1>Logga in</h1>
      <section className="demo-box" aria-labelledby="demo-title">
        <h2 id="demo-title">Prova utan eget konto</h2>
        <p>Salongen är ett portfolioprojekt. Välj en roll så loggas du in direkt.</p>
        <ul>
          {DEMO_ROLES.map((d) => (
            <li key={d.role}>
              <button className="button" onClick={() => loginAs(d)} disabled={login.isPending}>
                Prova som {d.role}
              </button>
              <span>{d.text}</span>
            </li>
          ))}
        </ul>
      </section>
      <form className="form" onSubmit={submit} noValidate>
        <Field
          label="E-post"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          error={fieldError('email', errors, login.error)}
        />
        <Field
          label="Lösenord"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={fieldError('password', errors, login.error)}
        />
        {login.error instanceof ApiError && !Object.keys(login.error.fields).length && <ErrorBox error={login.error} />}
        <button className="button primary block" disabled={login.isPending}>
          {login.isPending ? 'Loggar in…' : 'Logga in'}
        </button>
      </form>
      <p className="center muted">
        Ny kund? <Link to={`/skapa-konto?next=${encodeURIComponent(next)}`}>Skapa ett konto</Link>
      </p>
    </section>
  );
}

export function RegisterPage() {
  useTitle('Skapa konto');
  const { data: me } = useMe();
  const register = useRegister();
  const navigate = useNavigate();
  const next = useNext();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (me && !register.isSuccess) return <Navigate to={next} replace />;

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = registerSchema.safeParse(form);
    setErrors(result.success ? {} : fieldErrors(result.error));
    if (result.success) register.mutate(form, { onSuccess: () => navigate(next, { replace: true }) });
  }

  return (
    <section className="page narrow">
      <h1>Skapa konto</h1>
      <p className="muted">Salongen är ett demoprojekt. Kontot och dina bokningar raderas automatiskt efter ungefär ett dygn.</p>
      <form className="form" onSubmit={submit} noValidate>
        <Field label="Namn" autoComplete="name" value={form.name} onChange={set('name')} error={fieldError('name', errors, register.error)} />
        <Field
          label="E-post"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={set('email')}
          error={fieldError('email', errors, register.error)}
        />
        <Field
          label="Telefon (valfritt)"
          type="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={set('phone')}
          error={fieldError('phone', errors, register.error)}
          hint="Så att vi kan nå dig om något ändras."
        />
        <Field
          label="Lösenord"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
          error={fieldError('password', errors, register.error)}
          hint="Minst 8 tecken."
        />
        {register.error instanceof ApiError && !Object.keys(register.error.fields).length && <ErrorBox error={register.error} />}
        <button className="button primary block" disabled={register.isPending}>
          {register.isPending ? 'Skapar konto…' : 'Skapa konto'}
        </button>
      </form>
      <p className="center muted">
        Har du redan ett konto? <Link to={`/logga-in?next=${encodeURIComponent(next)}`}>Logga in</Link>
      </p>
    </section>
  );
}
