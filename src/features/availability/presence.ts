/**
 * Whether clients can reach the lawyer: the switch, and the heartbeat behind it.
 *
 * Going online is a lease (legalX-backend/docs/PRESENCE.md). The server forgets
 * a lawyer it has not heard from for about 90 seconds, so while the switch is on
 * this renews it, at the pace the server asks for. Free of React Native so the
 * timing can be tested.
 */
import { mayHaveLanded, messageOf, statusOf } from '../../shared/errors.ts';

export interface PresenceSnapshot {
  /** What the switch shows. */
  online: boolean;
  /** False until the server has said, so the switch does not claim "offline". */
  known: boolean;
  saving: boolean;
  /** Renewals are failing, so clients may be seeing "offline". */
  unsteady: boolean;
  message: string | null;
}

export interface PresenceDeps {
  setStatus: (isOnline: boolean) => Promise<{ heartbeatIntervalMs?: number } | null>;
  beat: () => Promise<{ renewed?: boolean; heartbeatIntervalMs?: number } | null>;
  now: () => number;
  /** The app is in front. Android stops timers behind it, so none are set there. */
  isActive: () => boolean;
  setTimer: (run: () => void, ms: number) => unknown;
  clearTimer: (timer: unknown) => void;
}

export type Presence = ReturnType<typeof createPresence>;

const DEFAULT_BEAT_MS = 30_000;
/** Three tries fit inside the lease after a beat is missed. */
const RETRY_MS = 10_000;
/** One missed beat is a blip; two in a row are worth telling the lawyer. */
const UNSTEADY_AFTER = 2;
/** In the background a stalled request may never time out. */
const STALLED_MS = 30_000;

export function createPresence(deps: PresenceDeps) {
  let snapshot: PresenceSnapshot = { online: false, known: false, saving: false, unsteady: false, message: null };
  const listeners = new Set<() => void>();
  let beatMs = DEFAULT_BEAT_MS;
  let nextBeatAt = Infinity;
  let busyUntil = 0;
  let failures = 0;
  let timer: unknown = null;
  let stopped = false;
  // Counts every change of the switch, so an answer to an older question is
  // not allowed to move it.
  let revision = 0;

  function set(change: Partial<PresenceSnapshot>) {
    const next = { ...snapshot, ...change };
    if ((Object.keys(next) as (keyof PresenceSnapshot)[]).every((k) => next[k] === snapshot[k])) return;
    snapshot = next;
    listeners.forEach((l) => l());
  }

  function schedule(ms: number) {
    nextBeatAt = deps.now() + ms;
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
    if (!stopped && deps.isActive()) timer = deps.setTimer(() => void beat(), ms);
  }

  function halt() {
    nextBeatAt = Infinity;
    failures = 0;
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
  }

  function keepInterval(ms: number | undefined) {
    if (typeof ms === 'number' && ms >= 5_000) beatMs = ms;
  }

  async function beat(): Promise<void> {
    if (stopped || !snapshot.online || snapshot.saving || deps.now() < busyUntil) return;
    const asked = revision;
    busyUntil = deps.now() + STALLED_MS;
    try {
      const res = await deps.beat();
      if (stopped || asked !== revision) return;
      if (res?.renewed === false) {
        revision += 1;
        halt();
        set({ online: false, unsteady: false, message: 'You are offline now. Switch on again to take consultations.' });
        return;
      }
      keepInterval(res?.heartbeatIntervalMs);
      failures = 0;
      set({ unsteady: false });
      schedule(beatMs);
    } catch {
      if (stopped || asked !== revision) return;
      failures += 1;
      set({ unsteady: failures >= UNSTEADY_AFTER });
      schedule(RETRY_MS);
    } finally {
      busyUntil = 0;
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Take this before asking the server, and hand it back to `seed`. */
    revision: () => revision,

    /** The lawyer's own choice as the server has it, not whether the lease is live. */
    seed: (online: boolean, asked: number) => {
      if (stopped || asked !== revision || snapshot.saving) return;
      const started = online && !snapshot.online;
      set({ online, known: true });
      if (started) void beat();
      if (!online) halt();
    },

    toggle: async (next: boolean): Promise<void> => {
      if (stopped || snapshot.saving || next === snapshot.online) return;
      const before = snapshot.online;
      revision += 1;
      halt();
      set({ online: next, known: true, saving: true, unsteady: false, message: null });
      try {
        const res = await deps.setStatus(next);
        if (stopped) return;
        keepInterval(res?.heartbeatIntervalMs);
        set({ saving: false });
        if (next) schedule(beatMs);
      } catch (err) {
        if (stopped) return;
        const lost = statusOf(err) === 0;
        set({
          online: before,
          saving: false,
          message: next
            ? lost
              ? 'You are still offline. Check your connection and try again.'
              : messageOf(err)
            : 'Could not switch you off, so clients may still reach you. Please try again.',
        });
        // It may have worked although the answer was lost: the next beat tells.
        if (before) {
          if (mayHaveLanded(err)) void beat();
          else schedule(beatMs);
        }
      }
    },

    /** The app came to the front: the lease may be close to lapsing. */
    wake: () => {
      if (snapshot.online) void beat();
    },
    /** The app left the front. */
    rest: () => {
      if (timer !== null) deps.clearTimer(timer);
      timer = null;
    },
    /** Called by a running call, whose native events still arrive in the background. */
    tick: () => {
      if (deps.now() >= nextBeatAt) void beat();
    },
    dismiss: () => set({ message: null }),
    stop: () => {
      stopped = true;
      halt();
    },
  };
}
