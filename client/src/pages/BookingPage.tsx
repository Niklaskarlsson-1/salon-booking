import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { formatDuration, formatPrice, todayIn, type Service, type Stylist } from '@salon/shared';
import { Avatar } from '../components/Avatar.tsx';
import { SlotPicker, WeekStrip } from '../components/TimePicker.tsx';
import { Empty, ErrorBox, Loading } from '../components/ui.tsx';
import { ApiError } from '../lib/api.ts';
import { formatDate, formatInstantDate, formatTime } from '../lib/format.ts';
import { useAvailability, useCreateBooking, useMe, useServices, useStylists } from '../lib/queries.ts';

const ANY = 'valfri';

/**
 * Bokningen sker i fyra steg: tjänst, frisör, tid och bekräftelse.
 * Allt som valts ligger i adressen, så att bakåtknappen fungerar, länken går
 * att dela och valen finns kvar om man måste logga in innan man bekräftar.
 */
export function BookingPage() {
  const [params, setParams] = useSearchParams();
  const services = useServices();
  const stylists = useStylists();

  const serviceId = params.get('tjanst');
  const stylistParam = params.get('frisor');
  const startsAt = params.get('tid');
  const service = services.data?.find((s) => s.id === serviceId);
  const stylist = stylists.data?.find((s) => s.id === stylistParam);

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next);
  }

  if (services.isPending || stylists.isPending) return <Loading />;
  if (services.error || stylists.error) return <ErrorBox error={services.error ?? stylists.error} />;

  const step = !service ? 1 : !stylistParam ? 2 : !startsAt ? 3 : 4;
  const stylistLabel = stylistParam === ANY ? 'Valfri frisör' : stylist?.name;

  return (
    <section className="page booking">
      <h1>Boka tid</h1>
      <ol className="steps" aria-label="Steg">
        <StepSummary n={1} step={step} title="Tjänst" value={service?.name} onEdit={() => update({ tjanst: null, tid: null })} />
        <StepSummary n={2} step={step} title="Frisör" value={stylistLabel} onEdit={() => update({ frisor: null, tid: null })} />
        <StepSummary n={3} step={step} title="Tid" value={startsAt ? `${formatInstantDate(startsAt)} ${formatTime(startsAt)}` : undefined} onEdit={() => update({ tid: null })} />
        <StepSummary n={4} step={step} title="Bekräfta" />
      </ol>

      {step === 1 && (
        <ChooseService
          services={services.data}
          stylist={stylist}
          onChoose={(s) => update({ tjanst: s.id, frisor: stylist && !stylist.serviceIds.includes(s.id) ? null : stylistParam })}
        />
      )}
      {step === 2 && service && (
        <ChooseStylist stylists={stylists.data.filter((s) => s.serviceIds.includes(service.id))} onChoose={(id) => update({ frisor: id })} />
      )}
      {step === 3 && service && (
        <ChooseTime
          service={service}
          stylistId={stylistParam === ANY ? null : stylistParam}
          from={params.get('vecka') ?? todayIn(new Date())}
          date={params.get('datum')}
          onWeek={(from) => update({ vecka: from, datum: null })}
          onDate={(date) => update({ datum: date })}
          onChoose={(iso) => update({ tid: iso })}
        />
      )}
      {step === 4 && service && startsAt && (
        <Confirm service={service} stylistId={stylistParam === ANY ? null : stylistParam} stylistLabel={stylistLabel ?? ''} startsAt={startsAt} onChangeTime={() => update({ tid: null })} />
      )}
    </section>
  );
}

function StepSummary({ n, step, title, value, onEdit }: { n: number; step: number; title: string; value?: string; onEdit?: () => void }) {
  const state = n < step ? 'done' : n === step ? 'current' : 'todo';
  return (
    <li className={`step ${state}`} aria-current={state === 'current' ? 'step' : undefined}>
      <span className="step-number">{state === 'done' ? '✓' : n}</span>
      <span className="step-text">
        <span className="step-title">{title}</span>
        {state === 'done' && value && <span className="step-value">{value}</span>}
      </span>
      {state === 'done' && onEdit && (
        <button className="link-button small" onClick={onEdit} aria-label={`Ändra ${title.toLowerCase()}`}>
          Ändra
        </button>
      )}
    </li>
  );
}

