/**
 * Kontaktuppgifter för den påhittade salongen. Telefonnumret är ett av dem som PTS har
 * reserverat för påhittade sammanhang, så det går inte till någon.
 */
export const SALON = {
  name: 'Salongen',
  address: 'Exempelgatan 12, Stockholm',
  phone: '08-465 004 12',
  email: 'hej@salongen.test',
} as const;

export const phoneHref = (phone: string) => `tel:${phone.replace(/[\s-]/g, '')}`;
