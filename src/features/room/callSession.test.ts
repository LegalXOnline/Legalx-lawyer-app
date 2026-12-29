import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { CallState, CallToken } from '../../services/models.ts';
import { createCallSession, renewAfterMs } from './callSession.ts';
import type { EngineEvents } from './callSession.ts';

const failure = (status: number, code?: string) => Object.assign(new Error(code ?? 'failed'), { status, code });
const settle = () => new Promise((r) => setImmediate(r));

function setup(over: { prepare?: string; join?: string } = {}) {
  let now = 1_000_000;
  const log: string[] = [];
  const server: { token: Partial<CallToken>; state: CallState; tokenErr: unknown[]; stateErr: unknown[]; endErr: unknown[] } = {
    token: {}, tokenErr: [], stateErr: [], endErr: [],
    state: { remainingSeconds: 900, call: { id: 'call', status: 'ringing', startedByMe: true, startedAt: null, expiresAt: null } },
  };
  let events!: EngineEvents;
  let renewals = 0;
  let stalled = false;
  const session = createCallSession({
    token: async (id) => {
      log.push(id ? 'renew' : 'token');
      if (stalled) {
        stalled = false;
        await new Promise(() => {});
      }
      const err = server.tokenErr.shift();
      if (err) throw err;
      return {
        callId: 'call', channel: 'ch', agoraAppId: 'app', uid: 1, token: `t${renewals++}`, tokenExpiresInSeconds: 180,
        status: 'ringing', startedAt: null, expiresAt: null, remainingSeconds: 900, ...server.token,
      };
    },
    state: async () => {
      log.push('state');
      const err = server.stateErr.shift();
      if (err) throw err;
      return server.state;
    },
    end: async (id) => {
      log.push(`end ${id}`);
      const err = server.endErr.shift();
      if (err) throw err;
    },
    engine: {
      prepare: async () => over.prepare ?? null,
      join: (_call, e) => {
        log.push('join');
        events = e;
        return over.join ?? null;
      },
      renew: (t) => log.push(`set ${t}`),
      leave: () => log.push('leave'),
    },
    now: () => now,
  });
  return {
    stall: () => {
      stalled = true;
    },
    session, log, server, events: () => events,
    view: () => session.getSnapshot(),
    async pass(seconds: number) {
      now += seconds * 1000;
      session.tick();
      await settle();
    },
  };
}
const activeState = (remainingSeconds: number): CallState => ({
  remainingSeconds,
  call: { id: 'call', status: 'active', startedByMe: true, startedAt: 'x', expiresAt: 'y' },
});

/** A call both sides are in, with the given free time left. */
async function connected(remainingSeconds = 900) {
  const t = setup();
  await t.session.start();
  t.server.state = activeState(remainingSeconds);
  t.server.token = { status: 'active', remainingSeconds };
  t.events().joined();
  t.events().otherJoined();
  await settle();
  t.log.length = 0;
  return t;
}

test('a token is renewed a minute early, or halfway when it is short', () => {
  assert.equal(renewAfterMs(180), 120_000);
  assert.equal(renewAfterMs(90), 45_000);
  assert.equal(renewAfterMs(4), 10_000);
});

test('without a microphone the client is never rung', async () => {
  const t = setup({ prepare: 'Microphone access is needed' });
  await t.session.start();
  assert.equal(t.view().end, 'error');
  assert.equal(t.view().message, 'Microphone access is needed');
  assert.deepEqual(t.log, ['leave']);
});

test('ringing polls every 3 seconds and ends unanswered when the call is gone', async () => {
  const t = setup();
  await t.session.start();
  t.events().joined();
  assert.equal(t.view().phase, 'ringing');
  await t.pass(3);
  assert.equal(t.view().phase, 'ringing');
  t.server.state = { remainingSeconds: 900, call: null };
  await t.pass(3);
  assert.equal(t.view().end, 'no-answer');
  assert.deepEqual(t.log.slice(-2), ['leave', 'end call']);
});

test('the countdown starts only when the server says the call is active', async () => {
  const t = setup();
  await t.session.start();
  t.events().joined();
  await t.pass(2);
  assert.equal(t.view().remainingSeconds, 900);
  t.server.state = activeState(895);
  t.events().otherJoined();
  await settle();
  assert.equal(t.view().phase, 'active');
  await t.pass(5);
  assert.equal(t.view().remainingSeconds, 890);
});

