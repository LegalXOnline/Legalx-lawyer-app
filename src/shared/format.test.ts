import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatPaise, rupees } from './format.ts';

test('paise are shown as rupees with Indian grouping', () => {
  assert.equal(formatPaise(9900), '₹99');
  assert.equal(formatPaise(100000), '₹1,000');
  assert.equal(formatPaise(12345600), '₹1,23,456');
  assert.equal(formatPaise(1234567800), '₹1,23,45,678');
});

test('paise appear only when there are some, always as two digits', () => {
  assert.equal(formatPaise(9950), '₹99.50');
  assert.equal(formatPaise(9905), '₹99.05');
  assert.equal(formatPaise(5), '₹0.05');
  assert.equal(formatPaise(0), '₹0');
});

test('a missing amount is a dash, never ₹0', () => {
  assert.equal(formatPaise(null), '—');
  assert.equal(formatPaise(undefined), '—');
  assert.equal(formatPaise(Number.NaN), '—');
});

test('a negative amount keeps its sign outside the symbol', () => {
  assert.equal(formatPaise(-150000), '-₹1,500');
});

test('rupee amounts show paise as two digits or not at all', () => {
  assert.equal(rupees(8450.5), '₹8,450.50');
  assert.equal(rupees(125000), '₹1,25,000');
  assert.equal(rupees(99.999), '₹100');
  assert.equal(rupees(null), '—');
});
