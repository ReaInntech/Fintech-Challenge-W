import { randomBytes } from 'node:crypto';

export type ReferenceCodePrefix = 'TXN' | 'DLV';

const FORMAT_REGEX_BY_PREFIX: Readonly<Record<ReferenceCodePrefix, RegExp>> = {
  TXN: /^TXN-\d{8}-[0-9A-F]{8}$/,
  DLV: /^DLV-\d{8}-[0-9A-F]{8}$/,
};

function formatDateYyyymmdd(date: Date): string {
  const year = date.getUTCFullYear().toString();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export function generateReferenceCode(
  prefix: ReferenceCodePrefix,
  now: Date = new Date(),
  randomHex?: string,
): string {
  const hex = (randomHex ?? randomBytes(4).toString('hex')).toUpperCase().slice(0, 8);
  return `${prefix}-${formatDateYyyymmdd(now)}-${hex}`;
}

export function isValidReferenceCode(prefix: ReferenceCodePrefix, value: string): boolean {
  return FORMAT_REGEX_BY_PREFIX[prefix].test(value);
}
