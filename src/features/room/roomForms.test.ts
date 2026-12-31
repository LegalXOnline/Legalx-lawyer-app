import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Addon, FurtherRevision, Revision } from '../../services/models.ts';
import {
  addonLabel, checkFiling, checkQuote, checkReply, clock, createRequestIds, declineReasonError, furtherText, openRevision, problemError,
  revisionLabel, rowsFrom, slotText,
} from './roomForms.ts';

let n = 0;
const id = () => `id${++n}`;

test('a decline needs a reason of 3 to 500 characters', () => {
  assert.ok(declineReasonError('  a '));
  assert.equal(declineReasonError('Busy'), null);
  assert.equal(declineReasonError('x'.repeat(500)), null);
  assert.ok(declineReasonError('x'.repeat(501)));
});

const draft = { title: 'Affidavit', amount: '200', days: '3', note: ' Stamp duty ' };

test('extra work needs a name, a price, a time and details', () => {
  assert.deepEqual(checkQuote('addon', draft, 50_000), {
    ok: true, quote: { title: 'Affidavit', amountPaise: 20_000, turnaroundDays: 3, note: 'Stamp duty' },
  });
  for (const amount of ['', '0', '-5', 'abc', '1.234']) assert.equal(checkQuote('addon', { ...draft, amount }, 50_000).ok, false, amount);
  for (const days of ['', '0', '61', '1.5']) assert.equal(checkQuote('addon', { ...draft, days }, 50_000).ok, false, days);
  const empty = checkQuote('addon', { title: 'ab', amount: '', days: '', note: ' ' }, 50_000);
  assert.deepEqual(Object.keys(empty.ok ? {} : empty.errors), ['title', 'amount', 'days', 'note']);
});

test("a price stops at the server's limit", () => {
  assert.equal(checkQuote('addon', draft, 20_000).ok, true);
  const over = checkQuote('addon', draft, 19_999);
  assert.match(over.ok ? '' : over.errors.amount ?? '', /₹199\.99 at most/);
});

test('a further revision has no name, and its note is optional', () => {
  assert.deepEqual(checkQuote('revision', { title: '', amount: '500', days: '2', note: '' }, 50_000), {
    ok: true, quote: { amountPaise: 50_000, turnaroundDays: 2 },
  });
});

test('the second box says it opens after the first', () => {
  const slot = { slot: 2, maxPaise: 25_000, addonId: null };
  assert.match(slotText({ ...slot, state: 'locked' }, true) ?? '', /once request 1 is used\. Up to ₹250/);
  assert.match(slotText({ ...slot, state: 'open' }, true) ?? '', /cannot be asked for again/);
  assert.match(slotText({ ...slot, state: 'open' }, false) ?? '', /only while you are working/);
  assert.equal(slotText({ ...slot, state: 'used' }, true), undefined);
});

test('a further revision says whose move it is', () => {
  const further = (quote: Partial<Addon> | null) => ({ quote }) as FurtherRevision;
  assert.equal(furtherText(further(null)).yourMove, true);
  assert.equal(furtherText(further({ status: 'quoted', amountPaise: 30_000 })).yourMove, false);
  const declined = furtherText(further({ status: 'declined', amountPaise: 30_000, declineReason: 'Too much for this' }));
  assert.equal(declined.yourMove, true);
  assert.match(declined.text, /₹300\. Reason: Too much for this/);
});

test('a problem needs a few words', () => {
  assert.ok(problemError('  no '));
  assert.equal(problemError('Client is silent'), null);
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
