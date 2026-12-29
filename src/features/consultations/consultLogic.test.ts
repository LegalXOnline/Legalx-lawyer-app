import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feeText, lengthText, ringMoney, spokenLength, statusBadge, typeName } from './consultLogic.ts';

test('a rate is never shown as a bill', () => {
  assert.equal(feeText({ status: 'active', fee: 30, durationMin: null }), '₹30 per minute');
  assert.equal(feeText({ status: 'completed', fee: 360, durationMin: 12 }), 'Client paid ₹360');
  // Nothing billed: the server puts the rate in the same field.
  assert.equal(feeText({ status: 'completed', fee: 30, durationMin: 0 }), null);
  assert.equal(feeText({ status: 'cancelled', fee: 30, durationMin: null }), null);
  assert.equal(feeText({ status: 'completed', fee: 0, durationMin: 4 }), null);
});

test('length is shown only for finished consultations', () => {
  assert.equal(lengthText({ status: 'completed', durationMin: 0 }), 'Under a minute');
  assert.equal(lengthText({ status: 'completed', durationMin: 12 }), '12 min');
  assert.equal(lengthText({ status: 'cancelled', durationMin: 0 }), null);
});

test('the ring promises no earnings', () => {
  const { rate, note } = ringMoney({ feePerMinute: 30, unpaidMinutes: 5 });
  assert.equal(rate, '₹30 per minute');
  assert.match(note, /first 5 minutes do not earn/);
  assert.match(note, /free credit does not earn/);
  assert.equal(ringMoney({ feePerMinute: null, unpaidMinutes: 0 }).rate, null);
});

test('words for times and unknown values', () => {
  assert.equal(spokenLength(185), '3 min 5 sec');
  assert.equal(spokenLength(120), '2 min');
  assert.equal(spokenLength(9), '9 sec');
  assert.equal(typeName('fax'), 'Consultation');
  assert.equal(statusBadge('active').label, 'In progress');
});
