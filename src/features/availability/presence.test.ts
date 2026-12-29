import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPresence } from './presence.ts';

const flush = () => new Promise((r) => setImmediate(r));
const lost = () => Object.assign(new Error('Could not reach LegalX.'), { status: 0 });

function setup() {
  let now = 1_000_000;
  let active = true;
  let timers: { run: () => void; at: number }[] = [];
  const calls: string[] = [];
  const answers = {
    status: async (_on: boolean): Promise<{ heartbeatIntervalMs?: number } | null> => ({ heartbeatIntervalMs: 30_000 }),
    beat: async (): Promise<{ renewed?: boolean; heartbeatIntervalMs?: number } | null> => ({ renewed: true, heartbeatIntervalMs: 30_000 }),
  };
  const presence = createPresence({
    setStatus: (on) => {
      calls.push(on ? 'on' : 'off');
      return answers.status(on);
    },
    beat: () => {
      calls.push('beat');
      return answers.beat();
    },
    now: () => now,
    isActive: () => active,
    setTimer: (run, ms) => {
      const t = { run, at: now + ms };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      timers = timers.filter((x) => x !== t);
    },
  });
  return {
    presence,
    calls,
    answers,
    setActive: (v: boolean) => (active = v),
    pending: () => timers.length,
    async advance(ms: number) {
      now += ms;
      const due = timers.filter((t) => t.at <= now);
      timers = timers.filter((t) => t.at > now);
      due.forEach((t) => t.run());
      await flush();
    },
    skip: (ms: number) => (now += ms),
  };
}

test('does not claim offline before the server has said', () => {
  const { presence } = setup();
  assert.equal(presence.getSnapshot().known, false);
});

test('going online renews at the pace the server asks for', async () => {
  const s = setup();
  s.answers.status = async () => ({ heartbeatIntervalMs: 20_000 });
  await s.presence.toggle(true);
  assert.deepEqual(s.calls, ['on']);
  await s.advance(19_000);
  assert.deepEqual(s.calls, ['on']);
  await s.advance(1_000);
  assert.deepEqual(s.calls, ['on', 'beat']);
});

test('opening the app while online renews at once', async () => {
  const s = setup();
  s.presence.seed(true, s.presence.revision());
  await flush();
  assert.deepEqual(s.calls, ['beat']);
  assert.equal(s.presence.getSnapshot().online, true);
});

test('a server that has them offline switches off and says so', async () => {
  const s = setup();
  s.answers.beat = async () => ({ renewed: false });
  s.presence.seed(true, s.presence.revision());
  await flush();
  assert.equal(s.presence.getSnapshot().online, false);
  assert.match(s.presence.getSnapshot().message ?? '', /offline now/);
  assert.equal(s.pending(), 0);
});

test('a failed switch goes back and explains', async () => {
  const s = setup();
  s.answers.status = async () => {
    throw lost();
  };
  await s.presence.toggle(true);
  assert.equal(s.presence.getSnapshot().online, false);
  assert.match(s.presence.getSnapshot().message ?? '', /still offline/);
  assert.equal(s.pending(), 0);
});

test('a lost answer while switching off asks the server what is true', async () => {
  const s = setup();
  await s.presence.toggle(true);
  s.answers.status = async () => {
    throw lost();
  };
  s.answers.beat = async () => ({ renewed: false });
  await s.presence.toggle(false);
  await flush();
  assert.equal(s.presence.getSnapshot().online, false);
});

test('two switches at once send one request', async () => {
  const s = setup();
  void s.presence.toggle(true);
  void s.presence.toggle(false);
  await flush();
  assert.deepEqual(s.calls, ['on']);
});

test('an older profile answer cannot undo a newer choice', async () => {
  const s = setup();
  const asked = s.presence.revision();
  await s.presence.toggle(true);
  s.presence.seed(false, asked);
  assert.equal(s.presence.getSnapshot().online, true);
});

test('missed beats retry sooner, warn after two, and recover', async () => {
  const s = setup();
  await s.presence.toggle(true);
  s.answers.beat = async () => {
    throw lost();
  };
  await s.advance(30_000);
  assert.equal(s.presence.getSnapshot().unsteady, false);
  await s.advance(10_000);
  assert.equal(s.presence.getSnapshot().unsteady, true);
  assert.equal(s.presence.getSnapshot().online, true);
  s.answers.beat = async () => ({ renewed: true });
  await s.advance(10_000);
  assert.equal(s.presence.getSnapshot().unsteady, false);
});

test('in the background a running call keeps the lease, and nothing else does', async () => {
  const s = setup();
  await s.presence.toggle(true);
  s.setActive(false);
  s.presence.rest();
  assert.equal(s.pending(), 0);
  s.skip(29_000);
  s.presence.tick();
  assert.deepEqual(s.calls, ['on']);
  s.skip(1_000);
  s.presence.tick();
  await flush();
  assert.deepEqual(s.calls, ['on', 'beat']);
  assert.equal(s.pending(), 0);
});

test('coming back to the front renews at once', async () => {
  const s = setup();
  await s.presence.toggle(true);
  s.presence.rest();
  s.skip(60_000);
  s.presence.wake();
  await flush();
  assert.deepEqual(s.calls, ['on', 'beat']);
});

test('nothing runs after sign-out', async () => {
  const s = setup();
  await s.presence.toggle(true);
  s.presence.stop();
  await s.advance(60_000);
  assert.deepEqual(s.calls, ['on']);
});
