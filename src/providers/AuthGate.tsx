import { useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import * as SplashScreen from 'expo-splash-screen';

import { OfflineStartScreen } from '@features/auth/OfflineStartScreen';
import { PortalNoticeScreen } from '@features/auth/PortalNoticeScreen';
import { useAuth } from './AuthProvider';

/**
 * Sends people where their session says they belong, and keeps non-lawyers out.
 *
 * Mirrors android-ios: the navigator is always rendered (returning a loading
 * view in its place leaves the router with nothing to match), so the splash
 * stays up until the stored session has been read.
 *
 * This app is lawyers only. A client or an admin who signs in sees a notice
 * telling them where their portal is — never the tab shell.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading, unreachable } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  const isLawyer = user?.role === 'lawyer';

  useEffect(() => {
    if (loading || unreachable || (user && !isLawyer)) return;
    const inAuth = segments[0] === '(auth)';

    if (!user && !inAuth) router.replace('/(auth)/login');
    else if (user && inAuth) router.replace('/(tabs)');
  }, [user, isLawyer, loading, unreachable, segments, router]);

  if (!user && unreachable) return <OfflineStartScreen />;
  if (user && !isLawyer) {
    return <PortalNoticeScreen role={user.role === 'admin' ? 'admin' : 'client'} />;
  }

  return <>{children}</>;
}
