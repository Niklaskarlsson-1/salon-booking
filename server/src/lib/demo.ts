/**
 * Demoläget. Lösenordet till demokontona är publikt, även till admin, så vem som helst
 * kan logga in med dem. De får därför aldrig se uppgifter om riktiga besökare eller
 * avboka deras tider, och allt som ändras återställs regelbundet (se resetDemo i seed.ts).
 */
import type { User } from '@salon/shared';

/** Adresser som slutar på .test är reserverade och kan aldrig tillhöra en riktig person. */
export const isDemoAccount = (email: string) => email.endsWith('.test');

/** Hur länge konton som besökare skapar finns kvar. */
export const VISITOR_HOURS = 24;

/** Är det här en publik demoinloggning som tittar på en riktig besökares bokning? */
export function hidesCustomer(viewer: User, customer: { id: string; email: string }, demo: boolean) {
  return demo && viewer.id !== customer.id && isDemoAccount(viewer.email) && !isDemoAccount(customer.email);
}

export const HIDDEN_CUSTOMER = { name: 'Besökare', email: 'dold i demon', phone: null };
