export const COLOMBIA_COUNTRY = 'Colombia';
export const COLOMBIA_PHONE_PREFIX = '+57';

export const COLOMBIA_DEPARTMENTS = [
  'Amazonas',
  'Antioquia',
  'Arauca',
  'Atlántico',
  'Bogotá D.C.',
  'Bolívar',
  'Boyacá',
  'Caldas',
  'Caquetá',
  'Casanare',
  'Cauca',
  'Cesar',
  'Chocó',
  'Córdoba',
  'Cundinamarca',
  'Guainía',
  'Guaviare',
  'Huila',
  'La Guajira',
  'Magdalena',
  'Meta',
  'Nariño',
  'Norte de Santander',
  'Putumayo',
  'Quindío',
  'Risaralda',
  'San Andrés y Providencia',
  'Santander',
  'Sucre',
  'Tolima',
  'Valle del Cauca',
  'Vaupés',
  'Vichada',
] as const;

export function extractColombiaLocalPhone(rawPhone: string): string {
  const trimmed = rawPhone.trim();
  const withoutPrefix = trimmed.startsWith('+57') ? trimmed.slice(3) : trimmed;
  const digits = withoutPrefix.replace(/\D/g, '');
  if (!trimmed.startsWith('+57') && digits.length === 12 && digits.startsWith('57')) {
    return digits.slice(2, 12);
  }
  return digits.slice(0, 10);
}

export function formatColombiaFullPhone(rawLocalDigits: string): string {
  const localDigits = extractColombiaLocalPhone(rawLocalDigits);
  return localDigits ? `${COLOMBIA_PHONE_PREFIX}${localDigits}` : '';
}