function ChooseService({ services, stylist, onChoose }: { services: Service[]; stylist?: Stylist; onChoose: (s: Service) => void }) {
  const list = stylist ? services.filter((s) => stylist.serviceIds.includes(s.id)) : services;
  return (
    <div className="choices">
      <h2>Vad vill du boka?{stylist && <span className="muted"> hos {stylist.name}</span>}</h2>
      {list.map((s) => (
        <button key={s.id} className="choice" onClick={() => onChoose(s)}>
          <span className="choice-main">
            <strong>{s.name}</strong>
            <span className="muted">{s.description}</span>
          </span>
          <span className="choice-side">
            <strong>{formatPrice(s.priceSek)}</strong>
            <span className="muted small">{formatDuration(s.durationMin)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function ChooseStylist({ stylists, onChoose }: { stylists: Stylist[]; onChoose: (id: string) => void }) {
  return (
    <div className="choices">
      <h2>Vem vill du gå till?</h2>
      <button className="choice" onClick={() => onChoose(ANY)}>
        <span className="avatar any" aria-hidden>
          ★
        </span>
        <span className="choice-main">
          <strong>Valfri frisör</strong>
          <span className="muted">Flest lediga tider. Vi väljer den som är ledig.</span>
        </span>
      </button>
      {stylists.map((s) => (
        <button key={s.id} className="choice" onClick={() => onChoose(s.id)}>
          <Avatar name={s.name} size={44} />
          <span className="choice-main">
            <strong>{s.name}</strong>
            <span className="muted">{s.title}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

interface ChooseTimeProps {
  service: Service;
  stylistId: string | null;
  from: string;
  date: string | null;
  onWeek: (from: string) => void;
  onDate: (date: string) => void;
  onChoose: (startsAt: string) => void;
}

function ChooseTime({ service, stylistId, from, date, onWeek, onDate, onChoose }: ChooseTimeProps) {
  const availability = useAvailability(service.id, stylistId, from);
  const days = availability.data;
  // Utan valt datum visas första dagen som har lediga tider.
  const selected = date ?? days?.find((d) => d.slots.length > 0)?.date ?? null;
  const slots = days?.find((d) => d.date === selected)?.slots ?? [];
  const weekIsEmpty = days !== undefined && days.every((d) => d.slots.length === 0);

  return (
    <div>
      <h2>Välj tid</h2>
      <WeekStrip from={from} days={availability.isPlaceholderData ? undefined : days} selected={selected} onSelect={onDate} onWeek={onWeek} />
      <ErrorBox error={availability.error} />
      {availability.isPending && <Loading label="Hämtar lediga tider…" />}
      {weekIsEmpty && <Empty>Inga lediga tider den här veckan. Prova nästa vecka.</Empty>}
      {selected && slots.length > 0 && (
        <>
          <h3 className="slots-date">{formatDate(selected)}</h3>
          <SlotPicker slots={slots} onSelect={(s) => onChoose(s.startsAt)} />
        </>
      )}
    </div>
  );
}

interface ConfirmProps {
  service: Service;
  stylistId: string | null;
  stylistLabel: string;
  startsAt: string;
  onChangeTime: () => void;
}

function Confirm({ service, stylistId, stylistLabel, startsAt, onChangeTime }: ConfirmProps) {
  const { data: me } = useMe();
  const create = useCreateBooking();
  const navigate = useNavigate();
  const location = useLocation();
  const [note, setNote] = useState('');
  const next = encodeURIComponent(location.pathname + location.search);
  const taken = create.error instanceof ApiError && create.error.status === 409;

  return (
    <div className="confirm">
      <h2>Stämmer det här?</h2>
      <dl className="card summary">
        <div>
          <dt>Tjänst</dt>
          <dd>
            {service.name} <span className="muted">({formatDuration(service.durationMin)})</span>
          </dd>
        </div>
        <div>
          <dt>Frisör</dt>
          <dd>{stylistLabel}</dd>
        </div>
        <div>
          <dt>Tid</dt>
          <dd>
            {formatInstantDate(startsAt)} kl. {formatTime(startsAt)}
          </dd>
        </div>
        <div>
          <dt>Pris</dt>
          <dd>{formatPrice(service.priceSek)}, betalas på plats</dd>
        </div>
      </dl>

      {me ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate({ serviceId: service.id, stylistId, startsAt, note }, { onSuccess: (b) => navigate(`/bokning/${b.id}`) });
          }}
        >
          <div className="field">
            <label htmlFor="note">Meddelande till frisören (valfritt)</label>
            <textarea id="note" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="T.ex. allergier eller önskemål" />
          </div>
          <ErrorBox error={create.error} />
          {taken ? (
            <button type="button" className="button primary block" onClick={onChangeTime}>
              Välj en annan tid
            </button>
          ) : (
            <button className="button primary block" disabled={create.isPending}>
              {create.isPending ? 'Bokar…' : 'Bekräfta bokning'}
            </button>
          )}
          <p className="muted small center">Bokar som {me.name}. Du kan avboka fram till två timmar innan.</p>
        </form>
      ) : (
        <div className="card login-prompt">
          <p>Logga in eller skapa ett konto för att boka. Dina val sparas.</p>
          <div className="row">
            <Link className="button primary" to={`/logga-in?next=${next}`}>
              Logga in
            </Link>
            <Link className="button ghost" to={`/skapa-konto?next=${next}`}>
              Skapa konto
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
