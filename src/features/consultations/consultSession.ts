/**
 * One voice or video consultation, from the first token to the hang-up. It
 * follows the website's room (components/consultation/VideoRoom.tsx).
 *
 * Free of React and Agora so its timing can be tested. It has no timers of its
 * own: `tick` is called by the screen every second AND by Agora's own stats
 * event, because Android stops JavaScript timers while the app is in the
 * background, and a renewal missed there ends the call.
 */
import type { ConsultToken, EndResult } from '../../services/consultations.service';
import { codeOf, detailOf, messageOf, statusOf } from '../../shared/errors.ts';

export type ConsultEnd = 'hung-up' | 'ended' | 'client-left' | 'out-of-time' | 'closed';

export interface ConsultSnapshot {
  /** `failed` can be tried again; the consultation itself is still open. */
  phase: 'idle' | 'connecting' | 'waiting' | 'live' | 'failed' | 'ended';
  clientName: string | null;
  /** The client's place in the channel, for their video. Null while they are out. */
  clientUid: number | null;
  /** Their camera is on. */
  clientVideo: boolean;
  /** Billed time so far. Null until the server has started the clock. */
  elapsedSeconds: number | null;
  /** Paid time left. Null until the clock runs. */
  remainingSeconds: number | null;
  /** The client dropped out and may come back. */
  clientDropped: boolean;
  /** The paid time is used up, and the client has a moment to add more. */
  outOfTime: boolean;
  end: ConsultEnd | null;
  message: string | null;
  /** What the server billed. Null while unknown. */
  finalSeconds: number | null;
}

export interface ConsultEngineEvents {
  joined: () => void;
  otherJoined: (uid: number) => void;
  otherLeft: (hungUp: boolean) => void;
  otherVideo: (on: boolean) => void;
  tokenExpiring: () => void;
  /** This phone is out of the channel until a new token arrives. */
  dropped: () => void;
  failed: (message: string) => void;
  tick: () => void;
}

export interface ConsultEngine {
  /** Permissions and the native module. A message when it cannot run. */
  prepare: () => Promise<string | null>;
  /** A message when the join is refused at once. */
  join: (seat: { agoraAppId: string; channel: string; uid: number; token: string }, events: ConsultEngineEvents) => string | null;
  renew: (token: string) => void;
  leave: () => void;
}

export interface ConsultDeps {
  token: () => Promise<ConsultToken>;
  mediaConnected: () => Promise<{ startedAt: string | null }>;
  end: (reason?: 'peer_left') => Promise<EndResult>;
  engine: ConsultEngine;
  now: () => number;
}

export type ConsultSession = ReturnType<typeof createConsultSession>;

const JOIN_TIMEOUT_MS = 20_000;
const REFRESH_MS = 20_000;
/** Close to the end a top-up has to be picked up quickly. */
const REFRESH_LOW_MS = 5_000;
export const LOW_SECONDS = 120;
/** A dropped connection may come back; a hang-up does not. */
const DROPPED_GRACE_MS = 10_000;
/** After a top-up or a reopened call the client should be straight back. */
const EMPTY_ROOM_MS = 30_000;
const MEDIA_RETRY_MS = 3_000;
const END_ATTEMPTS = 3;
const STALLED_MS = 30_000;
const MIN_REFRESH_GAP_MS = 3_000;
const UNSURE_CLOSED = 'We could not confirm that it was closed. Look under Consultations when you are back online.';

/** A minute before the token runs out, or halfway for a short one. */
export function renewDelayMs(ttlSeconds: number): number {
  return Math.max(5, ttlSeconds > 90 ? ttlSeconds - 60 : ttlSeconds / 2) * 1000;
}

/**
 * Seconds since the clock started. The phone's own clock may be wrong, so the
 * answer is held to what the server's figures allow: minutes held, less seconds
 * left. Those are whole minutes, so they are right to within one.
 */
export function elapsedSeconds(
  startedAt: string,
  now: number,
  heldMinutes: number | null,
  secondsRemaining: number | null,
): number {
  const byPhone = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000)) || 0;
  if (!heldMinutes || secondsRemaining === null || secondsRemaining <= 0) return byPhone;
  const least = Math.max(0, heldMinutes * 60 - secondsRemaining);
  return Math.min(least + 59, Math.max(least, byPhone));
}

