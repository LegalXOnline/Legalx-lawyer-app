import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { LawyerSettings } from '../../services/lawyer.service';
import {
  EMPTY_BANK, checkBank, checkProfile, checkRates, checkTax, profileDraft, rateError, ratesDraft, taxDraft, toggleItem,
} from './settingsForm.ts';

const saved: LawyerSettings = {
  firstName: 'Asha', lastName: 'Rao', bio: null, firmName: 'Rao Chambers', profilePhotoUrl: null,
  languages: ['English'], courtsPracticed: ['High Court'], linkedinUrl: null,
  draftingEnabled: true, verificationEnabled: false,
  consultationTypes: ['video', 'chat'], feeChat: 25, feeVoice: 30, feeVideo: 40,
  upiId: null, gstNumber: null, panNumber: 'ABCDE1234F',
};
const patchOf = (c: ReturnType<typeof checkProfile>) => {
  assert.ok(c.ok);
  return c.patch;
};
const errorsOf = (c: ReturnType<typeof checkProfile>) => {
  assert.ok(!c.ok);
  return c.errors;
};

test('an untouched form saves nothing', () => {
  assert.deepEqual(patchOf(checkProfile(saved, profileDraft(saved))), {});
  assert.deepEqual(patchOf(checkRates(saved, ratesDraft(saved))), {});
  assert.deepEqual(patchOf(checkTax(saved, taxDraft(saved))), {});
});

test('only what changed is sent, and an emptied field is cleared', () => {
  const d = { ...profileDraft(saved), firmName: ' ', bio: ' Civil matters ' };
  assert.deepEqual(patchOf(checkProfile(saved, d)), { firmName: null, bio: 'Civil matters' });
});

test('names are needed and links must be links', () => {
  const e = errorsOf(checkProfile(saved, { ...profileDraft(saved), firstName: ' ', linkedinUrl: 'linkedin' }));
  assert.deepEqual(Object.keys(e).sort(), ['firstName', 'linkedinUrl']);
});

test('a long bio from the website does not block other changes', () => {
  const long = { ...saved, bio: 'x'.repeat(900) };
  assert.deepEqual(patchOf(checkProfile(long, { ...profileDraft(long), lastName: 'Iyer' })), { lastName: 'Iyer' });
  assert.ok(errorsOf(checkProfile(long, { ...profileDraft(long), bio: 'y'.repeat(501) })).bio);
});

test('rates stay between the platform limits', () => {
  assert.equal(rateError('25'), null);
  assert.equal(rateError('5000'), null);
  for (const bad of ['', '24', '24.99', '5001', '-30', '1e3', 'abc']) assert.ok(rateError(bad), bad);
});

test('a channel that is off is neither checked nor sent', () => {
  const d = { ...ratesDraft(saved), feeVoice: '', feeChat: '50' };
  assert.deepEqual(patchOf(checkRates(saved, d)), { feeChat: 50 });
  assert.ok(errorsOf(checkRates(saved, { ...d, types: ['voice'] })).feeVoice);
});

test('switching every channel off is how consultations are turned off', () => {
  assert.deepEqual(patchOf(checkRates(saved, { ...ratesDraft(saved), types: [] })), { consultationTypes: [] });
});

test('the order of the channels is not a change', () => {
  assert.deepEqual(patchOf(checkRates(saved, { ...ratesDraft(saved), types: ['chat', 'video'] })), {});
});

test('drafting and verification always travel together', () => {
  assert.deepEqual(patchOf(checkRates(saved, { ...ratesDraft(saved), verificationEnabled: true })), {
    draftingEnabled: true,
    verificationEnabled: true,
  });
});

test('tax details are checked and upper-cased', () => {
  assert.deepEqual(patchOf(checkTax(saved, { panNumber: 'pqrst6789k', gstNumber: '', upiId: '' })), { panNumber: 'PQRST6789K' });
  const e = errorsOf(checkTax(saved, { panNumber: 'ABC', gstNumber: '12', upiId: 'me' }));
  assert.deepEqual(Object.keys(e).sort(), ['gstNumber', 'panNumber', 'upiId']);
});

test('a bank account is taken whole or not at all', () => {
  const good = { beneficiary: ' Asha Rao ', accountNumber: '1234 5678 9012', confirmNumber: '123456789012', ifsc: 'hdfc0001234', bankName: 'HDFC' };
  assert.deepEqual(checkBank(good), {
    ok: true,
    details: { beneficiary: 'Asha Rao', accountNumber: '123456789012', ifsc: 'HDFC0001234', bankName: 'HDFC' },
  });
  const empty = checkBank(EMPTY_BANK);
  assert.ok(!empty.ok);
  assert.deepEqual(Object.keys(empty.errors).sort(), ['accountNumber', 'bankName', 'beneficiary', 'ifsc']);
  const typo = checkBank({ ...good, confirmNumber: '123456789013' });
  assert.ok(!typo.ok && typo.errors.confirmNumber);
});

test('no error message repeats the account number', () => {
  const bad = checkBank({ ...EMPTY_BANK, accountNumber: '12345', confirmNumber: '1' });
  assert.ok(!bad.ok);
  assert.ok(!JSON.stringify(bad.errors).includes('12345'));
});

test('chips switch on and off', () => {
  assert.deepEqual(toggleItem(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(toggleItem(['b'], 'a'), ['b', 'a']);
});
