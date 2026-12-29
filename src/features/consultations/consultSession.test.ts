import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ConsultToken, EndResult } from '../../services/consultations.service';
import { createConsultSession, elapsedSeconds, renewDelayMs } from './consultSession.ts';
import type { ConsultEngineEvents } from './consultSession';

const flush = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((r) => setImmediate(r));
};
const T0 = Date.parse('2026-12-29T10:00:00.000Z');
const refusal = (status: number, code?: string, body?: object) => Object.assign(new Error('Refused'), { status, code, body });
const exhausted = (closed: boolean) => refusal(402, 'BALANCE_EXHAUSTED', { closed, graceSecondsRemaining: closed ? 0 : 90 });

function setup() {
  const s = {
    now: T0,
    startedAt: null as string | null,
    paidSeconds: 600,
    ttl: 7200,
    tokenError: null as unknown,
    problem: null as string | null,
    endAnswer: { answered: true, durationSeconds: 65 } as EndResult,
    endError: null as unknown,
    mediaError: null as unknown,
    log: [] as string[],
    events: null as ConsultEngineEvents | null,
  };
  let tokens = 0;
  const token = (): ConsultToken => {
    const used = s.startedAt ? Math.floor((s.now - Date.parse(s.startedAt)) / 1000) : 0;
    tokens += 1;
    return {
      consultationId: 'c1',
      channelName: 'room',
      agoraAppId: 'app',
      token: `t${tokens}`,
      uid: 7,
      type: 'video',
      counterpartName: 'Asha Rao',
      startedAt: s.startedAt,
      secondsRemaining: Math.max(0, s.paidSeconds - used),
      heldMinutes: Math.floor(s.paidSeconds / 60),
      tokenTtlSeconds: s.ttl,
    };
  };
  const session = createConsultSession({
    token: async () => {
      s.log.push('token');
      if (s.tokenError) throw s.tokenError;
      return token();
    },
    mediaConnected: async () => {
      s.log.push('media');
      if (s.mediaError) throw s.mediaError;
      s.startedAt ??= new Date(s.now).toISOString();
      return { startedAt: s.startedAt };
    },
    end: async (reason) => {
      s.log.push(reason ? `end:${reason}` : 'end');
      if (s.endError) throw s.endError;
      return s.endAnswer;
    },
    engine: {
      prepare: async () => s.problem,
      join: (seat, events) => {
        s.log.push(`join:${seat.token}`);
        s.events = events;
        return null;
      },
      renew: (t) => s.log.push(`renew:${t}`),
      leave: () => s.log.push('leave'),
    },
    now: () => s.now,
  });
  const advance = async (seconds: number) => {
    for (let i = 0; i < seconds; i += 1) {
      s.now += 1000;
      session.tick();
      await flush();
    }
  };
  const live = async () => {
    await session.start();
    s.events!.joined();
    s.events!.otherJoined(42);
    await flush();
  };
  return { s, session, advance, live, view: session.getSnapshot };
}

test('renews a minute early, or halfway through a short token', () => {
  assert.equal(renewDelayMs(7200), 7_140_000);
  assert.equal(renewDelayMs(60), 30_000);
  assert.equal(renewDelayMs(4), 5_000);
});

test('elapsed time survives a phone clock that is wrong', () => {
  const started = new Date(T0).toISOString();
  assert.equal(elapsedSeconds(started, T0 + 125_000, 10, 475), 125);
  // Clock an hour fast, then an hour slow: held 10 min, 475 s left.
  assert.equal(elapsedSeconds(started, T0 + 3_725_000, 10, 475), 184);
  assert.equal(elapsedSeconds(started, T0 - 3_475_000, 10, 475), 125);
});

test('the clock starts only when the client is really in the call', async () => {
  const { s, session, view } = setup();
  await session.start();
  assert.equal(view().phase, 'connecting');
  s.events!.joined();
  await flush();
  assert.equal(view().phase, 'waiting');
  assert.ok(!s.log.includes('media'));
  s.events!.otherJoined(42);
  await flush();
  assert.equal(view().phase, 'live');
  assert.equal(view().clientUid, 42);
  assert.equal(view().elapsedSeconds, 0);
  assert.equal(s.log.filter((x) => x === 'media').length, 1);
});