test('the call ends at the free limit, even with the server out of reach', async () => {
  const t = await connected(12);
  t.server.stateErr = Array.from({ length: 9 }, () => failure(0));
  t.server.tokenErr = Array.from({ length: 9 }, () => failure(0));
  await t.pass(11);
  assert.equal(t.view().phase, 'active');
  await t.pass(1);
  assert.equal(t.view().end, 'limit');
  assert.ok(t.log.includes('leave') && t.log.includes('end call'));
});

test('the token is renewed with the call id and given to Agora', async () => {
  const t = await connected();
  await t.pass(119);
  assert.ok(!t.log.includes('renew'));
  await t.pass(1);
  assert.ok(t.log.includes('renew'));
  assert.ok(t.log.some((l) => l.startsWith('set t')));
});

test('Agora warning about its token renews at once, and only once at a time', async () => {
  const t = await connected();
  await t.pass(20);
  t.events().tokenExpiring();
  t.events().tokenExpiring();
  await settle();
  // Near the free limit Agora warns about the new token straight away.
  t.events().tokenExpiring();
  await settle();
  assert.equal(t.log.filter((l) => l === 'renew').length, 1);
  await t.pass(10);
  assert.equal(t.log.filter((l) => l === 'renew').length, 2);
});

test('a renewal that never gets an answer does not block the next one', async () => {
  const t = await connected();
  t.stall();
  await t.pass(120);
  await t.pass(29);
  assert.equal(t.log.filter((l) => l === 'renew').length, 1);
  await t.pass(1);
  assert.equal(t.log.filter((l) => l === 'renew').length, 2);
  assert.ok(t.log.some((l) => l.startsWith('set t')));
});

test('a lost renewal is tried again; a refused one ends the call', async () => {
  const t = await connected();
  t.server.tokenErr = [failure(0), failure(429)];
  await t.pass(120);
  assert.equal(t.view().phase, 'active');
  await t.pass(10);
  assert.equal(t.view().phase, 'active');
  t.server.tokenErr = [failure(409, 'CALL_ENDED')];
  await t.pass(10);
  assert.equal(t.view().end, 'ended');
});

test('running out of free minutes is told apart from other refusals', async () => {
  const t = setup();
  t.server.tokenErr = [failure(409, 'FREE_MINUTES_USED')];
  await t.session.start();
  assert.equal(t.view().end, 'limit');
  const closed = await connected();
  closed.server.tokenErr = [failure(403, 'NOT_PARTICIPANT')];
  await closed.pass(120);
  assert.equal(closed.view().end, 'closed');
});

test('hanging up while the call is still being set up stops the ringing', async () => {
  const t = setup();
  const starting = t.session.start();
  await Promise.resolve();
  t.session.hangUp();
  await starting;
  await settle();
  assert.equal(t.view().end, 'hung-up');
  assert.ok(!t.log.includes('join'));
  if (t.log.includes('token')) assert.ok(t.log.includes('end call'));
});

test('the server is told once, and again only if it could not be reached', async () => {
  const t = await connected();
  t.server.endErr = [failure(0), failure(503)];
  t.session.hangUp();
  t.session.hangUp();
  await settle();
  assert.equal(t.log.filter((l) => l === 'end call').length, 3);
  assert.equal(t.log.filter((l) => l === 'leave').length, 1);
});

test('a client who drops gets time to come back; one who hangs up does not', async () => {
  const t = await connected();
  t.events().otherLeft(false);
  await t.pass(30);
  assert.equal(t.view().phase, 'active');
  assert.equal(t.view().waitingForOther, true);
  t.events().otherJoined();
  await t.pass(30);
  assert.equal(t.view().phase, 'active');
  assert.equal(t.view().waitingForOther, false);
  t.events().otherLeft(true);
  await t.pass(3);
  assert.equal(t.view().end, 'ended');
});

test('never reaching the channel is reported, not waited on forever', async () => {
  const t = setup();
  await t.session.start();
  await t.pass(20);
  assert.equal(t.view().end, 'error');
});

test('a join refused at once leaves and tells the server', async () => {
  const t = setup({ join: 'Could not join' });
  await t.session.start();
  await settle();
  assert.equal(t.view().message, 'Could not join');
  assert.ok(t.log.includes('end call'));
});

test('a call replaced by another one is over', async () => {
  const t = await connected();
  t.server.state = { remainingSeconds: 5, call: { ...activeState(5).call!, id: 'other' } };
  await t.pass(15);
  assert.equal(t.view().end, 'ended');
});
