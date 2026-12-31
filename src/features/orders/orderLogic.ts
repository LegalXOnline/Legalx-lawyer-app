/** Pure rules for the lawyer's document-order screens. */
import type { OrderStatus, OrderSummary } from '../../services/models';

export type OrderTab = 'new' | 'active' | 'delivered' | 'completed' | 'cancelled';

export const ORDER_TABS: { key: OrderTab; label: string; empty: string }[] = [
  { key: 'new', label: 'New', empty: 'No new orders waiting for you.' },
  { key: 'active', label: 'In progress', empty: 'No orders in progress.' },
  { key: 'delivered', label: 'Delivered', empty: 'Nothing is waiting for a client to review.' },
  { key: 'completed', label: 'Completed', empty: 'No completed orders yet.' },
  { key: 'cancelled', label: 'Cancelled', empty: 'No cancelled orders.' },
];

export type StatusTone = 'gold' | 'success' | 'danger' | 'warning' | 'info' | 'neutral';

const STATUS: Record<OrderStatus, { tab: OrderTab; label: string; tone: StatusTone }> = {
  new: { tab: 'new', label: 'Needs your response', tone: 'gold' },
  accepted: { tab: 'active', label: 'Accepted', tone: 'info' },
  in_progress: { tab: 'active', label: 'In progress', tone: 'warning' },
  awaiting_client: { tab: 'active', label: 'Waiting for client', tone: 'warning' },
  delivered: { tab: 'delivered', label: 'Delivered', tone: 'success' },
  completed: { tab: 'completed', label: 'Completed', tone: 'success' },
  cancelled: { tab: 'cancelled', label: 'Cancelled', tone: 'danger' },
  refunded: { tab: 'cancelled', label: 'Refunded', tone: 'neutral' },
};

/** A status added on the server later must still be visible somewhere. */
function statusInfo(status: string) {
  return STATUS[status as OrderStatus] ?? { tab: 'active' as const, label: status.replace(/_/g, ' '), tone: 'neutral' as const };
}

export const tabFor = (status: string): OrderTab => statusInfo(status).tab;
export const statusLabel = (status: string): string => statusInfo(status).label;
export const statusTone = (status: string): StatusTone => statusInfo(status).tone;

const WORK: Record<string, { label: string; tone: StatusTone }> = {
  draft: { label: 'Draft', tone: 'warning' },
  revision_1: { label: 'Revision 1', tone: 'warning' },
  revision_2: { label: 'Revision 2', tone: 'warning' },
  revision_3: { label: 'Revision 3 (free)', tone: 'warning' },
  revision_3_paid: { label: 'Revision 3 (paid)', tone: 'warning' },
  delivered: { label: 'Delivered', tone: 'success' },
  approved: { label: 'Approved', tone: 'success' },
  disputed: { label: 'Disputed', tone: 'danger' },
};

/** Where the work stands, or the order's own status where there is no work to speak of. */
export function orderBadge(order: Pick<OrderSummary, 'status' | 'workStatus'>): { label: string; tone: StatusTone } {
  const work = order.workStatus && Object.hasOwn(WORK, order.workStatus) ? WORK[order.workStatus] : null;
  return work ?? { label: statusLabel(order.status), tone: statusTone(order.status) };
}

/** The Documents tab shows open work and pending revisions beside the lawyer's own orders. */
export type DocumentsTab = OrderTab | 'available' | 'revisions';

export function documentsTab(param: unknown): DocumentsTab {
  if (param === 'available' || param === 'revisions') return param;
  return ORDER_TABS.find((t) => t.key === param)?.key ?? 'new';
}

export function ordersInTab(orders: readonly OrderSummary[], tab: OrderTab): OrderSummary[] {
  return orders.filter((o) => tabFor(o.status) === tab);
}

export function countByTab(orders: readonly OrderSummary[]): Record<OrderTab, number> {
  const counts: Record<OrderTab, number> = { new: 0, active: 0, delivered: 0, completed: 0, cancelled: 0 };
  for (const o of orders) counts[tabFor(o.status)] += 1;
  return counts;
}

export function replaceOrder(orders: OrderSummary[], updated: OrderSummary): OrderSummary[] {
  return orders.map((o) => (o.id === updated.id ? updated : o));
}

/**
 * How the lawyer answers a new order and begins it. Everything after that
 * (deliver, quote, revision, filing details) follows `actions` from the room.
 */
export type LawyerAction = 'accept' | 'decline' | 'start';

export function lawyerActions(status: string): LawyerAction[] {
  if (status === 'new') return ['accept', 'decline'];
  if (status === 'accepted') return ['start'];
  return [];
}

export interface Countdown {
  expired: boolean;
  /** "47h 12m left", "Under a minute left", or "" when the deadline is unknown. */
  label: string;
}

export function acceptCountdown(deadlineIso: string | null | undefined, nowMs: number): Countdown {
  const deadline = deadlineIso ? Date.parse(deadlineIso) : Number.NaN;
  if (!Number.isFinite(deadline)) return { expired: false, label: '' };
  const remaining = deadline - nowMs;
  if (remaining <= 0) return { expired: true, label: 'Time to accept has ended' };
  const minutes = Math.floor(remaining / 60_000);
  if (minutes < 1) return { expired: false, label: 'Under a minute left' };
  const hours = Math.floor(minutes / 60);
  return { expired: false, label: hours > 0 ? `${hours}h ${minutes % 60}m left` : `${minutes}m left` };
}

export function firstName(fullName: string | null | undefined): string {
  return fullName?.trim().split(/\s+/)[0] || 'Client';
}

/** Orders carry only a slug; the titles come from the server's offering list. */
export function serviceTitle(
  slug: string,
  catalogue: readonly { slug: string; title: string }[] | null | undefined,
): string {
  const known = catalogue?.find((c) => c.slug === slug)?.title;
  if (known) return known;
  const words = slug.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
