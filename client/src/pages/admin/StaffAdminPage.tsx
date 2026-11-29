import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  formatMinutes,
  isDateString,
  parseMinutes,
  todayIn,
  WEEKDAYS,
  workingHoursSchema,
  zonedToUtc,
  type StylistDetails,
  type WorkingHours,
} from '@salon/shared';
import { Avatar } from '../../components/Avatar.tsx';
import { ErrorBox, Loading } from '../../components/ui.tsx';
import { formatInstantDate, formatTime } from '../../lib/format.ts';
import { useAddTimeOff, useAdminServices, useAdminStylists, useDeleteTimeOff, useSaveHours, useSaveStylistServices } from '../../lib/queries.ts';

export function StaffAdminPage() {
  const { data, isPending, error } = useAdminStylists();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const stylist = data?.find((s) => s.id === selectedId) ?? data?.[0];

  return (
    <>
      <h1>Personal</h1>
      {isPending && <Loading />}
      <ErrorBox error={error} />
      <div className="pills" role="tablist" aria-label="Frisörer">
        {data?.map((s) => (
          <button key={s.id} role="tab" aria-selected={s.id === stylist?.id} className="pill" onClick={() => setSelectedId(s.id)}>
            <Avatar name={s.name} size={24} /> {s.name}
          </button>
        ))}
      </div>
      {stylist && (
        // Nyckeln nollställer formulären när man byter frisör.
        <div key={stylist.id} className="staff-grid">
          <HoursEditor stylist={stylist} />
          <div className="stack">
            <ServicesEditor stylist={stylist} />
            <TimeOffEditor stylist={stylist} />
          </div>
        </div>
      )}
    </>
  );
}

