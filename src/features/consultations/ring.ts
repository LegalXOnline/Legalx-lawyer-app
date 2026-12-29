/**
 * The ring for a new consultation. A client waits 20 seconds, so the server is
 * asked every few seconds while the lawyer is online with the app open, and at
 * once when a push arrives or the app comes to the front.
 *
 * Free of React Native so the timing can be tested.
 */
import type { IncomingCall } from '../../services/consultations.service';

export interface RingSnapshot {
  call: IncomingCall | null;
  /** Local clock time at which it stops. */
  endsAt: number | null;
}

export interface RingDeps {
  incoming: () => Promise<IncomingCall | null>;
  decline: (consultationId: string) => Promise<unknown>;
  now: () => number;
  isActive: () => boolean;
  /** Already on a call: a second one must not take over the screen. */
  isBusy: () => boolean;
  setTimer: (run: () => void, ms: number) => unknown;
  clearTimer: (timer: unknown) => void;
}

export type Ring = ReturnType<typeof createRing>;

export const RING_MS = 20_000;
const POLL_MS = 4_000;
const MAX_POLL_MS = 30_000;
const STALLED_MS = 15_000;

/** 4 s while all is well, then 8, 16 and 30 s after failures in a row. */
export function ringDelay(failures: number): number {
  return Math.min(MAX_POLL_MS, POLL_MS * 2 ** failures);
}

/** The server's clock says when it ends; a wrong phone clock must not cut it short. */
export function ringTimeLeft(expiresAt: string, now: number): number {
  const left = Date.parse(expiresAt) - now;
  return left > 0 && left <= RING_MS ? left : RING_MS;
}

export function createRing(deps: RingDeps) {
  let snapshot: RingSnapshot = { call: null, endsAt: null };
  const listeners = new Set<() => void>();
  // Answered, declined or missed here. The server may go on listing a call for a
  // moment afterwards, and it must not ring again.
  const settled = new Set<string>();
  let listening = false;
  let stopped = false;
  let failures = 0;
  let busyUntil = 0;
  let timer: unknown = null;
  let lapse: unknown = null;

  function set(next: RingSnapshot) {
    if (next.call === snapshot.call && next.endsAt === snapshot.endsAt) return;
    snapshot = next;
    listeners.forEach((l) => l());
  }

  function clear() {
    if (lapse !== null) deps.clearTimer(lapse);
    lapse = null;
    set({ call: null, endsAt: null });
  }

  function show(call: IncomingCall) {
    if (snapshot.call?.consultationId === call.consultationId) return;
    clear();
    const left = ringTimeLeft(call.expiresAt, deps.now());
    set({ call, endsAt: deps.now() + left });
    lapse = deps.setTimer(() => {
      settled.add(call.consultationId);
      clear();
    }, left);
  }

  function schedule() {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
    if (!stopped && listening && deps.isActive()) timer = deps.setTimer(() => void check(), ringDelay(failures));
  }

  /** Asks once. Works even when not listening: a push may arrive first. */
  async function check(): Promise<void> {
    if (stopped || deps.now() < busyUntil) return;
    if (deps.isBusy()) return schedule();
    busyUntil = deps.now() + STALLED_MS;
    try {
      const call = await deps.incoming();
      if (stopped) return;
      failures = 0;
      if (!call) clear();
      else if (!settled.has(call.consultationId) && !deps.isBusy()) show(call);
    } catch {
      // A ring already on screen stays: it has its own end.
      failures += 1;
    } finally {
      busyUntil = 0;
    }
    schedule();
  }

  function take(): IncomingCall | null {
    const { call } = snapshot;
    if (!call) return null;
    settled.add(call.consultationId);
    clear();
    return call;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    check,
    /** Asks regularly from now on, or stops asking. */
    listen: (on: boolean) => {
      if (listening === on) return;
      listening = on;
      failures = 0;
      if (on) void check();
      else schedule();
    },
    /** The app left the front. The ring itself is kept: it ends on its own clock. */
    rest: () => {
      if (timer !== null) deps.clearTimer(timer);
      timer = null;
    },
    /** Stops the ring and hands over the call to open. */
    accept: take,
    decline: async (): Promise<void> => {
      const call = take();
      if (!call) return;
      for (let i = 0; i < 2; i += 1) {
        try {
          await deps.decline(call.consultationId);
          return;
        } catch {
          // The client's own 20 seconds still end it if this never arrives.
        }
      }
    },
    /** This one is being opened another way, so it need not ring. */
    settle: (consultationId: string) => {
      settled.add(consultationId);
      if (snapshot.call?.consultationId === consultationId) clear();
    },
    stop: () => {
      stopped = true;
      if (timer !== null) deps.clearTimer(timer);
      timer = null;
      clear();
    },
  };
}
