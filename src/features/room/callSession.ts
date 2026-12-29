/**
 * One voice call on an order, from the first token to the hang-up.
 *
 * Free of React and Agora so its timing can be tested. It has no timers of its
 * own: `tick` is called by the screen every second AND by Agora's own stats
 * event, because Android stops JavaScript timers while the app is in the
 * background, and a renewal missed there ends the call.
 */
import type { CallState, CallToken } from '../../services/models';
import { codeOf, messageOf, statusOf } from '../../shared/errors.ts';

export type CallEnd = 'hung-up' | 'ended' | 'no-answer' | 'limit' | 'closed' | 'error';

export interface CallSnapshot {
  phase: 'idle' | 'connecting' | 'ringing' | 'active' | 'ended';
  /** Free time left: counting down once active. Null until the server has said. */
  remainingSeconds: number | null;
  /** The other side dropped out and may come back. */
  waitingForOther: boolean;
  end: CallEnd | null;
  message: string | null;
}

export interface EngineEvents {
  joined: () => void;
  otherJoined: () => void;
  otherLeft: (hungUp: boolean) => void;
  tokenExpiring: () => void;
  failed: (message: string) => void;
  tick: () => void;
}

export interface VoiceEngine {
  /** Microphone permission and the native module. A message when it cannot run. */
  prepare: () => Promise<string | null>;
  /** A message when the join is refused at once. */
  join: (call: CallToken, events: EngineEvents) => string | null;
  renew: (token: string) => void;
  leave: () => void;
}

export interface CallDeps {
  token: (callId?: string) => Promise<CallToken>;
  state: () => Promise<CallState>;
  end: (callId: string) => Promise<unknown>;
  engine: VoiceEngine;
  now: () => number;
}

export type CallSession = ReturnType<typeof createCallSession>;

const JOIN_TIMEOUT_MS = 20_000;
const RETRY_MS = 10_000;
const POLL_RINGING_MS = 3_000;
const POLL_ACTIVE_MS = 15_000;
/** After a hang-up seen by Agora, the server normally confirms within a poll. */
const LEFT_GRACE_MS = 3_000;
/** A dropped connection gets longer: they may be in a lift. */
const DROPPED_GRACE_MS = 45_000;
const END_ATTEMPTS = 3;
/** How long a request may go unanswered before another is tried. */
const STALLED_MS = 30_000;

/** About a minute before it runs out, or halfway for a short one. */
export function renewAfterMs(lifetimeSeconds: number): number {
  return (lifetimeSeconds > 120 ? lifetimeSeconds - 60 : Math.max(10, lifetimeSeconds / 2)) * 1000;
}

