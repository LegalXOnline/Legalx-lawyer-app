import { createApiClient } from './http';
import { getAccessToken, refreshAccessToken } from './supabase';

/**
 * Calls the LegalX backend.
 *
 * Auth is the Bearer token from Supabase, which the backend accepts alongside
 * the web's cookies and which its CSRF guard deliberately exempts. Nothing here
 * touches cookies, so web sessions are unaffected. The request rules (retry on
 * 401, timeout, error mapping) live in ./http.ts.
 */

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://legalx-backend-ngj4.onrender.com';

export { ApiError } from './http';

/** The backend's origin, for the few places that need a URL rather than a fetch. */
export function apiBaseUrl(): string {
  return BASE;
}

/**
 * Absolute URL for a relative API path.
 *
 * The API returns photo paths rather than signed URLs so it can re-sign on
 * every request. An <Image> needs the full address, and on a device there is
 * no page origin to resolve a leading slash against.
 */
export function apiAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${BASE}${path}`;
}

export const api = createApiClient({
  baseUrl: BASE,
  fetch: (url, init) => fetch(url, init),
  getToken: getAccessToken,
  refreshToken: refreshAccessToken,
});