function HoursEditor({ stylist }: { stylist: StylistDetails }) {
  const save = useSaveHours();
  const [hours, setHours] = useState<WorkingHours[]>(stylist.hours);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(hours) !== JSON.stringify(stylist.hours);

  function change(index: number, key: 'startMin' | 'endMin', value: string) {
    const minutes = parseMinutes(value);
    if (minutes === null) return;
    setHours(hours.map((h, i) => (i === index ? { ...h, [key]: minutes } : h)));
    setSaved(false);
  }

  function submit() {
    const sorted = [...hours].sort((a, b) => a.weekday - b.weekday || a.startMin - b.startMin);
    const result = workingHoursSchema.safeParse(sorted);
    if (!result.success) return setError(result.error.issues[0].message);
    setError(null);
    save.mutate({ stylistId: stylist.id, hours: sorted }, { onSuccess: () => setSaved(true) });
  }

  return (
    <section className="card">
      <h2>Arbetstider</h2>
      <p className="muted small">Flera pass samma dag ger en rast mellan dem. Ändringar påverkar lediga tider direkt.</p>
      <div className="hours-editor">
        {WEEKDAYS.map((name, d) => {
          const weekday = d + 1;
          const shifts = hours.map((h, i) => ({ h, i })).filter(({ h }) => h.weekday === weekday);
          return (
            <div key={weekday} className="hours-day">
              <span className="hours-name">{name}</span>
              <div className="hours-shifts">
                {shifts.length === 0 && <span className="muted small">Ledig</span>}
                {shifts.map(({ h, i }) => (
                  <span key={i} className="shift">
                    <input type="time" step={900} value={formatMinutes(h.startMin)} onChange={(e) => change(i, 'startMin', e.target.value)} aria-label={`${name} start`} />
                    –
                    <input type="time" step={900} value={formatMinutes(h.endMin)} onChange={(e) => change(i, 'endMin', e.target.value)} aria-label={`${name} slut`} />
                    <button className="icon-button small" onClick={() => setHours(hours.filter((_, j) => j !== i))} aria-label={`Ta bort pass ${name}`}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <button
                className="link-button small"
                onClick={() => {
                  const last = shifts.at(-1)?.h;
                  const start = last ? Math.min(last.endMin + 60, 22 * 60) : 9 * 60;
                  setHours([...hours, { weekday, startMin: start, endMin: Math.min(start + 4 * 60, 24 * 60 - 15) }]);
                }}
              >
                + Pass
              </button>
            </div>
          );
        })}
      </div>
      {error && (
        <p className="error-box" role="alert">
          {error}
        </p>
      )}
      <ErrorBox error={save.error} />
      <div className="row">
        <button className="button primary" onClick={submit} disabled={!dirty || save.isPending}>
          {save.isPending ? 'Sparar…' : 'Spara arbetstider'}
        </button>
        {dirty && (
          <button className="button ghost" onClick={() => setHours(stylist.hours)}>
            Ångra
          </button>
        )}
        {saved && !dirty && <span className="success small">Sparat ✓</span>}
      </div>
    </section>
  );
}

function ServicesEditor({ stylist }: { stylist: StylistDetails }) {
  const services = useAdminServices();
  const save = useSaveStylistServices();
  const [ids, setIds] = useState(new Set(stylist.serviceIds));
  const dirty = ids.size !== stylist.serviceIds.length || stylist.serviceIds.some((id) => !ids.has(id));

  return (
    <section className="card">
      <h2>Tjänster</h2>
      <div className="checks">
        {services.data?.map((s) => (
          <label key={s.id} className="check">
            <input
              type="checkbox"
              checked={ids.has(s.id)}
              onChange={(e) => {
                const next = new Set(ids);
                if (e.target.checked) next.add(s.id);
                else next.delete(s.id);
                setIds(next);
              }}
            />
            {s.name}
            {!s.active && <span className="muted small"> (inaktiv)</span>}
          </label>
        ))}
      </div>
      <ErrorBox error={save.error} />
      <button className="button primary" disabled={!dirty || save.isPending} onClick={() => save.mutate({ stylistId: stylist.id, serviceIds: [...ids] })}>
        Spara tjänster
      </button>
    </section>
  );
}

function TimeOffEditor({ stylist }: { stylist: StylistDetails }) {
  const add = useAddTimeOff();
  const remove = useDeleteTimeOff();
  const [form, setForm] = useState({ date: todayIn(new Date()), from: '09:00', to: '18:00', reason: '' });
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const from = parseMinutes(form.from);
    const to = parseMinutes(form.to);
    if (!isDateString(form.date) || from === null || to === null) return setError('Fyll i datum och tider.');
    if (to <= from) return setError('Sluttiden måste vara efter starttiden.');
    setError(null);
    add.mutate({
      stylistId: stylist.id,
      startsAt: zonedToUtc(form.date, from).toISOString(),
      endsAt: zonedToUtc(form.date, to).toISOString(),
      reason: form.reason,
    });
  }

  const conflicts = add.data?.conflictingBookings ?? 0;

  return (
    <section className="card">
      <h2>Ledighet</h2>
      {stylist.timeOff.length === 0 ? (
        <p className="muted small">Ingen planerad ledighet.</p>
      ) : (
        <ul className="timeoff-list">
          {stylist.timeOff.map((t) => (
            <li key={t.id}>
              <span>
                {formatInstantDate(t.startsAt)}, {formatTime(t.startsAt)}–{formatTime(t.endsAt)}
                {t.reason && <span className="muted"> · {t.reason}</span>}
              </span>
              <button className="icon-button small" onClick={() => remove.mutate(t.id, { onSuccess: () => add.reset() })} disabled={remove.isPending} aria-label="Ta bort ledighet">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="timeoff-form">
        <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-label="Datum" />
        <input type="time" step={900} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} aria-label="Från" />
        <input type="time" step={900} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} aria-label="Till" />
        <input placeholder="Anledning (valfritt)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} aria-label="Anledning" />
        <button className="button" onClick={submit} disabled={add.isPending}>
          Lägg till
        </button>
      </div>
      {error && (
        <p className="error-box" role="alert">
          {error}
        </p>
      )}
      <ErrorBox error={add.error ?? remove.error} />
      {conflicts > 0 && (
        <p className="warning" role="status">
          {conflicts === 1 ? 'En bokning krockar' : `${conflicts} bokningar krockar`} med ledigheten. Bokningarna ligger kvar,{' '}
          <Link to={`/admin/schema?datum=${form.date}`}>öppna schemat</Link> för att avboka dem.
        </p>
      )}
    </section>
  );
}
