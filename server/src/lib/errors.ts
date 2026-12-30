import type { ErrorRequestHandler } from 'express';
import { type ApiErrorBody } from '@salon/shared';
import { fieldErrors } from '@salon/shared/schemas';
import { z } from 'zod';

/** Ett fel som ska nå användaren med en viss HTTP-status och ett läsbart meddelande. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, fields?: Record<string, string>) => new HttpError(400, msg, fields);
export const unauthorized = (msg = 'Du måste logga in.') => new HttpError(401, msg);
export const forbidden = (msg = 'Du har inte behörighet till det här.') => new HttpError(403, msg);
export const notFound = (msg = 'Hittades inte.') => new HttpError(404, msg);
export const conflict = (msg: string) => new HttpError(409, msg);

/** Validerar indata mot ett zod-schema och ger 400 med fel per fält om den inte stämmer. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw badRequest('Kontrollera uppgifterna.', fieldErrors(result.error));
  return result.data;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    const body: ApiErrorBody = { error: err.message };
    if (err.fields) body.fields = err.fields;
    res.status(err.status).json(body);
    return;
  }
  // Trasig JSON i anropet.
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Ogiltig JSON.' } satisfies ApiErrorBody);
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Något gick fel på servern.' } satisfies ApiErrorBody);
};

/** Om felet kommer från databasens skydd mot överlappande bokningar. */
export function isOverlapError(err: unknown): boolean {
  const text = String((err as { message?: string })?.message ?? '');
  return text.includes('Booking_no_overlap') || text.includes('23P01');
}
