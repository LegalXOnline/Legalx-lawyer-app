/**
 * One piece of server data: its value, why the last read failed, and whether a
 * read is running. Kept free of React so the ordering rules can be tested.
 */

export interface LoadError {
  message: string;
  /** No answer arrived at all, so the screen says "offline", not "broken". */
  offline: boolean;
  status: number;
}

export interface Snapshot<T> {
  data: T | null;
  error: LoadError | null;
  loading: boolean;
}

export type Phase = 'loading' | 'offline' | 'error' | 'ready';

export interface Resource<T> {
  getSnapshot: () => Snapshot<T>;
  subscribe: (listener: () => void) => () => void;
  load: () => Promise<void>;
  /** Applies what an action returned, ahead of the re-read. */
  mutate: (change: (data: T) => T) => void;
}

export function toLoadError(err: unknown): LoadError {
  const status = (err as { status?: unknown } | null)?.status;
  return {
    message: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
    offline: status === 0,
    status: typeof status === 'number' ? status : -1,
  };
}

/** A failed read with older data stays "ready": show what we have, plus a note. */
export function phaseOf<T>(snapshot: Snapshot<T>): Phase {
  if (snapshot.data !== null) return 'ready';
  if (snapshot.error) return snapshot.error.offline ? 'offline' : 'error';
  return 'loading';
}

export function createResource<T>(fetcher: () => Promise<T>): Resource<T> {
  let snapshot: Snapshot<T> = { data: null, error: null, loading: false };
  // Every read and every local change takes a number; only the latest may write.
  let latest = 0;
  const listeners = new Set<() => void>();

  function set(next: Snapshot<T>) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load: async () => {
      const mine = ++latest;
      set({ ...snapshot, loading: true });
      try {
        const data = await fetcher();
        if (mine === latest) set({ data, error: null, loading: false });
      } catch (err) {
        if (mine === latest) set({ data: snapshot.data, error: toLoadError(err), loading: false });
      }
    },
    mutate: (change) => {
      if (snapshot.data === null) return;
      latest += 1;
      set({ data: change(snapshot.data), error: snapshot.error, loading: false });
    },
  };
}

/**
 * Lets one request through at a time. A disabled button is not enough on its
 * own: two taps can land before React has re-rendered it.
 */
export function createSubmitGate() {
  let busy = false;
  return {
    tryEnter(): boolean {
      if (busy) return false;
      busy = true;
      return true;
    },
    leave(): void {
      busy = false;
    },
  };
}
