import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { IncomingCall } from '../../services/consultations.service';
import { RING_MS, createRing, ringDelay, ringTimeLeft } from './ring.ts';

const flush = () => new Promise((r) => setImmediate(r));
const T0 = Date.parse('2026-12-29T10:00:00.000Z');
const call = (id = 'c1', inMs = 18_000): IncomingCall => ({
  consultationId: id,
  type: 'voice',
  expiresAt: new Date(T0 + inMs).toISOString(),
  feePerMinute: 30,
  unpaidMinutes: 5,
});

function setup() {
  let now = T0;
  let timers: { run: () => void; at: number }[] = [];
  const s = {
    next: null as IncomingCall | null,
    fail: false,
    active: true,
    busy: false,
    asked: 0,
    declined: [] as string[],
    declineFails: 0,
  };
  const ring = createRing({
    incoming: async () => {
      s.asked += 1;
      if (s.fail) throw new Error('offline');
      return s.next;
    },
    decline: async (id) => {
      s.declined.push(id);
      if (s.declined.length <= s.declineFails) throw new Error('offline');
    },
    now: () => now,
    isActive: () => s.active,
    isBusy: () => s.busy,
    setTimer: (run, ms) => {
      const t = { run, at: now + ms };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      timers = timers.filter((x) => x !== t);
    },
  });
  const advance = async (ms: number) => {
    now += ms;
    const due = timers.filter((t) => t.at <= now);
    timers = timers.filter((t) => t.at > now);
    due.forEach((t) => t.run());
    await flush();
  };
  return { ring, s, advance };
}

test('polls slower while the server is failing', () => {
  assert.deepEqual([0, 1, 2, 3, 9].map(ringDelay), [4_000, 8_000, 16_000, 30_000, 30_000]);
});

test('trusts the end time unless the phone clock is clearly wrong', () => {
  assert.equal(ringTimeLeft(new Date(T0 + 12_000).toISOString(), T0), 12_000);
  assert.equal(ringTimeLeft(new Date(T0 - 300_000).toISOString(), T0), RING_MS);
  assert.equal(ringTimeLeft(new Date(T0 + 300_000).toISOString(), T0), RING_MS);
});

test('rings within one poll, and ends by itself without declining', async () => {
  const { ring, s, advance } = setup();
  ring.listen(true);
  await flush();
  s.next = call();
  await advance(4_000);
  assert.equal(ring.getSnapshot().call?.consultationId, 'c1');
  await advance(14_000);
  assert.equal(ring.getSnapshot().call, null);
  assert.deepEqual(s.declined, []);
  await advance(4_000);
  assert.equal(ring.getSnapshot().call, null, 'a missed call does not ring again');
});

test('stops when the client gives up', async () => {
  const { ring, s, advance } = setup();
  s.next = call();
  ring.listen(true);
  await flush();
  s.next = null;
  await advance(4_000);
  assert.equal(ring.getSnapshot().call, null);
});

test('a declined call never rings again, and declining is retried once', async () => {
  const { ring, s, advance } = setup();
  s.next = call();
  s.declineFails = 1;
  ring.listen(true);
  await flush();
  await ring.decline();
  assert.deepEqual(s.declined, ['c1', 'c1']);
  await advance(4_000);
  assert.equal(ring.getSnapshot().call, null);
  s.next = call('c2');
  await advance(4_000);
  assert.equal(ring.getSnapshot().call?.consultationId, 'c2');
});

test('accepting hands over the call and stops the ring', async () => {
  const { ring, s } = setup();
  s.next = call();
  ring.listen(true);
  await flush();
  assert.equal(ring.accept()?.consultationId, 'c1');
  assert.equal(ring.getSnapshot().call, null);
  assert.equal(ring.accept(), null);
  assert.deepEqual(s.declined, []);
});

test('does not ring over a call in progress', async () => {
  const { ring, s, advance } = setup();
  s.busy = true;
  s.next = call();
  ring.listen(true);
  await advance(4_000);
  assert.equal(s.asked, 0);
  s.busy = false;
  await advance(4_000);
  assert.equal(ring.getSnapshot().call?.consultationId, 'c1');
});

test('a failed read leaves the ring on screen', async () => {
  const { ring, s, advance } = setup();
  s.next = call();
  ring.listen(true);
  await flush();
  s.fail = true;
  await advance(4_000);
  assert.equal(ring.getSnapshot().call?.consultationId, 'c1');
});

test('a push rings even when the poll is off, and nothing polls in the background', async () => {
  const { ring, s, advance } = setup();
  s.next = call();
  await ring.check();
  assert.equal(ring.getSnapshot().call?.consultationId, 'c1');
  const { asked } = s;
  await advance(30_000);
  assert.equal(s.asked, asked);
  s.active = false;
  ring.listen(true);
  await flush();
  const after = s.asked;
  await advance(30_000);
  assert.equal(s.asked, after);
});

test('stops asking after sign-out', async () => {
  const { ring, s, advance } = setup();
  ring.listen(true);
  await flush();
  ring.stop();
  s.next = call();
  await advance(30_000);
  assert.equal(ring.getSnapshot().call, null);
});
