/** The orders that need this lawyer to do something, most urgent first. */
import type { OrderSummary } from '../../services/models';
import type { AppNotification } from '../../services/notifications.service';
import { eventOf, orderIdOf } from '../notifications/target.ts';

export type AlertKind = 'respond' | 'revision' | 'message' | 'start';

export interface OrderAlert {
  order: OrderSummary;
  kind: AlertKind;
  route: string;
}

export const ALERT_TEXT: Record<AlertKind, string> = {
  respond: 'Accept or decline',
  revision: 'Revision requested',
  message: 'New message from the client',
  start: 'Accepted, ready to start',
};

const RANK: Record<AlertKind, number> = { respond: 0, revision: 1, message: 2, start: 3 };
const ROUTE: Record<AlertKind, string> = { respond: '', revision: '/revision', message: '/chat', start: '' };

const deadline = (o: OrderSummary) => (o.acceptDeadline ? Date.parse(o.acceptDeadline) : Infinity);

/**
 * The server marks an order with a revision waiting; for one that does not, the
 * notification feed says so until the status moves on. Unread messages come from
 * the feed, until their row is read.
 */
export function orderAlerts(orders: readonly OrderSummary[], feed: readonly AppNotification[]): OrderAlert[] {
  const revised = new Set<string>();
  const messaged = new Set<string>();
  for (const n of feed) {
    const id = orderIdOf(n.data);
    if (!id) continue;
    const event = eventOf(n.data);
    if (event === 'revision_requested') revised.add(id);
    if (event === 'review_decided' && (n.data as { decision?: unknown }).decision === 'free_revision') revised.add(id);
    if (event === 'chat_message' && !n.is_read) messaged.add(id);
  }

  const kindFor = (o: OrderSummary): AlertKind | null => {
    if (o.status === 'new') return 'respond';
    if (o.revisionPending ?? (o.status === 'in_progress' && revised.has(o.id))) return 'revision';
    if (messaged.has(o.id) && !['completed', 'cancelled', 'refunded'].includes(o.status)) return 'message';
    return o.status === 'accepted' ? 'start' : null;
  };

  return orders
    .flatMap((order) => {
      const kind = kindFor(order);
      return kind ? [{ order, kind, route: `/orders/${order.id}${ROUTE[kind]}` }] : [];
    })
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || (deadline(a.order) === deadline(b.order) ? 0 : deadline(a.order) - deadline(b.order)));
}
