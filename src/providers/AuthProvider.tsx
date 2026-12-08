import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import * as auth from '@services/auth.service';
import type { AuthUser } from '@services/auth.service';
import { supabase } from '@services/supabase';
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
  signIn: (email: string, password: string) => Promise<void>;
  completeSignup: (draft: auth.SignupDraft, otp: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);
  const pushToken = useRef<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Restore a stored session on launch, so a returning lawyer is not asked for
  // a code again.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const restored = await auth.restoreSession();
      if (!cancelled) {
        setUser(restored);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Register for push once there is a session. Silent on failure — push is an
  // enhancement, not a precondition.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    registerForPush().then((token) => {
      if (!cancelled) pushToken.current = token;
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Clears the user on sign-out from anywhere and on a spent refresh token.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && mounted.current) setUser(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setUser(await auth.signIn(email, password));
  }, []);

  const completeSignup = useCallback(async (draft: auth.SignupDraft, otp: string) => {
    setUser(await auth.verifySignupOtp(draft, otp));
  }, []);

  const signOut = useCallback(async () => {
    // Unregister before the session goes: the call needs a token, and after
    // signOut there is none.
    if (pushToken.current) {
      await unregisterPush(pushToken.current);
      pushToken.current = null;
    }
    await auth.signOut();
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setUser(await auth.me());
    } catch {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, signIn, completeSignup, signOut, refresh }),
    [user, loading, signIn, completeSignup, signOut, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
