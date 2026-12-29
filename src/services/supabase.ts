import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

import { forgetFailedRefresh } from './refreshCooldown';

/**
 * One Supabase client for the whole app.
 *
 * Only Auth is used here. Data goes through the LegalX backend, which applies
 * the business rules — suspension checks, credit, billing — that a direct table
 * read would bypass.
 */

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY. Copy .env.example to .env.local.',
  );
}

/**
 * Expo Router renders web routes in Node first, where AsyncStorage reaches for
 * a window that does not exist. Native never takes this branch.
 */
const memory = new Map<string, string>();
const storage =
  typeof window === 'undefined'
    ? {
        getItem: async (k: string) => memory.get(k) ?? null,
        setItem: async (k: string, v: string) => void memory.set(k, v),
        removeItem: async (k: string) => void memory.delete(k),
      }
    : AsyncStorage;

export const supabase = createClient(url, anonKey, {
  auth: {
    storage,
    persistSession: true,
    autoRefreshToken: true,
    // No URL to parse in a native app; leaving this on makes the client wait
    // on a browser API that never resolves.
    detectSessionInUrl: false,
  },
});

/**
 * Whether a session is stored on this phone. Throws when that cannot be told:
 * an expired token whose refresh never reached the server leaves the session in
 * storage, and must not be read as "signed out".
 */
export async function hasStoredSession(): Promise<boolean> {
  forgetFailedRefresh(supabase.auth);
  const { data, error } = await supabase.auth.getSession();
  if (data.session) return true;
  if (error?.name === 'AuthRetryableFetchError') throw error;
  return false;
}

/**
 * Ends the session on this phone even with no connection. Supabase gives up
 * without clearing anything when the token has expired and cannot be refreshed,
 * which would sign the lawyer back in on the next launch.
 */
export async function endSession(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (!error || typeof window === 'undefined') return;
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((k) => /^sb-.+-auth-token/.test(k)));
}

/** Current access token, refreshed by the client if it has expired. */
export async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * Forces a new access token, for when the backend rejects the current one. The
 * server has just answered, so an earlier failed refresh says nothing now.
 * Null means the session is over (Supabase then emits SIGNED_OUT itself); a
 * network failure throws, so being offline is never mistaken for signed out.
 */
export async function refreshAccessToken(): Promise<string | null> {
  forgetFailedRefresh(supabase.auth);
  const { data, error } = await supabase.auth.refreshSession();
  if (error?.name === 'AuthRetryableFetchError') throw error;
  return data.session?.access_token ?? null;
}
