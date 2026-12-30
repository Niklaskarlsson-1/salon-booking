import { z } from 'zod';
import { BOOKING_RULES } from './index.ts';
import { isDateString } from './time.ts';

/*
 * Validering, med samma regler i formulär och på servern. Den ligger för sig så att
 * den som bara tittar på lediga tider slipper ladda ner Zod.
 */

const email = z.string().trim().toLowerCase().pipe(z.email('Ange en giltig e-postadress.'));
const date = z.string().refine(isDateString, 'Ogiltigt datum.');
const id = z.string().min(1);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Ange ditt namn.').max(60, 'Namnet är för långt.'),
  email,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s-]{7,20}$/, 'Ange ett giltigt telefonnummer.')
    .or(z.literal(''))
    .optional()
    .transform((v) => (v ? v : null)),
  password: z.string().min(8, 'Lösenordet måste vara minst 8 tecken.').max(100),
});
export type RegisterInput = z.input<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Ange ditt lösenord.'),
});
export type LoginInput = z.input<typeof loginSchema>;

export const availabilityQuerySchema = z.object({
  serviceId: id,
  stylistId: id.optional(),
  from: date,
  days: z.coerce.number().int().min(1).max(BOOKING_RULES.maxDaysPerRequest).default(7),
});

export const createBookingSchema = z.object({
  serviceId: id,
  /** null = valfri frisör */
  stylistId: id.nullable(),
  startsAt: z.iso.datetime({ message: 'Ogiltig tid.' }),
  note: z.string().trim().max(300, 'Meddelandet får vara högst 300 tecken.').default(''),
});
export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Ange ett namn.').max(60),
  description: z.string().trim().max(200).default(''),
  durationMin: z.coerce
    .number()
    .int()
    .min(BOOKING_RULES.durationStepMin, `Minst ${BOOKING_RULES.durationStepMin} minuter.`)
    .max(480, 'Högst 8 timmar.')
    .refine((v) => v % BOOKING_RULES.durationStepMin === 0, `Måste vara jämnt delbart med ${BOOKING_RULES.durationStepMin}.`),
  priceSek: z.coerce.number().int('Ange ett heltal.').min(0, 'Priset kan inte vara negativt.').max(100_000),
  active: z.boolean().default(true),
});
export type ServiceInput = z.input<typeof serviceSchema>;

export const workingHoursSchema = z
  .array(
    z
      .object({
        weekday: z.number().int().min(1).max(7),
        startMin: z.number().int().min(0).max(24 * 60),
        endMin: z.number().int().min(0).max(24 * 60),
      })
      .refine((h) => h.endMin > h.startMin, 'Sluttiden måste vara efter starttiden.')
  )
  .max(28)
  .refine((list) => {
    // Pass samma dag får inte överlappa varandra.
    const sorted = [...list].sort((a, b) => a.weekday - b.weekday || a.startMin - b.startMin);
    return sorted.every((h, i) => i === 0 || sorted[i - 1].weekday !== h.weekday || sorted[i - 1].endMin <= h.startMin);
  }, 'Arbetspassen överlappar varandra.');

export const timeOffSchema = z
  .object({
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    reason: z.string().trim().max(100).default(''),
  })
  .refine((t) => new Date(t.endsAt) > new Date(t.startsAt), { message: 'Slutet måste vara efter starten.', path: ['endsAt'] });

export const stylistServicesSchema = z.object({ serviceIds: z.array(id).max(50) });

/** Gör om zod-fel till ett meddelande per fält, för att visa i formulär. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    out[key] ??= issue.message;
  }
  return out;
}
