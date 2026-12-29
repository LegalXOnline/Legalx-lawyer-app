/** Words for the lawyer's payouts. Every figure is the server's: nothing is added up here. */
import type { PayoutCycle } from '../../services/payouts.service';

type Tone = 'gold' | 'success' | 'danger' | 'warning' | 'info' | 'neutral';

const STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Waiting', tone: 'neutral' },
  processing: { label: 'Being sent', tone: 'info' },
  paid: { label: 'Paid', tone: 'success' },
  held: { label: 'On hold', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

/** A status added on the server later still reads as words. */
export function payoutStatus(status: string): { label: string; tone: Tone } {
  return STATUS[status] ?? { label: status.replace(/_/g, ' '), tone: 'neutral' };
}

export interface BreakdownRow {
  label: string;
  amount: number;
  kind: 'plus' | 'minus' | 'total';
}

/**
 * How the amount paid was reached. The server also sends a split by type of
 * work, but it puts everything under consultations, so it is left out.
 */
export function breakdown(cycle: Pick<PayoutCycle, 'grossAmount' | 'platformFee' | 'tdsAmount' | 'netAmount'>): BreakdownRow[] {
  return [
    { label: 'Earned before deductions', amount: cycle.grossAmount, kind: 'plus' },
    { label: 'Platform fee', amount: cycle.platformFee, kind: 'minus' },
    { label: 'TDS', amount: cycle.tdsAmount, kind: 'minus' },
    { label: 'To your bank', amount: cycle.netAmount, kind: 'total' },
  ];
}

export function workCount(n: number): string {
  return `${n} ${n === 1 ? 'payment' : 'payments'}`;
}
