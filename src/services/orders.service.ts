import { api } from './api';
import type { DeclineResult, OpenOffer, OrderSummary, OrderWithTimeline } from './models';

/**
 * The lawyer's document orders (/api/orders — only orders assigned to them).
 *
 * Nothing here swallows an error: a failed read must reach the screen as a
 * failure, because an order waiting to be accepted has a time limit running.
 * accept/start take no idempotency key; the server moves an order only from the
 * expected status, so a repeat gets a 409 instead of applying twice.
 *
 * Everything inside one order's room is in ./orderRoom.service.ts.
 */

/** Newest first; the server sends at most 100 and has no paging. */
export async function getOrders(): Promise<OrderSummary[]> {
  return (await api<{ orders: OrderSummary[] }>('/api/orders')).orders;
}

export function getOrder(id: string): Promise<OrderWithTimeline> {
  return api<OrderWithTimeline>(`/api/orders/${encodeURIComponent(id)}`);
}

export function acceptOrder(id: string): Promise<{ order: OrderSummary }> {
  return api(`/api/orders/${encodeURIComponent(id)}/accept`, { method: 'POST', body: {} });
}

export function startOrder(id: string): Promise<{ order: OrderSummary }> {
  return api(`/api/orders/${encodeURIComponent(id)}/start`, { method: 'POST', body: {} });
}

/** Only while the order is new. The client is told the reason. Safe to repeat. */
export function declineOrder(id: string, reason: string): Promise<DeclineResult> {
  return api(`/api/orders/${encodeURIComponent(id)}/decline`, { method: 'POST', body: { reason } });
}

/** Orders another lawyer passed on, open to this one. Soonest to end first. */
export async function getOpenOffers(): Promise<OpenOffer[]> {
  return (await api<{ offers: OpenOffer[] }>('/api/orders/open-offers')).offers;
}

/** Taken at this lawyer's own listed price. Safe to repeat. */
export function acceptOffer(id: string): Promise<{ order: OrderSummary }> {
  return api(`/api/orders/${encodeURIComponent(id)}/accept-offer`, { method: 'POST', body: {} });
}
