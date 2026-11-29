import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { ApiError } from '../lib/api.ts';

export function Loading({ label = 'Laddar…' }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden />
      {label}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : 'Något gick fel.';
  return (
    <p className="error-box" role="alert">
      {message}
    </p>
  );
}

/** Fel för ett visst formulärfält, från klientens validering eller från servern. */
export function fieldError(name: string, local: Record<string, string>, serverError: unknown) {
  return local[name] ?? (serverError instanceof ApiError ? serverError.fields[name] : undefined);
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
}

export function Field({ label, error, hint, ...input }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} {...input} />
      {error ? (
        <span id={`${id}-error`} className="field-error">
          {error}
        </span>
      ) : (
        hint && (
          <span id={`${id}-hint`} className="field-hint">
            {hint}
          </span>
        )
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