test('a start that did not reach the server is reported again', async () => {
  const { s, live, advance, view } = setup();
  s.mediaError = refusal(0);
  await live();
  assert.equal(view().elapsedSeconds, null);
  s.mediaError = null;
  await advance(3);
  assert.equal(s.log.filter((x) => x === 'media').length, 2);
  assert.equal(view().elapsedSeconds, 0);
});

test('a refused microphone never tells the client that the lawyer joined', async () => {
  const { s, session, view } = setup();
  s.problem = 'Microphone access is needed.';
  await session.start();
  assert.equal(view().phase, 'failed');
  assert.ok(!s.log.includes('token'));
  s.problem = null;
  await session.start();
  assert.ok(s.log.includes('join:t1'));
});

test('renews every 20 s, and every 5 s near the end', async () => {
  const { s, live, advance } = setup();
  await live();
  const before = s.log.filter((x) => x.startsWith('renew')).length;
  await advance(20);
  assert.equal(s.log.filter((x) => x.startsWith('renew')).length, before + 1);
  s.paidSeconds = 130;
  await advance(20);
  const low = s.log.filter((x) => x.startsWith('renew')).length;
  await advance(10);
  assert.equal(s.log.filter((x) => x.startsWith('renew')).length, low + 2);
});

test('a client who hangs up ends it at once', async () => {
  const { s, live, view } = setup();
  await live();
  s.events!.otherLeft(true);
  await flush();
  assert.ok(s.log.includes('end:peer_left'));
  assert.equal(view().end, 'client-left');
  assert.equal(view().finalSeconds, 65);
  assert.equal(s.log.at(-1), 'leave');
});

test('a client who drops out has ten seconds to come back', async () => {
  const { s, live, advance, view } = setup();
  await live();
  s.events!.otherLeft(false);
  await advance(9);
  assert.equal(view().clientDropped, true);
  s.events!.otherJoined(42);
  await advance(10);
  assert.equal(view().phase, 'live');
  assert.ok(!s.log.includes('end:peer_left'));
  s.events!.otherLeft(false);
  await advance(10);
  assert.equal(view().end, 'client-left');
});

test('stays open for a top-up, and goes on when it comes', async () => {
  const { s, live, advance, view } = setup();
  s.paidSeconds = 60;
  await live();
  s.endAnswer = { answered: true, stillOpen: true };
  s.tokenError = exhausted(false);
  s.events!.otherLeft(true);
  await flush();
  assert.equal(view().outOfTime, true);
  assert.equal(view().phase, 'live');
  await advance(20);
  assert.equal(view().outOfTime, true);
  s.tokenError = null;
  s.paidSeconds = 660;
  await advance(5);
  assert.equal(view().outOfTime, false);
  s.events!.otherJoined(42);
  await advance(40);
  assert.equal(view().phase, 'live');
});

test('after a top-up an empty room is closed', async () => {
  const { s, live, advance, view } = setup();
  s.paidSeconds = 60;
  await live();
  s.endAnswer = { stillOpen: true };
  s.tokenError = exhausted(false);
  s.events!.otherLeft(true);
  await flush();
  s.tokenError = null;
  s.paidSeconds = 660;
  s.endAnswer = { durationSeconds: 60 };
  await advance(40);
  assert.equal(view().end, 'client-left');
});

test('ends when the grace for a top-up is over', async () => {
  const { s, live, advance, view } = setup();
  s.paidSeconds = 60;
  await live();
  await advance(58);
  s.tokenError = exhausted(true);
  await advance(6);
  assert.equal(view().end, 'out-of-time');
});

test('ended from elsewhere is noticed on the next refresh', async () => {
  const { s, live, advance, view } = setup();
  await live();
  s.tokenError = refusal(400);
  await advance(20);
  assert.equal(view().end, 'ended');
  assert.equal(view().finalSeconds, 20);
});

test('reopening a running call with nobody there closes it after 30 s', async () => {
  const { s, session, advance, view } = setup();
  s.startedAt = new Date(T0 - 60_000).toISOString();
  await session.start();
  s.events!.joined();
  await advance(29);
  assert.equal(view().phase, 'waiting');
  assert.equal(view().elapsedSeconds, 89);
  await advance(1);
  assert.equal(view().end, 'client-left');
});

