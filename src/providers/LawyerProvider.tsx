import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import { createPresence } from '@features/availability/presence';
import type { PresenceSnapshot } from '@features/availability/presence';
import { onCallTick } from '@features/calls/callEngine';
import { getLawyerMe, heartbeat, setOnlineStatus } from '@services/lawyer.service';
import type { LawyerMe } from '@services/lawyer.service';
import { useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import type { LoadError } from '@shared/resource';
import { useAuth } from './AuthProvider';

/**
 * The advocate's own record, and whether clients can reach them. The rules of
 * the switch and its heartbeat are in features/availability/presence.ts.
 */
interface LawyerState {
  me: LawyerMe | null;
  error: LoadError | null;
  verified: boolean;
  presence: PresenceSnapshot;
  setOnline: (online: boolean) => void;
  dismissPresenceMessage: () => void;
  refresh: () => Promise<void>;
}

const Ctx = createContext<LawyerState | null>(null);

const isActive = () => AppState.currentState === 'active';

export function LawyerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const lawyerId = user?.role === 'lawyer' ? user.id : null;

  // New stores for each account, as in WorkProvider.
  const stores = useMemo(
    () => ({
      owner: lawyerId,
      me: createResource(getLawyerMe),
      presence: createPresence({
        setStatus: setOnlineStatus,
        beat: heartbeat,
        now: Date.now,
        isActive,
        setTimer: (run, ms) => setTimeout(run, ms),
        clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
      }),
    }),
    [lawyerId],
  );
  const { me, presence } = stores;

  const refresh = useCallback(async () => {
    if (!stores.owner) return;
    const asked = stores.presence.revision();
    await stores.me.load();
    const { data, error } = stores.me.getSnapshot();
    if (data && !error) stores.presence.seed(data.is_online, asked);
  }, [stores]);

  useEffect(() => {
    if (!stores.owner) return;
    void refresh();
    const state = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return stores.presence.rest();
      stores.presence.wake();
      void refresh();
    });
    // During a call the app may be in the background, where timers stop.
    const stopTicks = onCallTick(stores.presence.tick);
    return () => {
      state.remove();
      stopTicks();
      stores.presence.stop();
    };
  }, [stores, refresh]);

  const { data, error } = useResource(me);
  const presenceView = useSyncExternalStore(presence.subscribe, presence.getSnapshot, presence.getSnapshot);

  const value = useMemo(
    () => ({
      me: data,
      error,
      verified: data?.verification_status === 'verified',
      presence: presenceView,
      setOnline: (online: boolean) => void presence.toggle(online),
      dismissPresenceMessage: presence.dismiss,
      refresh,
    }),
    [data, error, presenceView, presence, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLawyer(): LawyerState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useLawyer must be used inside LawyerProvider');
  return ctx;
}
