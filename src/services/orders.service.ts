import { api } from './api';
import type { AboveBudgetOffer, AvailableWork, DeclineResult, OpenOffer, OrderSummary, OrderWithTimeline } from './models';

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

/** Orders open to this lawyer, soonest to end first in each list. */
export async function getOpenOffers(): Promise<AvailableWork> {
  const data = await api<{ offers: OpenOffer[]; aboveBudget?: AboveBudgetOffer[] }>('/api/orders/open-offers');
  return { offers: data.offers, aboveBudget: data.aboveBudget ?? [] };
}

/** Asks the client for the difference up to the listed price. Paying it assigns the order. Safe to repeat. */
export function askForDifference(id: string): Promise<unknown> {
  return api(`/api/orders/${encodeURIComponent(id)}/offer-request`, { method: 'POST', body: {} });
}

export function withdrawAsk(id: string): Promise<unknown> {
  return api(`/api/orders/${encodeURIComponent(id)}/offer-request/withdraw`, { method: 'POST', body: {} });
}

/** Taken at this lawyer's own listed price. Safe to repeat. */
export function acceptOffer(id: string): Promise<{ order: OrderSummary }> {
  return api(`/api/orders/${encodeURIComponent(id)}/accept-offer`, { method: 'POST', body: {} });
}
