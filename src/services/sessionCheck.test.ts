import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkSession } from './sessionCheck.ts';
import type { SessionDeps } from './sessionCheck.ts';

const failure = (status: number, code?: string) => Object.assign(new Error('x'), { status, code });

function setup(over: Partial<SessionDeps<string>> = {}, remembered: string | null = 'cached') {
  const log: string[] = [];
  const deps: SessionDeps<string> = {
    hasSession: async () => true,
    fetchProfile: async () => 'fresh',
    readProfile: async () => remembered,
    saveProfile: async (u) => void log.push(`save ${u}`),
    end: async () => void log.push('end'),
    ...over,
  };
  return { deps, log };
}
const fails = (status: number, code?: string) => async () => {
  throw failure(status, code);
};

test('a confirmed session opens on the fresh profile and remembers it', async () => {
  const { deps, log } = setup();
  assert.deepEqual(await checkSession(deps), { state: 'signed-in', user: 'fresh', verified: true });
  assert.deepEqual(log, ['save fresh']);
});

test('offline, a sleeping backend and a rate limit keep the lawyer signed in', async () => {
  for (const status of [0, 429, 500, 502, 503, 404]) {
    const { deps, log } = setup({ fetchProfile: fails(status) });
    assert.deepEqual(await checkSession(deps), { state: 'signed-in', user: 'cached', verified: false }, String(status));
    assert.deepEqual(log, []);
  }
});

test('an expired token that cannot be refreshed offline is not a sign-out', async () => {
  const { deps, log } = setup({
    hasSession: async () => {
      throw new Error('AuthRetryableFetchError');
    },
  });
  assert.deepEqual(await checkSession(deps), { state: 'signed-in', user: 'cached', verified: false });
  assert.deepEqual(log, []);
});

test('with nothing remembered the app says it cannot connect, and keeps the session', async () => {
  const { deps, log } = setup({ fetchProfile: fails(0) }, null);
  assert.deepEqual(await checkSession(deps), { state: 'unreachable' });
  assert.deepEqual(log, []);
});

test('only a refusal from the server ends the session', async () => {
  for (const [status, code] of [[401, 'NOT_AUTHENTICATED'], [403, 'ACCOUNT_SUSPENDED']] as const) {
    const { deps, log } = setup({ fetchProfile: fails(status, code) });
    assert.deepEqual(await checkSession(deps), { state: 'signed-out' });
    assert.deepEqual(log, ['end']);
  }
});

test('no stored session is signed out, whatever profile was left behind', async () => {
  const { deps, log } = setup({ hasSession: async () => false });
  assert.deepEqual(await checkSession(deps), { state: 'signed-out' });
  assert.deepEqual(log, ['end']);
});