export function createConsultSession(deps: ConsultDeps) {
  let snapshot: ConsultSnapshot = {
    phase: 'idle',
    clientName: null,
    clientUid: null,
    clientVideo: false,
    elapsedSeconds: null,
    remainingSeconds: null,
    clientDropped: false,
    outOfTime: false,
    end: null,
    message: null,
    finalSeconds: null,
  };
  const listeners = new Set<() => void>();

  let inChannel = false;
  // Counts attempts, so an answer to an abandoned one is ignored.
  let attempt = 0;
  let clockAt: { at: number; elapsed: number; remaining: number | null } | null = null;
  let refreshAt = Infinity;
  let refreshedAt = -Infinity;
  let refreshBusyUntil = 0;
  let joinBy = Infinity;
  let goneBy = Infinity;
  let emptyBy = Infinity;
  let reportAt = Infinity;
  let reportBusyUntil = 0;
  let closing = false;
  // Out of the channel, and back in with the next token.
  let rejoining = false;

  const running = () => ['connecting', 'waiting', 'live'].includes(snapshot.phase);

  function set(change: Partial<ConsultSnapshot>) {
    const next = { ...snapshot, ...change };
    if ((Object.keys(next) as (keyof ConsultSnapshot)[]).every((k) => next[k] === snapshot[k])) return;
    snapshot = next;
    listeners.forEach((l) => l());
  }

  function quiet() {
    refreshAt = joinBy = goneBy = emptyBy = reportAt = Infinity;
    refreshBusyUntil = reportBusyUntil = 0;
    inChannel = rejoining = false;
  }

  /** Null when the server could not be told. */
  async function endOnServer(reason?: 'peer_left'): Promise<EndResult | null> {
    for (let i = 0; i < END_ATTEMPTS; i += 1) {
      try {
        return await deps.end(reason);
      } catch (err) {
        const status = statusOf(err);
        // Already over, as far as the server is concerned.
        if (status === 400 || status === 404) return {};
        if (status !== 0 && status < 500) return null;
      }
    }
    return null;
  }

  function finish(end: ConsultEnd, message: string | null = null, finalSeconds: number | null = null) {
    if (snapshot.phase === 'ended') return;
    attempt += 1;
    quiet();
    set({ phase: 'ended', end, message, finalSeconds, clientUid: null, clientDropped: false, outOfTime: false });
    deps.engine.leave();
  }

  /** Something on this phone went wrong. The client is still waiting. */
  function fail(message: string) {
    if (!running()) return;
    attempt += 1;
    quiet();
    clockAt = null;
    set({ phase: 'failed', message, clientUid: null, clientDropped: false, outOfTime: false });
    deps.engine.leave();
  }

  /** The room emptied by itself. The server may keep it open for a top-up. */
  async function endEmptyRoom() {
    if (closing || !running()) return;
    closing = true;
    goneBy = emptyBy = Infinity;
    const res = await endOnServer('peer_left');
    closing = false;
    if (!running()) return;
    if (res?.stillOpen) {
      set({ outOfTime: true, clientDropped: false });
      refreshAt = deps.now();
      tick();
      return;
    }
    finish('client-left', res ? null : UNSURE_CLOSED, res?.durationSeconds ?? null);
  }

  function readClock(s: ConsultToken) {
    const now = deps.now();
    clockAt = s.startedAt
      ? { at: now, elapsed: elapsedSeconds(s.startedAt, now, s.heldMinutes, s.secondsRemaining), remaining: s.secondsRemaining }
      : null;
    showClock();
  }

  function showClock() {
    if (!clockAt) return;
    const passed = Math.floor((deps.now() - clockAt.at) / 1000);
    set({
      // The clock stands still once there is no paid time to count.
      elapsedSeconds: clockAt.elapsed + (clockAt.remaining === null ? passed : Math.min(passed, clockAt.remaining)),
      remainingSeconds: clockAt.remaining === null ? null : Math.max(0, clockAt.remaining - passed),
    });
  }

  function applyToken(s: ConsultToken) {
    const now = deps.now();
    set({ clientName: s.counterpartName ?? snapshot.clientName });
    readClock(s);
    const left = s.startedAt ? s.secondsRemaining : null;
    refreshAt = now + Math.min(
      left !== null && left <= LOW_SECONDS ? REFRESH_LOW_MS : REFRESH_MS,
      s.tokenTtlSeconds ? renewDelayMs(s.tokenTtlSeconds) : Infinity,
    );
    if (snapshot.outOfTime) {
      set({ outOfTime: false });
      if (snapshot.clientUid === null) emptyBy = now + EMPTY_ROOM_MS;
    }
    if (inChannel) {
      if (rejoining) {
        rejoining = false;
        joinBy = now + JOIN_TIMEOUT_MS;
        // Whoever left while this phone was out is never announced. Without this
        // the client would go on paying for an empty room.
        if (s.startedAt) emptyBy = now + EMPTY_ROOM_MS;
      }
      deps.engine.renew(s.token);
      return;
    }
    inChannel = true;
    joinBy = now + JOIN_TIMEOUT_MS;
    // Reopened while it was running: nobody will announce that the client left.
    if (s.startedAt) emptyBy = now + EMPTY_ROOM_MS;
    const rejected = deps.engine.join({ agoraAppId: s.agoraAppId, channel: s.channelName, uid: s.uid, token: s.token }, events);
    if (rejected) fail(rejected);
  }

  async function refresh() {
    if (!running() || closing || deps.now() < refreshBusyUntil) return;
    const mine = attempt;
    refreshBusyUntil = deps.now() + STALLED_MS;
    refreshedAt = deps.now();
    try {
      const s = await deps.token();
      if (mine === attempt) applyToken(s);
    } catch (err) {
      if (mine !== attempt) return;
      const status = statusOf(err);
      if (codeOf(err) === 'BALANCE_EXHAUSTED') {
        if (detailOf(err, 'closed') === true) return finish('out-of-time', null, snapshot.elapsedSeconds);
        set({ outOfTime: true, clientDropped: false, remainingSeconds: 0 });
        goneBy = emptyBy = Infinity;
        refreshAt = deps.now() + REFRESH_LOW_MS;
      } else if (status === 400) finish('ended', null, snapshot.elapsedSeconds);
      else if ([401, 402, 403, 404, 409].includes(status)) finish('closed', messageOf(err));
      // Before the first token there is nothing on screen to keep: say so.
      else if (!inChannel && !snapshot.outOfTime) fail(messageOf(err));
      else refreshAt = deps.now() + REFRESH_LOW_MS;
    } finally {
      if (mine === attempt) refreshBusyUntil = 0;
    }
  }

  /** The clock starts here, and nowhere else, so this is repeated until it lands. */
  async function reportMedia() {
    if (deps.now() < reportBusyUntil) return;
    const mine = attempt;
    reportBusyUntil = deps.now() + STALLED_MS;
    reportAt = Infinity;
    try {
      await deps.mediaConnected();
      if (mine !== attempt) return;
      refreshAt = deps.now();
    } catch (err) {
      if (mine !== attempt) return;
      const status = statusOf(err);
      if (status === 0 || status === 429 || status >= 500) {
        // Not for a client who has left meanwhile: it would start their bill.
        if (snapshot.clientUid !== null) reportAt = deps.now() + MEDIA_RETRY_MS;
      }
      else refreshAt = deps.now();
    } finally {
      if (mine === attempt) reportBusyUntil = 0;
    }
    if (mine === attempt) tick();
  }

  function tick() {
    if (!running()) return;
    const now = deps.now();
    showClock();
    if (now >= joinBy) return fail('Could not reach the call service. Check your connection and try again.');
    if (now >= goneBy || now >= emptyBy) return void endEmptyRoom();
    if (now >= reportAt) void reportMedia();
    if (now >= refreshAt) void refresh();
  }

  const events: ConsultEngineEvents = {
    joined: () => {
      if (!running()) return;
      joinBy = Infinity;
      if (snapshot.phase === 'connecting') set({ phase: 'waiting' });
    },
    otherJoined: (uid) => {
      if (!running()) return;
      goneBy = emptyBy = joinBy = Infinity;
      set({ phase: 'live', clientUid: uid, clientDropped: false });
      if (!clockAt) reportAt = 0;
      tick();
    },
    otherLeft: (hungUp) => {
      if (!running()) return;
      reportAt = Infinity;
      set({ clientUid: null, clientVideo: false, clientDropped: !snapshot.outOfTime });
      if (snapshot.outOfTime) return;
      goneBy = deps.now() + (hungUp ? 0 : DROPPED_GRACE_MS);
      tick();
    },
    otherVideo: (on) => {
      if (running()) set({ clientVideo: on });
    },
    tokenExpiring: () => {
      // Near the end every new token is short too, and Agora warns about each
      // one at once: without a gap that would be an endless loop.
      refreshAt = Math.min(refreshAt, refreshedAt + MIN_REFRESH_GAP_MS);
      tick();
    },
    dropped: () => {
      if (!running()) return;
      rejoining = true;
      reportAt = goneBy = emptyBy = Infinity;
      set({ clientUid: null, clientVideo: false, clientDropped: snapshot.phase === 'live' && !snapshot.outOfTime });
      refreshAt = Math.min(refreshAt, refreshedAt + MIN_REFRESH_GAP_MS);
      tick();
    },
    failed: fail,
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
    /** Answers, reopens, or tries again after a failure. */
    start: async (): Promise<void> => {
      if (snapshot.phase !== 'idle' && snapshot.phase !== 'failed') return;
      attempt += 1;
      const mine = attempt;
      set({ phase: 'connecting', message: null });
      // Asked first: the client is told the lawyer has joined as soon as a token
      // is fetched, and must not then sit in silence behind a permission prompt.
      const problem = await deps.engine.prepare().catch(() => 'The call service did not start on this phone.');
      if (mine !== attempt) return;
      if (problem) return fail(problem);
      await refresh();
    },
    tick,
    hangUp: async (): Promise<void> => {
      if (snapshot.phase === 'ended') return;
      const never = snapshot.phase === 'idle';
      finish('hung-up');
      if (never) return;
      const res = await endOnServer();
      set(
        res
          ? { finalSeconds: res.durationSeconds ?? null }
          : { message: UNSURE_CLOSED },
      );
    },
  };
}
