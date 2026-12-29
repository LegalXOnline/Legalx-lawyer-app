/** Indian-locale formatting helpers. Display only — never money arithmetic. */

/** Formats a whole-rupee amount the server already computed. */
export function rupees(n: number | null | undefined): string {
  if (n == null) return '—';
  // Paise always as two digits: ₹8,450.50, not ₹8,450.5.
  const digits = Number.isInteger(Math.round(Number(n) * 100) / 100) ? 0 : 2;
  return `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return 'On demand';
  return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * The one paise → rupees formatter for order and service amounts. Display only.
 * Grouped by hand (₹1,23,456) so it reads the same whatever the phone's Intl
 * data is, and a missing amount is a dash rather than a made-up ₹0.
 */
export function formatPaise(paise: number | null | undefined): string {
  if (paise == null || !Number.isFinite(paise)) return '—';
  const abs = Math.abs(Math.round(paise));
  const whole = String(Math.floor(abs / 100));
  const fraction = abs % 100;
  const head = whole.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ',');
  const grouped = head ? `${head},${whole.slice(-3)}` : whole;
  return `${paise < 0 ? '-' : ''}₹${grouped}${fraction ? `.${String(fraction).padStart(2, '0')}` : ''}`;
}
