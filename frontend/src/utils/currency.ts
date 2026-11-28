export function formatCopFromCents(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.max(0, Math.round(cents)) : 0;
  const pesos = Math.round(safeCents / 100);
  const formatted = pesos.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `$${formatted} COP`;
}
