import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { forgetFailedRefresh } from './refreshCooldown.ts';

/** The library retries with back-off for half a minute: run its clock forward. */
async function settle<T>(work: Promise<T>): Promise<T> {
  let done = false;
  const tracked = work.finally(() => {
    done = true;
  });
  while (!done) {
    await new Promise(setImmediate);
    mock.timers.tick(1000);
  }
  return tracked;
}

test('a deliberate retry asks the server again once the connection is back', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000_000 });
  let online = false;
  let requests = 0;
  const user = { id: 'u1' };
  const expired = { access_token: 'old', refresh_token: 'r1', expires_at: 1, token_type: 'bearer', user };
  const stored = new Map([['k', JSON.stringify(expired)]]);
  const { auth } = createClient('http://localhost:1', 'anon', {
    auth: {
      storageKey: 'k',
      autoRefreshToken: false,
      storage: {
        getItem: (k) => stored.get(k) ?? null,
        setItem: (k, v) => void stored.set(k, v),
        removeItem: (k) => void stored.delete(k),
      },
    },
    global: {
      fetch: async () => {
        requests += 1;
        if (!online) throw new TypeError('offline');
        return Response.json({ access_token: 'new', refresh_token: 'r2', expires_in: 3600, token_type: 'bearer', user });
      },
    },
  });

  const offline = await settle(auth.getSession());
  assert.equal(offline.error?.name, 'AuthRetryableFetchError');

  online = true;
  const before = requests;
  const cached = await settle(auth.getSession());
  assert.equal(cached.data.session, null);
  assert.equal(requests, before, 'the library answers from memory');

  forgetFailedRefresh(auth);
  const retried = await settle(auth.getSession());
  assert.equal(retried.data.session?.access_token, 'new');
  mock.timers.reset();
});
