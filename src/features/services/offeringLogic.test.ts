import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Offering } from '../../services/models.ts';
import {
  buildUpdate,
  draftFrom,
  isDirty,
  mergeSaved,
  needsSetup,
  offeringState,
  parseDays,
  parseRupeesToPaise,
} from './offeringLogic.ts';

const unset: Offering = {
  slug: 'rent-agreement',
  title: 'Rent Agreement',
  govtDutyNote: 'Stamp duty as per state',
  enabled: false,
  pricePaise: null,
  priceRupees: null,
  turnaroundDays: null,
  takeHome: null,
  updatedAt: null,
};
const live: Offering = {
  ...unset,
  enabled: true,
  pricePaise: 49900,
  priceRupees: 499,
  turnaroundDays: 3,
  takeHome: 'You will receive ₹399.20.',
  updatedAt: '2026-12-01T00:00:00Z',
};

test('typed rupees become exact paise', () => {
  assert.equal(parseRupeesToPaise('99'), 9900);
  assert.equal(parseRupeesToPaise(' 1,499.5 '), 149950);
  assert.equal(parseRupeesToPaise('1234.57'), 123457);
  assert.equal(parseRupeesToPaise('0.29'), 29);
});

test('anything that is not a plain amount is refused', () => {
  for (const bad of ['', ' ', 'abc', '-5', '99.999', '1e3', '₹99', '9'.repeat(20)]) {
    assert.equal(parseRupeesToPaise(bad), null, bad);
  }
});

test('a comma is read only as a thousands separator, never as a decimal point', () => {
  assert.equal(parseRupeesToPaise('1,23,456'), 12345600);
  assert.equal(parseRupeesToPaise('12,500.75'), 1250075);
  // "99,50" read as 9950 would price the service a hundred times too high.
  for (const bad of ['99,50', '99,5', ',500', '500,', '1,,500']) {
    assert.equal(parseRupeesToPaise(bad), null, bad);
  }
});

test('days are whole numbers only', () => {
  assert.equal(parseDays(' 7 '), 7);
  for (const bad of ['', '2.5', '-1', 'a']) assert.equal(parseDays(bad), null, bad);
});

test('a draft mirrors the saved values', () => {
  assert.deepEqual(draftFrom(live), { enabled: true, price: '499', days: '3' });
  assert.deepEqual(draftFrom(unset), { enabled: false, price: '', days: '' });
  assert.equal(draftFrom({ ...live, pricePaise: 49950 }).price, '499.50');
});

test('dirty means the draft differs from what is saved', () => {
  assert.equal(isDirty(live, draftFrom(live)), false);
  assert.equal(isDirty(live, { ...draftFrom(live), price: '499.00' }), false);
  assert.equal(isDirty(live, { ...draftFrom(live), price: '500' }), true);
  assert.equal(isDirty(live, { ...draftFrom(live), enabled: false }), true);
  assert.equal(isDirty(live, { ...draftFrom(live), price: '' }), true);
});

test('an update sends rupees as paise and leaves the minimum to the server', () => {
  assert.deepEqual(buildUpdate(live, { enabled: true, price: '50', days: '3' }), {
    ok: true,
    body: { enabled: true, pricePaise: 5000, turnaroundDays: 3 },
  });
});

test('a never-priced service can be sent without a price, for the server to judge', () => {
  assert.deepEqual(buildUpdate(unset, { enabled: true, price: '', days: '' }), {
    ok: true,
    body: { enabled: true },
  });
});

test('clearing a saved value is an error, not a silent keep', () => {
  const result = buildUpdate(live, { enabled: true, price: '', days: '' });
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.errors.price && result.errors.days);
});

test('unreadable input is flagged per field', () => {
  const result = buildUpdate(unset, { enabled: false, price: 'abc', days: '2.5' });
  assert.ok(!result.ok && result.errors.price && result.errors.days);
});

test('state and setup need', () => {
  assert.equal(offeringState(unset), 'unset');
  assert.equal(offeringState(live), 'active');
  assert.equal(offeringState({ ...live, enabled: false }), 'paused');
  assert.equal(needsSetup(unset), true);
  assert.equal(needsSetup({ ...live, turnaroundDays: null, enabled: false }), true);
  assert.equal(needsSetup({ ...live, enabled: false }), false);
});

test('a saved offering keeps the title and duty note that PUT leaves out', () => {
  const { title: _t, govtDutyNote: _g, ...saved } = { ...live, enabled: false };
  const [merged] = mergeSaved([live], saved);
  assert.equal(merged.title, 'Rent Agreement');
  assert.equal(merged.govtDutyNote, 'Stamp duty as per state');
  assert.equal(merged.enabled, false);
});
