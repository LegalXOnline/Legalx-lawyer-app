/**
 * After a refresh that never reached the server, Supabase answers from memory
 * for a minute without asking again. That made "Try again", and every screen,
 * keep failing after the connection was back. Call this only where asking again
 * is deliberate, not on each token read.
 *
 * It clears a private field of auth-js; the test runs the installed library, so
 * an upgrade that moves it fails there.
 */
export function forgetFailedRefresh(auth: object): void {
  if ('lastRefreshFailure' in auth) auth.lastRefreshFailure = null;
}
