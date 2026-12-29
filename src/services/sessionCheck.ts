/**
 * Decides what a stored session is worth when the app opens.
 *
 * Only the server saying "no" ends a session. Being offline, a sleeping backend
 * or a 5xx says nothing about the account, so the lawyer stays signed in on the
 * last profile this phone saw; every request is still authorised by the server.
 */
import { statusOf } from '../shared/errors.ts';

export type SessionCheck<U> =
  | { state: 'signed-out' }
  /** `verified` is false when the profile is the remembered one. */
  | { state: 'signed-in'; user: U; verified: boolean }
  /** A session exists (or may), but there is no remembered profile to open with. */
  | { state: 'unreachable' };

export interface SessionDeps<U> {
  /** Throws when it could not tell, for example an expired token while offline. */
  hasSession: () => Promise<boolean>;
  fetchProfile: () => Promise<U>;
  readProfile: () => Promise<U | null>;
  saveProfile: (user: U) => Promise<void>;
  /** Ends the session on this phone and forgets the profile. */
  end: () => Promise<void>;
}

/** 401 has already survived a token refresh by the time it gets here. */
export function isSessionOver(err: unknown): boolean {
  const status = statusOf(err);
  return status === 401 || status === 403;
}

export async function checkSession<U>(deps: SessionDeps<U>): Promise<SessionCheck<U>> {
  const remembered = async (): Promise<SessionCheck<U>> => {
    const user = await deps.readProfile();
    return user ? { state: 'signed-in', user, verified: false } : { state: 'unreachable' };
  };

  let exists: boolean;
  try {
    exists = await deps.hasSession();
  } catch {
    return remembered();
  }
  if (!exists) {
    await deps.end();
    return { state: 'signed-out' };
  }

  try {
    const user = await deps.fetchProfile();
    await deps.saveProfile(user);
    return { state: 'signed-in', user, verified: true };
  } catch (err) {
    if (!isSessionOver(err)) return remembered();
    await deps.end();
    return { state: 'signed-out' };
  }
}
