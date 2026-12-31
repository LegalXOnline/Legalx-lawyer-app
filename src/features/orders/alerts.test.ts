import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { OrderSummary } from '../../services/models.ts';
import type { AppNotification } from '../../services/notifications.service.ts';
import { notificationTarget } from '../notifications/target.ts';
import { orderAlerts } from './alerts.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const order = (n: number, status: string, acceptDeadline: string | null = null) =>
  ({ id: uuid(n), status, acceptDeadline }) as OrderSummary;
const note = (n: number, event: string, is_read = false, extra = {}) =>
  ({ data: { orderId: uuid(n), event, ...extra }, is_read }) as AppNotification;
const kinds = (orders: OrderSummary[], feed: AppNotification[] = []) => orderAlerts(orders, feed).map((a) => [a.order.id.at(-1), a.kind]);

test('orders to answer come first, soonest deadline first', () => {
  assert.deepEqual(
    kinds([order(1, 'accepted'), order(2, 'new', '2026-12-31T00:00:00Z'), order(3, 'new', '2026-12-30T00:00:00Z'), order(4, 'new')]),
    [['3', 'respond'], ['2', 'respond'], ['4', 'respond'], ['1', 'start']],
  );
});

test('a revision stays until the order moves on, even once its notification is read', () => {
  const feed = [note(1, 'revision_requested', true)];
  assert.deepEqual(kinds([order(1, 'in_progress')], feed), [['1', 'revision']]);
  assert.deepEqual(kinds([order(1, 'delivered')], feed), []);
});

test("the server's word on a pending revision wins over the notifications", () => {
  const marked = (status: string, revisionPending: boolean) => ({ ...order(1, status), revisionPending });
  // Past the free ones, the order is still delivered while the lawyer decides.
  assert.deepEqual(kinds([marked('delivered', true)]), [['1', 'revision']]);
  assert.deepEqual(kinds([marked('in_progress', false)], [note(1, 'revision_requested')]), []);
});

test('a free revision ordered by an admin counts, other decisions do not', () => {
  assert.deepEqual(kinds([order(1, 'in_progress')], [note(1, 'review_decided', true, { decision: 'free_revision' })]), [['1', 'revision']]);
  assert.deepEqual(kinds([order(1, 'in_progress')], [note(1, 'review_decided', true, { decision: 'approve' })]), []);
});

test('only unread messages on open orders are alerts', () => {
  const feed = [note(1, 'chat_message'), note(2, 'chat_message', true), note(3, 'chat_message')];
  assert.deepEqual(kinds([order(1, 'delivered'), order(2, 'in_progress'), order(3, 'completed')], feed), [['1', 'message']]);
});

test('work in hand with nothing new is not an alert', () => {
  assert.deepEqual(kinds([order(1, 'in_progress'), order(2, 'awaiting_client'), order(3, 'cancelled')]), []);
});

test('an order notification opens its own screen of its own order', () => {
  const at = (screen: string) => notificationTarget({ orderId: uuid(1), screen });
  assert.equal(at('order'), `/orders/${uuid(1)}`);
  assert.equal(at('order_chat'), `/orders/${uuid(1)}/chat`);
  assert.equal(at('order_call'), `/orders/${uuid(1)}/call`);
  assert.equal(at('order_addons'), `/orders/${uuid(1)}/addons`);
  assert.equal(at('order_revision'), `/orders/${uuid(1)}/revision`);
  assert.equal(at('something_new'), `/orders/${uuid(1)}`);
  assert.equal(at('constructor'), `/orders/${uuid(1)}`);
});

test('an open offer leads to the list, not to an order the lawyer cannot open', () => {
  assert.equal(notificationTarget({ orderId: uuid(1), event: 'offer_available', screen: 'open_offers' }), '/offers');
});

test('an id that is not a uuid never reaches a route', () => {
  assert.equal(notificationTarget({ orderId: '../profile', screen: 'order' }), null);
  assert.equal(notificationTarget('text', '/lawyer-dashboard/documents/../x'), '/documents');
});

test('rows without data fall back to their website link', () => {
  assert.equal(notificationTarget(null, `/lawyer-dashboard/documents/${uuid(2)}`), `/orders/${uuid(2)}`);
  assert.equal(notificationTarget({ url: '/lawyer-dashboard/consultations' }), '/consultations');
  assert.equal(notificationTarget(null, '/lawyer-dashboard/payouts'), '/earnings');
  assert.equal(notificationTarget(null, 'https://elsewhere.example'), null);
  assert.equal(notificationTarget(undefined), null);
});
