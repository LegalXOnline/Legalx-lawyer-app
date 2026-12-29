import { api } from './api';
import type { OrderSummary, OrderWithTimeline } from './models';

/**
 * The lawyer's document orders (/api/orders — only orders assigned to them).
 *
 * Nothing here swallows an error: a failed read must reach the screen as a
 * failure, because an order waiting to be accepted has a time limit running.
 * accept/start take no idempotency key; the server moves an order only from the
 * expected status, so a repeat gets a 409 instead of applying twice.
 *
 * Deliver, chat, revision and add-on quotes belong here in the next phase.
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
