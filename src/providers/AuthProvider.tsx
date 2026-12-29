import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import * as auth from '@services/auth.service';
import type { AuthUser } from '@services/auth.service';
import { supabase } from '@services/supabase';
import { setOnlineStatus } from '@services/lawyer.service';
import { registerForPush, unregisterPush } from '@services/push.service';

/**
 * Session + signed-in user for the lawyer app. Mirrors android-ios's provider:
 * Supabase persists and refreshes the session; the profile (and the real role)
 * come from the backend's /api/auth/me. Push registration is best-effort.
 */
interface AuthState {
  user: AuthUser | null;
  /** True until the stored session has been checked, so routes do not flash. */
  loading: boolean;
  /** A session is stored but could not be checked, and no profile is remembered. */
  unreachable: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  completeSignup: (draft: auth.SignupDraft, otp: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

/** How long the splash waits for the server before opening on the last profile. */
const RESTORE_WAIT_MS = 3_000;
/** Signing out must not hang on a sleeping server. */
const SIGN_OUT_WAIT_MS = 6_000;
const RECHECK_MS = 60_000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreachable, setUnreachable] = useState(false);
  const mounted = useRef(true);
  const pushToken = useRef<string | null>(null);
  // Counts sign-ins and sign-outs: a check begun before one must not undo it.
  const epoch = useRef(0);
  const verified = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const started = epoch.current;
    const result = await auth.restoreSession();
    if (!mounted.current) return;
    if (started === epoch.current) {
      verified.current = result.state === 'signed-in' && result.verified;
      setUser(result.state === 'signed-in' ? result.user : null);
      setUnreachable(result.state === 'unreachable');
    }
    setLoading(false);
  }, []);

  // Restore a stored session on launch, so a returning lawyer is not asked for
  // a code again. With no connection, or while the backend wakes, the app opens
  // on the last profile and the check finishes behind it.
  useEffect(() => {
    const started = epoch.current;
    let settled = false;
    void refresh().finally(() => {
      settled = true;
    });
    const timer = setTimeout(() => {
      void auth.lastProfile().then((last) => {
        if (!last || settled || !mounted.current || started !== epoch.current) return;
        setUser(last);
        setLoading(false);
      });
    }, RESTORE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [refresh]);

  // A profile opened without the server is checked again once there is a
  // connection: when the app returns, and every minute until it succeeds.
  useEffect(() => {
    if (!user && !unreachable) return;
    const recheck = () => {
      if (AppState.currentState === 'active' && !verified.current) void refresh();
    };
    const sub = AppState.addEventListener('change', recheck);
    const timer = setInterval(recheck, RECHECK_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [user, unreachable, refresh]);

  // Register for push once there is a session. Silent on failure — push is an
  // enhancement, not a precondition.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const register = async (ask: boolean) => {
      const token = await registerForPush(ask);
      if (!cancelled && token) pushToken.current = token;
    };
    void register(true);
    // It may have failed offline, or been allowed later in the phone's settings.
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active' && !pushToken.current) void register(false);
    });
    return () => {
      cancelled = true;
      state.remove();
    };
  }, [user]);

  // Clears the user on sign-out from anywhere and on a spent refresh token.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_OUT' || !mounted.current) return;
      epoch.current += 1;
      verified.current = false;
      void auth.forgetProfile();
      setUser(null);
      setUnreachable(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const signedIn = useCallback((next: AuthUser) => {
    epoch.current += 1;
    verified.current = true;
    setUnreachable(false);
    setUser(next);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => signedIn(await auth.signIn(email, password)),
    [signedIn],
  );

  const completeSignup = useCallback(
    async (draft: auth.SignupDraft, otp: string) => signedIn(await auth.verifySignupOtp(draft, otp)),
    [signedIn],
  );

  const signOut = useCallback(async () => {
    // Unregister before the session goes: the call needs a token, and after
    // signOut there is none.
    const token = pushToken.current;
    pushToken.current = null;
    // Offline too, or clients could go on calling a phone that cannot ring.
    await Promise.race([
      Promise.allSettled([setOnlineStatus(false), token ? unregisterPush(token) : null]),
      new Promise((done) => setTimeout(done, SIGN_OUT_WAIT_MS)),
    ]);
    epoch.current += 1;
    verified.current = false;
    await auth.signOut();
    setUser(null);
    setUnreachable(false);
  }, []);

  const value = useMemo(
    () => ({ user, loading, unreachable, signIn, completeSignup, signOut, refresh }),
    [user, loading, unreachable, signIn, completeSignup, signOut, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
