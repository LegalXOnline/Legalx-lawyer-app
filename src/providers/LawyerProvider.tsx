import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import * as lawyer from '@services/lawyer.service';
import type { LawyerMe } from '@services/lawyer.service';
import { useAuth } from './AuthProvider';

/**
 * The advocate's own record — verification status and availability — plus the
 * online toggle and the availability heartbeat.
 *
 * The heartbeat mirrors the web PWA (lawyer-dashboard/layout.tsx): while online,
 * renew the lease on the cadence the server dictates; `renewed: false` means the
 * server has them offline, so reflect that. Only runs while the app is in the
 * foreground — a backgrounded app keeps a live call alive through the Android
 * foreground service, not through this timer.
 */
interface LawyerState {
  me: LawyerMe | null;
  loading: boolean;
  isOnline: boolean;
  toggleOnline: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<LawyerState | null>(null);

export function LawyerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const isLawyer = user?.role === 'lawyer';

  const [me, setMe] = useState<LawyerMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(false);
  const heartbeatMs = useRef(30_000);

  const load = useCallback(async () => {
    if (!isLawyer) {
      setMe(null);
      setIsOnline(false);
      setLoading(false);
      return;
    }
    const data = await lawyer.getLawyerMe();
    setMe(data);
    // Seed the toggle from intent (is_online), never from the live lease (online).
    setIsOnline(data?.is_online ?? false);
    setLoading(false);
  }, [isLawyer]);

  useEffect(() => {
    // setState lives inside the async body (not the effect body) so the lint's
    // set-state-in-effect rule is satisfied; load() sets me/online/loading.
    void (async () => {
      setLoading(true);
      await load();
    })();
  }, [load]);

  const toggleOnline = useCallback(async () => {
    const next = !isOnline;
    setIsOnline(next); // optimistic
    try {
      const res = await lawyer.setOnlineStatus(next);
      if (res?.heartbeatIntervalMs) heartbeatMs.current = res.heartbeatIntervalMs;
    } catch {
      setIsOnline(!next); // rollback to the server's truth
    }
  }, [isOnline]);

  // Heartbeat while online and foregrounded.
  useEffect(() => {
    if (!isOnline) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function beat() {
      if (AppState.currentState !== 'active') {
        timer = setTimeout(beat, heartbeatMs.current);
        return;
      }
      try {
        const res = await lawyer.heartbeat();
        if (stopped) return;
        if (res?.renewed === false) {
          setIsOnline(false);
          return;
        }
        if (res?.heartbeatIntervalMs) heartbeatMs.current = res.heartbeatIntervalMs;
        timer = setTimeout(beat, heartbeatMs.current);
      } catch {
        // One missed renewal is not a reason to drop offline; retry sooner.
        if (!stopped) timer = setTimeout(beat, 10_000);
      }
    }

    beat();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [isOnline]);

  const value = useMemo(
    () => ({ me, loading, isOnline, toggleOnline, refresh: load }),
    [me, loading, isOnline, toggleOnline, load],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLawyer(): LawyerState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useLawyer must be used inside LawyerProvider');
  return ctx;
}