test('losing the network does not end the call by itself', async () => {
  const { s, live, advance, view } = setup();
  await live();
  s.tokenError = refusal(0);
  await advance(60);
  assert.equal(view().phase, 'live');
  s.tokenError = null;
  await advance(5);
  assert.ok(s.log.at(-1)!.startsWith('renew'));
});

test('a phone thrown out by an old token waits for a new one', async () => {
  const { s, live, advance, view } = setup();
  await live();
  s.events!.dropped();
  assert.equal(view().clientUid, null);
  await advance(3);
  assert.ok(s.log.at(-1)!.startsWith('renew'));
  assert.equal(view().phase, 'live');
  assert.ok(!s.log.includes('end:peer_left'));
});

test('a join that never answers can be tried again without ending the consultation', async () => {
  const { s, session, advance, view } = setup();
  await session.start();
  await advance(20);
  assert.equal(view().phase, 'failed');
  assert.ok(!s.log.some((x) => x.startsWith('end')));
  await session.start();
  s.events!.joined();
  assert.equal(view().phase, 'waiting');
});

test('hanging up leaves at once and tells the server once', async () => {
  const { s, live, session, view } = setup();
  await live();
  await Promise.all([session.hangUp(), session.hangUp()]);
  assert.equal(view().end, 'hung-up');
  assert.equal(s.log.filter((x) => x === 'end').length, 1);
  assert.ok(s.log.indexOf('leave') < s.log.indexOf('end'));
  assert.equal(view().finalSeconds, 65);
});

test('hanging up without a connection retries, then says it is unsure', async () => {
  const { s, live, session, view } = setup();
  await live();
  s.endError = refusal(0);
  await session.hangUp();
  assert.equal(s.log.filter((x) => x === 'end').length, 3);
  assert.match(view().message ?? '', /could not confirm/);
});

test('hanging up while the first token is on its way still closes it', async () => {
  const { s, session, view } = setup();
  const starting = session.start();
  await Promise.resolve();
  await session.hangUp();
  await starting;
  assert.equal(view().phase, 'ended');
  assert.ok(s.log.includes('end'));
  assert.ok(!s.log.some((x) => x.startsWith('join')));
});

test('a server failure on answering can be retried', async () => {
  const { s, session, view } = setup();
  s.tokenError = refusal(503);
  await session.start();
  assert.equal(view().phase, 'failed');
  s.tokenError = null;
  await session.start();
  assert.equal(view().phase, 'connecting');
});

test('after being thrown out, a client who never comes back is not billed on', async () => {
  const { s, live, advance, view } = setup();
  await live();
  s.events!.dropped();
  await advance(3);
  s.events!.joined();
  await advance(29);
  assert.equal(view().phase, 'live');
  await advance(1);
  assert.ok(s.log.includes('end:peer_left'));
  assert.equal(view().end, 'client-left');
});

test('after being thrown out, a client who is still there carries on', async () => {
  const { s, live, advance, view } = setup();
  await live();
  s.events!.dropped();
  assert.equal(view().clientDropped, true);
  await advance(3);
  s.events!.joined();
  s.events!.otherJoined(42);
  await advance(60);
  assert.equal(view().phase, 'live');
  assert.equal(view().clientDropped, false);
});

test('while the network is out nothing is ended', async () => {
  const { s, live, advance, view } = setup();
  await live();
  s.tokenError = refusal(0);
  s.events!.dropped();
  await advance(120);
  assert.equal(view().phase, 'live');
  assert.ok(!s.log.includes('end:peer_left'));
});

test('a failed start is not reported again for a client who has left', async () => {
  const { s, live, advance } = setup();
  s.mediaError = refusal(0);
  await live();
  s.events!.otherLeft(false);
  s.mediaError = null;
  await advance(9);
  assert.equal(s.log.filter((x) => x === 'media').length, 1);
  s.events!.otherJoined(42);
  await advance(1);
  assert.equal(s.log.filter((x) => x === 'media').length, 2);
});

test('an empty room that could not be closed says so', async () => {
  const { s, live, view } = setup();
  await live();
  s.endError = refusal(0);
  s.events!.otherLeft(true);
  await flush();
  assert.equal(view().end, 'client-left');
  assert.match(view().message ?? '', /could not confirm/);
});
