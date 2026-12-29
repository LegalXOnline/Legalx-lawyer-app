import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Addon, Revision } from '../../services/models.ts';
import {
  addonLabel, checkFiling, checkQuote, checkReply, clock, createRequestIds, declineReasonError, openRevision, revisionLabel, rowsFrom,
} from './roomForms.ts';

let n = 0;
const id = () => `id${++n}`;

test('a decline needs a reason of 3 to 500 characters', () => {
  assert.ok(declineReasonError('  a '));
  assert.equal(declineReasonError('Busy'), null);
  assert.equal(declineReasonError('x'.repeat(500)), null);
  assert.ok(declineReasonError('x'.repeat(501)));
});

test('a quote is whole paise and a note', () => {
  assert.deepEqual(checkQuote({ amount: '200', note: ' Stamp duty ' }), { ok: true, quote: { amountPaise: 20000, note: 'Stamp duty' } });
  assert.deepEqual(checkQuote({ amount: '99.50', note: 'x' }), { ok: true, quote: { amountPaise: 9950, note: 'x' } });
  for (const amount of ['', '0', '-5', 'abc', '1.234']) assert.equal(checkQuote({ amount, note: 'x' }).ok, false, amount);
  assert.equal(checkQuote({ amount: '200', note: '  ' }).ok, false);
  assert.equal(checkQuote({ amount: '200', note: 'x'.repeat(1001) }).ok, false);
});

test('the same quote keeps its request id; a changed or finished one gets a new id', () => {
  const ids = createRequestIds(id);
  const first = ids.idFor({ amountPaise: 1, note: 'a' });
  assert.equal(ids.idFor({ amountPaise: 1, note: 'a' }), first);
  assert.notEqual(ids.idFor({ amountPaise: 2, note: 'a' }), first);
  const again = ids.idFor({ amountPaise: 1, note: 'a' });
  ids.done();
  assert.notEqual(ids.idFor({ amountPaise: 1, note: 'a' }), again);
});

test('a refunded add-on reads as refunded although it stays paid', () => {
  const a = { status: 'paid', refundedAt: null } as Addon;
  assert.equal(addonLabel(a).label, 'Paid');
  assert.equal(addonLabel({ ...a, refundedAt: '2026-12-29T00:00:00Z' }).label, 'Refunded');
});

test('a revision answer needs words and a deliberate choice', () => {
  assert.equal(checkReply({ reply: 'ok', documentCorrect: null }).ok, false);
  assert.equal(checkReply({ reply: ' ', documentCorrect: true }).ok, false);
  assert.equal(checkReply({ reply: 'x'.repeat(2001), documentCorrect: true }).ok, false);
  assert.deepEqual(checkReply({ reply: ' fine ', documentCorrect: false }), { ok: true, answer: { reply: 'fine', documentCorrect: false } });
});

test('the open revision is the newest one not resolved', () => {
  const r = (over: Partial<Revision>) => ({ status: 'resolved', orderedByAdmin: false, outcome: null, ...over }) as Revision;
  assert.equal(openRevision([r({}), r({})]), null);
  assert.equal(openRevision([r({ id: 'b', status: 'replied' }), r({ id: 'a' })])?.id, 'b');
  assert.equal(revisionLabel(r({ status: 'open', orderedByAdmin: true })), 'Ordered by LegalX');
  assert.equal(revisionLabel(r({ outcome: 'something_new' as never })), 'Resolved');
});

test('untouched filing details keep their types', () => {
  const data = { pan: 'ABCDE1234F', witnesses: 2, notarised: true, note: null };
  assert.deepEqual(checkFiling(rowsFrom(data, id)), { ok: true, data });
});

test('an edited detail is saved as typed, and blank rows are dropped', () => {
  const rows = rowsFrom({ witnesses: 2 }, id);
  rows[0].value = ' 3 ';
  rows.push({ id: 'blank', name: ' ', value: '' }, { id: 'new', name: ' place ', value: 'Kolkata' });
  assert.deepEqual(checkFiling(rows), { ok: true, data: { witnesses: '3', place: 'Kolkata' } });
});

test('one bad row stops the whole save', () => {
  const check = checkFiling([
    { id: 'a', name: 'PAN', value: '1' },
    { id: 'b', name: 'pan ', value: '2' },
    { id: 'c', name: '', value: '3' },
    { id: 'd', name: 'x'.repeat(65), value: '4' },
    { id: 'e', name: 'e', value: 'x'.repeat(2001) },
  ]);
  assert.equal(check.ok, false);
  assert.deepEqual(Object.keys(check.ok ? {} : check.errors), ['b', 'c', 'd', 'e']);
  const many = Array.from({ length: 61 }, (_, i) => ({ id: String(i), name: `n${i}`, value: 'v' }));
  assert.equal(checkFiling(many).ok, false);
  assert.equal(checkFiling(many.slice(1)).ok, true);
});

test('the call clock', () => {
  assert.equal(clock(900), '15:00');
  assert.equal(clock(61.9), '1:01');
  assert.equal(clock(-3), '0:00');
});
