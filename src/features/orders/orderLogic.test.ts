import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { OrderSummary } from '../../services/models.ts';
import {
  acceptCountdown,
  countByTab,
  documentsTab,
  firstName,
  isUuid,
  lawyerActions,
  orderBadge,
  ordersInTab,
  replaceOrder,
  serviceTitle,
  tabFor,
} from './orderLogic.ts';

const order = (id: string, status: OrderSummary['status']): OrderSummary => ({
  id,
  orderNumber: `LXD-${id}`,
  serviceSlug: 'rent-agreement',
  lawyerId: 'l',
  status,
  pricePaise: 9900,
  priceRupees: 99,
  payMethod: 'coins',
  acceptDeadline: null,
  createdAt: '2026-12-01T00:00:00Z',
});

test('every backend status lands in exactly one tab', () => {
  assert.equal(tabFor('new'), 'new');
  assert.equal(tabFor('accepted'), 'active');
  assert.equal(tabFor('in_progress'), 'active');
  assert.equal(tabFor('awaiting_client'), 'active');
  assert.equal(tabFor('delivered'), 'delivered');
  assert.equal(tabFor('completed'), 'completed');
  assert.equal(tabFor('cancelled'), 'cancelled');
  assert.equal(tabFor('refunded'), 'cancelled');
});

test('a status the app does not know stays visible', () => {
  assert.equal(tabFor('something_new'), 'active');
});

test('counts and filtering follow the tabs and keep server order', () => {
  const orders = [order('1', 'new'), order('2', 'accepted'), order('3', 'new'), order('4', 'refunded')];
  assert.deepEqual(countByTab(orders), { new: 2, active: 1, delivered: 0, completed: 0, cancelled: 1 });
  assert.deepEqual(ordersInTab(orders, 'new').map((o) => o.id), ['1', '3']);
});

test('only accept and start are offered in this build', () => {
  assert.deepEqual(lawyerActions('new'), ['accept', 'decline']);
  assert.deepEqual(lawyerActions('accepted'), ['start']);
  for (const s of ['in_progress', 'awaiting_client', 'delivered', 'completed', 'cancelled', 'refunded']) {
    assert.deepEqual(lawyerActions(s), []);
  }
});

const NOW = Date.parse('2026-12-29T00:00:00Z');
const inMs = (ms: number) => new Date(NOW + ms).toISOString();
const MIN = 60_000;

test('the accept countdown reads in hours and minutes', () => {
  assert.deepEqual(acceptCountdown(inMs(48 * 60 * MIN), NOW), { expired: false, label: '48h 0m left' });
  assert.deepEqual(acceptCountdown(inMs(47 * 60 * MIN + 12 * MIN + 30_000), NOW), {
    expired: false,
    label: '47h 12m left',
  });
  assert.deepEqual(acceptCountdown(inMs(5 * MIN), NOW), { expired: false, label: '5m left' });
  assert.deepEqual(acceptCountdown(inMs(20_000), NOW), { expired: false, label: 'Under a minute left' });
});

test('a passed deadline is expired, and an unknown one says nothing', () => {
  assert.equal(acceptCountdown(inMs(0), NOW).expired, true);
  assert.equal(acceptCountdown(inMs(-MIN), NOW).expired, true);
  assert.deepEqual(acceptCountdown(null, NOW), { expired: false, label: '' });
  assert.deepEqual(acceptCountdown('garbage', NOW), { expired: false, label: '' });
});

test('only the first name of the client is shown', () => {
  assert.equal(firstName('Asha Verma Rao'), 'Asha');
  assert.equal(firstName('  Ravi  '), 'Ravi');
  assert.equal(firstName(null), 'Client');
  assert.equal(firstName('   '), 'Client');
});

test('service titles come from the server list, else from the slug', () => {
  assert.equal(serviceTitle('rent-agreement', [{ slug: 'rent-agreement', title: 'Rent Agreement' }]), 'Rent Agreement');
  assert.equal(serviceTitle('legal-notice', null), 'Legal notice');
});

test('replaceOrder swaps one order and leaves the rest', () => {
  const orders = [order('1', 'new'), order('2', 'new')];
  const next = replaceOrder(orders, order('2', 'accepted'));
  assert.deepEqual(next.map((o) => o.status), ['new', 'accepted']);
  assert.equal(next[0], orders[0]);
});

test('only a real id is sent to the server', () => {
  assert.equal(isUuid('3f2b8c1a-9d4e-4f6a-8b7c-1a2b3c4d5e6f'), true);
  assert.equal(isUuid('abc'), false);
  assert.equal(isUuid(undefined), false);
});

test('the badge says where the work stands, else the order status', () => {
  const badge = (status: OrderSummary['status'], workStatus?: string | null) => orderBadge({ status, workStatus }).label;
  assert.equal(badge('in_progress', 'revision_3_paid'), 'Revision 3 (paid)');
  assert.equal(badge('completed', 'approved'), 'Approved');
  assert.equal(badge('new', null), 'Needs your response');
  // An older server, or a stage this app does not know.
  assert.equal(badge('in_progress'), 'In progress');
  assert.equal(badge('in_progress', 'constructor'), 'In progress');
});

test('a link opens a known tab only', () => {
  assert.equal(documentsTab('available'), 'available');
  assert.equal(documentsTab('revisions'), 'revisions');
  assert.equal(documentsTab('delivered'), 'delivered');
  assert.equal(documentsTab('else'), 'new');
  assert.equal(documentsTab(undefined), 'new');
});
