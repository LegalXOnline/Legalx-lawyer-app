import assert from 'node:assert/strict';
import { test } from 'node:test';

import { consultationIdOf, isConsultationCall, notificationTarget } from './target.ts';

const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

test('a consultation push opens its room, by url or by link', () => {
  assert.equal(notificationTarget({ url: `/consultation/${ID}` }), `/consultation/${ID}`);
  assert.equal(notificationTarget({}, `/consultation/${ID}?type=video`), `/consultation/${ID}`);
  assert.equal(consultationIdOf({ url: `/consultation/${ID}` }), ID);
});

test('a consultation link that is not an id leads to the list, never into a route', () => {
  assert.equal(notificationTarget({ url: '/consultation/../settings/bank' }), '/consultations');
  assert.equal(consultationIdOf({ url: '/consultation/abc' }), null);
  assert.equal(notificationTarget({ url: 'https://evil.example/consultation/x' }), null);
});

test('only a push marked as a call rings', () => {
  assert.equal(isConsultationCall({ kind: 'call', url: `/consultation/${ID}` }), true);
  assert.equal(isConsultationCall({ kind: 'message', url: `/consultation/${ID}` }), false);
  assert.equal(isConsultationCall({ kind: 'call', url: '/consultation/nope' }), false);
  assert.equal(isConsultationCall(null), false);
});

test('order targets are unchanged', () => {
  assert.equal(notificationTarget({ orderId: ID, screen: 'order_chat' }), `/orders/${ID}/chat`);
  assert.equal(notificationTarget({ orderId: ID, screen: 'constructor' }), `/orders/${ID}`);
  assert.equal(notificationTarget({ screen: 'open_offers' }), '/offers');
  assert.equal(notificationTarget(null, '/lawyer-dashboard/payouts'), '/earnings');
});
