export const TRANSACTION_STATUSES = ['PENDING', 'APPROVED', 'DECLINED', 'ERROR', 'VOIDED'] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

const TERMINAL_STATUSES: ReadonlySet<TransactionStatus> = new Set<TransactionStatus>([
  'APPROVED',
  'DECLINED',
  'ERROR',
  'VOIDED',
]);

export function isTransactionStatus(value: string): value is TransactionStatus {
  return (TRANSACTION_STATUSES as readonly string[]).includes(value);
}

export function isFinalTransactionStatus(status: TransactionStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

export function canTransitionTransactionStatus(
  from: TransactionStatus,
  to: TransactionStatus,
): boolean {
  return from === 'PENDING' && TERMINAL_STATUSES.has(to);
}
