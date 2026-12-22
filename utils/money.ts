/**
 * Money helpers. Amounts are stored as REAL in SQLite, so sums can carry tiny
 * float errors (0.1 + 0.2 = 0.30000000000000004). Always compare in cents.
 * Formatting is done by hand (no Intl) so it looks identical on every phone.
 */

/** Amount in whole cents/paisa, for exact comparisons. */
export const toCents = (n: number): number => Math.round(n * 100);

/** Rounds to 2 decimals. */
export const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * 'Rs 6,000' for whole amounts, 'Rs 49.50' when there are paisa,
 * 'Rs -1,500' for negatives.
 */
export function formatMoney(n: number): string {
  const cents = toCents(Number.isFinite(n) ? n : 0);
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const text = frac === 0 ? grouped : `${grouped}.${String(frac).padStart(2, '0')}`;
  return `Rs ${negative ? '-' : ''}${text}`;
}
