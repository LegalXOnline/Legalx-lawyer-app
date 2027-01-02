import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isOlder, mustUpdate } from './appVersion.ts';

const info = { minSupportedAndroid: '1.1.0', minSupportedIOS: '1.2.0', currentVersion: '1.2.0', forceUpdate: true };

test('versions compare by number, not by letter', () => {
  assert.equal(isOlder('1.9.0', '1.10.0'), true);
  assert.equal(isOlder('1.1', '1.1.0'), false);
  assert.equal(isOlder('2.0.0', '1.9.9'), false);
  assert.equal(isOlder('dev', '1.0.0'), null);
});

test('an old build is stopped; the minimum itself, and anything unreadable, is not', () => {
  assert.equal(mustUpdate(info, '1.0.0', 'android'), true);
  assert.equal(mustUpdate(info, '1.1.0', 'android'), false);
  assert.equal(mustUpdate(info, '1.1.0', 'ios'), true);
  assert.equal(mustUpdate(info, undefined, 'android'), false);
  assert.equal(mustUpdate({ ...info, minSupportedAndroid: 'soon' }, '1.0.0', 'android'), false);
  assert.equal(mustUpdate({ ...info, forceUpdate: false }, '1.0.0', 'android'), false);
});
