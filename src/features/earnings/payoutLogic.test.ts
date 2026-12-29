import assert from 'node:assert/strict';
import { test } from 'node:test';

import { breakdown, payoutStatus, workCount } from './payoutLogic.ts';

test('the breakdown shows the server figures untouched', () => {
  const rows = breakdown({ grossAmount: 1000, platformFee: 200, tdsAmount: 80.5, netAmount: 719.5 });
  assert.deepEqual(rows.map((r) => [r.kind, r.amount]), [['plus', 1000], ['minus', 200], ['minus', 80.5], ['total', 719.5]]);
});

test('every status has words, also one added later', () => {
  assert.equal(payoutStatus('held').label, 'On hold');
  assert.equal(payoutStatus('bank_rejected').label, 'bank rejected');
  assert.equal(workCount(1), '1 payment');
  assert.equal(workCount(0), '0 payments');
});
