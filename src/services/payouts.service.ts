import { api } from './api';

/**
 * Earnings, payouts and the bank account behind them. Every figure is worked out
 * by the server; the app only shows it. A failed read throws, because ₹0 on this
 * screen would be a false statement about someone's money.
 */

export interface PayoutCycle {
  id: string;
  periodStart: string;
  periodEnd: string;
  platformFee: number;
  grossAmount: number;
  tdsAmount: number;
  netAmount: number;
  status: string;
  /** Why it has not been sent. Only when it is on hold. */
  holdReason: string | null;
  transactionCount: number;
}

export interface PayoutSummary {
  currentCyclePending: number;
  heldAmount: number;
  totalEarned: number;
  hasPan: boolean;
  tdsRate: number;
  hasBankDetails: boolean;
  cycles: PayoutCycle[];
}

export function getPayoutSummary(): Promise<PayoutSummary> {
  return api('/api/lawyers/payouts');
}

/**
 * The account payouts go to. Only the last four digits ever come back. Neither
 * these nor what is sent may be stored on the phone, logged or put in an error.
 */
export interface BankAccount {
  beneficiary: string;
  accountNumberMasked: string | null;
  ifsc: string;
  bankName: string;
  addedAt: string | null;
}

export async function getBankAccount(): Promise<BankAccount | null> {
  return (await api<{ bankDetails: BankAccount | null }>('/api/lawyers/me/bank-details')).bankDetails;
}

/** Replaces the whole account. */
export async function saveBankAccount(details: {
  beneficiary: string;
  accountNumber: string;
  ifsc: string;
  bankName: string;
}): Promise<BankAccount> {
  return (await api<{ bankDetails: BankAccount }>('/api/lawyers/me/bank-details', { method: 'PUT', body: details })).bankDetails;
}
