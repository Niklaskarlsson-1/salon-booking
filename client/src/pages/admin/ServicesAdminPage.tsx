import { useState, type FormEvent } from 'react';
import { BOOKING_RULES, formatDuration, formatPrice, type Service } from '@salon/shared';
import { fieldErrors, serviceSchema } from '@salon/shared/schemas';
import { ErrorBox, Field, fieldError, Loading } from '../../components/ui.tsx';
import { useAdminServices, useSaveService } from '../../lib/queries.ts';
import { useTitle } from '../../lib/useTitle.ts';

export function ServicesAdminPage() {
  useTitle('Tjänster');
  const { data, isPending, error } = useAdminServices();
  const [editing, setEditing] = useState<string | 'new' | null>(null);

  return (
    <>
      <div className="toolbar">
        <h1>Tjänster</h1>
        <button className="button primary" onClick={() => setEditing('new')} disabled={editing === 'new'}>
          Ny tjänst
        </button>
      </div>
      {isPending && <Loading />}
      <ErrorBox error={error} />

      {editing === 'new' && <ServiceForm onDone={() => setEditing(null)} />}

      <div className="admin-list">
        {data?.map((s) =>
          editing === s.id ? (
            <ServiceForm key={s.id} service={s} onDone={() => setEditing(null)} />
          ) : (
            <ServiceRow key={s.id} service={s} onEdit={() => setEditing(s.id)} />
          )
        )}
      </div>
    </>
  );
}

function ServiceRow({ service, onEdit }: { service: Service; onEdit: () => void }) {
  const save = useSaveService();
  return (
    <article className={`admin-row${service.active ? '' : ' inactive'}`}>
      <div className="grow">
        <strong>{service.name}</strong>
        {!service.active && <span className="badge">Inaktiv</span>}
        <p className="muted small">{service.description}</p>
      </div>
      <span>{formatDuration(service.durationMin)}</span>
      <strong>{formatPrice(service.priceSek)}</strong>
      <div className="row">
        <button className="button small" onClick={onEdit}>
          Ändra
        </button>
        <button
          className="button small"
          onClick={() => save.mutate({ id: service.id, input: { active: !service.active } })}
          disabled={save.isPending}
        >
          {service.active ? 'Inaktivera' : 'Aktivera'}
        </button>
      </div>
    </article>
  );
}

function ServiceForm({ service, onDone }: { service?: Service; onDone: () => void }) {
  const save = useSaveService();
  const [form, setForm] = useState({
    name: service?.name ?? '',
    description: service?.description ?? '',
    durationMin: String(service?.durationMin ?? 30),
    priceSek: String(service?.priceSek ?? ''),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = serviceSchema.safeParse(form);
    setErrors(result.success ? {} : fieldErrors(result.error));
    if (!result.success) return;
    const { active: _a, ...input } = result.data;
    save.mutate({ id: service?.id, input }, { onSuccess: onDone });
  }

  return (
    <form className="form service-form" onSubmit={submit} noValidate aria-label={service ? `Ändra ${service.name}` : 'Ny tjänst'}>
      <div className="form-grid">
        <Field label="Namn" value={form.name} onChange={set('name')} error={fieldError('name', errors, save.error)} />
        <Field label="Beskrivning" value={form.description} onChange={set('description')} error={fieldError('description', errors, save.error)} />
        <Field
          label="Längd (minuter)"
          type="number"
          step={BOOKING_RULES.durationStepMin}
          min={BOOKING_RULES.durationStepMin}
          value={form.durationMin}
          onChange={set('durationMin')}
          error={fieldError('durationMin', errors, save.error)}
        />
        <Field label="Pris (kr)" type="number" min={0} value={form.priceSek} onChange={set('priceSek')} error={fieldError('priceSek', errors, save.error)} />
      </div>
      <ErrorBox error={save.error} />
      <div className="row">
        <button className="button primary" disabled={save.isPending}>
          {save.isPending ? 'Sparar…' : 'Spara'}
        </button>
        <button type="button" className="button" onClick={onDone}>
          Avbryt
        </button>
      </div>
    </form>
  );
}
