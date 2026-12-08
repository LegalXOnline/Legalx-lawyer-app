import { api } from './api';

/**
 * Earnings and payout cycles, from `/api/lawyers/payouts` (same as the web PWA).
 * Every figure is server-computed — TDS, platform fee, gross and net all come
 * down as numbers to display, never calculated here.
 */

export interface PayoutCycle {
  id: string;
  periodStart: string;
  periodEnd: string;
  consultationEarnings: number;
  draftingEarnings: number;
  verificationEarnings: number;
  platformFee: number;
  grossAmount: number;
  tdsAmount: number;
  netAmount: number;
  status: 'pending' | 'processing' | 'paid';
  transactionCount: number;
}

export interface PayoutSummary {
  currentCyclePending: number;
  totalEarned: number;
  hasPan: boolean;
  tdsRate: number;
  cycles: PayoutCycle[];
}

export async function getPayoutSummary(): Promise<PayoutSummary> {
  try {
    return await api<PayoutSummary>('/api/lawyers/payouts');
  } catch {
    // The empty, honest shape — not invented numbers. A 20% default TDS matches
    // the server's own "no PAN on file" assumption so the UI never implies the
    // better rate before the server confirms it.
    return { currentCyclePending: 0, totalEarned: 0, hasPan: false, tdsRate: 20, cycles: [] };
  }
}