export function createCallSession(deps: CallDeps) {
  let snapshot: CallSnapshot = {
    phase: 'idle',
    remainingSeconds: null,
    waitingForOther: false,
    end: null,
    message: null,
  };
  const listeners = new Set<() => void>();

  let callId: string | null = null;
  // Local clock times. The server sends seconds left, so a phone whose clock is
  // wrong still counts down correctly.
  let limitAt: number | null = null;
  let renewAt = Infinity;
  let pollAt = Infinity;
  let joinBy = Infinity;
  let otherGoneBy = Infinity;
  let renewedAt = -Infinity;
  // In-flight marks with an expiry: in the background a stalled request may
  // never time out, and must not block every renewal after it.
  let renewBusyUntil = 0;
  let pollBusyUntil = 0;

  const over = () => snapshot.phase === 'ended';

  function set(change: Partial<CallSnapshot>) {
    const next = { ...snapshot, ...change };
    if ((Object.keys(next) as (keyof CallSnapshot)[]).every((k) => next[k] === snapshot[k])) return;
    snapshot = next;
    listeners.forEach((l) => l());
  }

  async function endOnServer(id: string) {
    for (let i = 0; i < END_ATTEMPTS; i += 1) {
      try {
        await deps.end(id);
        return;
      } catch (err) {
        // Anything the server actually answered will not change by asking again.
        // If it never hears, the missed renewal ends the call there.
        const status = statusOf(err);
        if (status !== 0 && status < 500) return;
      }
    }
  }

  function finish(end: CallEnd, message: string | null = null) {
    if (over()) return;
    set({ phase: 'ended', end, message, waitingForOther: false });
    deps.engine.leave();
    if (callId) void endOnServer(callId);
  }

  function applyTiming(status: 'ringing' | 'active', remainingSeconds: number) {
    limitAt = status === 'active' ? deps.now() + remainingSeconds * 1000 : null;
    set({ phase: status, remainingSeconds });
  }

  function applyToken(call: CallToken) {
    renewedAt = deps.now();
    renewAt = renewedAt + renewAfterMs(call.tokenExpiresInSeconds);
    applyTiming(call.status, call.remainingSeconds);
  }

  /** A refusal ends the call; a lost request or a busy server does not. */
  function refused(err: unknown): boolean {
    const code = codeOf(err);
    const status = statusOf(err);
    if (code === 'FREE_MINUTES_USED') finish('limit');
    else if (code === 'CALL_ENDED') finish('ended');
    else if (status === 401 || status === 403 || status === 404 || status === 409) finish('closed', messageOf(err));
    else return false;
    return true;
  }

  async function renew() {
    if (!callId || deps.now() < renewBusyUntil) return;
    renewBusyUntil = deps.now() + STALLED_MS;
    try {
      const call = await deps.token(callId);
      if (over()) return;
      applyToken(call);
      deps.engine.renew(call.token);
    } catch (err) {
      if (!over() && !refused(err)) renewAt = deps.now() + RETRY_MS;
    } finally {
      renewBusyUntil = 0;
    }
  }

  async function poll() {
    if (!callId || deps.now() < pollBusyUntil) return;
    pollBusyUntil = deps.now() + STALLED_MS;
    try {
      const { call, remainingSeconds } = await deps.state();
      if (over()) return;
      if (!call) finish(snapshot.phase === 'ringing' ? 'no-answer' : 'ended');
      else if (call.id !== callId) finish('ended');
      else {
        applyTiming(call.status, remainingSeconds);
        pollAt = deps.now() + (call.status === 'ringing' ? POLL_RINGING_MS : POLL_ACTIVE_MS);
      }
    } catch (err) {
      if (!over() && !refused(err)) pollAt = deps.now() + RETRY_MS;
    } finally {
      pollBusyUntil = 0;
    }
  }

  function tick() {
    if (over() || !callId) return;
    const now = deps.now();
    if (limitAt !== null) {
      if (now >= limitAt) return finish('limit');
      set({ remainingSeconds: Math.ceil((limitAt - now) / 1000) });
    }
    if (now >= joinBy) return finish('error', 'Could not reach the call service. Check your connection and try again.');
    if (now >= otherGoneBy) return finish('ended');
    if (now >= renewAt) void renew();
    if (now >= pollAt) void poll();
  }

  const events: EngineEvents = {
    joined: () => {
      joinBy = Infinity;
    },
    otherJoined: () => {
      otherGoneBy = Infinity;
      set({ waitingForOther: false });
      // The free clock has just started on the server: ask how long is left.
      pollAt = 0;
      tick();
    },
    otherLeft: (hungUp) => {
      if (over()) return;
      otherGoneBy = deps.now() + (hungUp ? LEFT_GRACE_MS : DROPPED_GRACE_MS);
      set({ waitingForOther: true });
      pollAt = 0;
      tick();
    },
    tokenExpiring: () => {
      // Near the free limit every new token is short too, and Agora warns about
      // each one at once: without this gap that would be an endless loop.
      renewAt = Math.min(renewAt, renewedAt + RETRY_MS);
      tick();
    },
    failed: (message) => finish('error', message),
    tick,
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Calls the client, or answers: the server knows which. */
    start: async (): Promise<void> => {
      if (snapshot.phase !== 'idle') return;
      set({ phase: 'connecting' });
      try {
        // Asked first: ringing someone and then being refused the microphone
        // would leave them answering to silence.
        const problem = await deps.engine.prepare();
        if (over()) return;
        if (problem) return finish('error', problem);

        const call = await deps.token();
        if (over()) {
          // Hung up while the request was out: the client's phone is ringing.
          void endOnServer(call.callId);
          return;
        }
        callId = call.callId;
        joinBy = deps.now() + JOIN_TIMEOUT_MS;
        pollAt = deps.now() + POLL_RINGING_MS;
        applyToken(call);
        const rejected = deps.engine.join(call, events);
        if (rejected) finish('error', rejected);
      } catch (err) {
        if (over()) return;
        if (codeOf(err) === 'FREE_MINUTES_USED') finish('limit');
        else finish('error', messageOf(err));
      }
    },
    tick,
    hangUp: () => finish('hung-up'),
  };
}
