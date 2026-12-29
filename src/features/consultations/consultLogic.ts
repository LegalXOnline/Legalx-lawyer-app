/** Pure rules and words for the consultation list and the ring. */
import type { ConsultStatus, ConsultType, IncomingCall, PortalConsultation } from '../../services/consultations.service';
import { rupees } from '../../shared/format.ts';

export type ConsultTab = 'open' | 'completed' | 'cancelled';

export const CONSULT_TABS: { key: ConsultTab; label: string; empty: string }[] = [
  { key: 'open', label: 'Open', empty: 'A consultation you are in, or one you can rejoin, shows here.' },
  { key: 'completed', label: 'Completed', empty: 'Finished consultations are listed here.' },
  { key: 'cancelled', label: 'Cancelled', empty: 'Consultations that ended before they started are listed here.' },
];

/** Open covers the two the server keeps apart: not started yet, and running. */
export const TAB_STATUSES: Record<ConsultTab, ConsultStatus[]> = {
  open: ['active', 'pending'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};

export const TYPE_NAME: Record<ConsultType, string> = {
  chat: 'Chat',
  voice: 'Voice call',
  video: 'Video call',
};

export const typeName = (type: string): string => TYPE_NAME[type as ConsultType] ?? 'Consultation';

export function statusBadge(status: string): { label: string; tone: 'gold' | 'success' | 'danger' | 'neutral' } {
  if (status === 'pending') return { label: 'Not started', tone: 'gold' };
  if (status === 'active') return { label: 'In progress', tone: 'success' };
  if (status === 'cancelled') return { label: 'Cancelled', tone: 'danger' };
  return { label: 'Completed', tone: 'neutral' };
}

/**
 * The server sends one figure: the client's bill, or the rate per minute when
 * nothing was billed. Which one it is can only be told apart by the length, so
 * where that leaves a doubt no figure is shown.
 */
export function feeText(c: Pick<PortalConsultation, 'status' | 'fee' | 'durationMin'>): string | null {
  if (!(c.fee > 0)) return null;
  if (c.status === 'pending' || c.status === 'active') return `${rupees(c.fee)} per minute`;
  if (c.status === 'completed' && (c.durationMin ?? 0) >= 1) return `Client paid ${rupees(c.fee)}`;
  return null;
}

export function lengthText(c: Pick<PortalConsultation, 'status' | 'durationMin'>): string | null {
  if (c.status !== 'completed' || c.durationMin === null) return null;
  return c.durationMin < 1 ? 'Under a minute' : `${c.durationMin} min`;
}

/**
 * What the ring says about money. The first minutes are unpaid, and time the
 * client pays for with LegalX's free credit does not earn either; which kind it
 * is gets decided when the call is billed, so nothing is promised here.
 */
export function ringMoney(call: Pick<IncomingCall, 'feePerMinute' | 'unpaidMinutes'>): { rate: string | null; note: string } {
  const free = call.unpaidMinutes > 0 ? `The first ${call.unpaidMinutes} minutes do not earn. ` : '';
  return {
    rate: call.feePerMinute ? `${rupees(call.feePerMinute)} per minute` : null,
    note: `${free}Time paid with free credit does not earn either.`,
  };
}

/** "3 min 5 sec", for a screen reader and the summary. */
export function spokenLength(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(s / 60);
  if (minutes === 0) return `${s} sec`;
  return s % 60 ? `${minutes} min ${s % 60} sec` : `${minutes} min`;
}
