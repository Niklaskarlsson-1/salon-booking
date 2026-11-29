import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { fieldErrors, loginSchema, registerSchema } from '@salon/shared';
import { ErrorBox, Field, fieldError } from '../components/ui.tsx';
import { ApiError } from '../lib/api.ts';
import { useLogin, useMe, useRegister } from '../lib/queries.ts';

/**
 * Vart man ska efter inloggning. Bara interna adresser, så att en länk inte kan
 * skicka iväg en till en annan sajt. Webbläsare tolkar "//" och "/\" som en annan domän.
 */
export function safeNext(next: string | null) {
  return next && next.startsWith('/') && !/^\/[/\\]/.test(next) && !next.includes('\\') ? next : '/';
}

function useNext() {
  const [params] = useSearchParams();
  return safeNext(params.get('next'));
}

export function LoginPage() {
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

  return (
    <section className="page narrow">
      <h1>Logga in</h1>
      <form className="card form" onSubmit={submit} noValidate>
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
      <aside className="demo-box">
        <strong>Demokonton</strong> (lösenord <code>salongen123</code>):
        <br />
        <code>kund@salongen.test</code> · <code>elin@salongen.test</code> (frisör) · <code>admin@salongen.test</code>
      </aside>
    </section>
  );
}

export function RegisterPage() {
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
      <form className="card form" onSubmit={submit} noValidate>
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
