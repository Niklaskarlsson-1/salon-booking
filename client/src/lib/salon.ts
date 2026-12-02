/** Kontaktuppgifter för den påhittade salongen. Används på startsidan och i sidfoten. */
export const SALON = {
  name: 'Salongen',
  address: 'Storgatan 12, 114 51 Stockholm',
  phone: '08-123 456 78',
  email: 'hej@salongen.test',
} as const;

export const phoneHref = (phone: string) => `tel:${phone.replace(/[\s-]/g, '')}`;
export const mapsHref = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
