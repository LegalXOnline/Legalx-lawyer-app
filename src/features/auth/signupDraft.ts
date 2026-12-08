import type { SignupDraft } from '@services/auth.service';

/**
 * Holds the in-flight signup between the signup screen and the OTP screen.
 *
 * Kept in memory rather than passed through route params on purpose: the draft
 * carries the password, which has no business in a navigation URL or in router
 * state that survives a reload.
 */
let pending: SignupDraft | null = null;

export function setPendingSignup(draft: SignupDraft): void {
  pending = draft;
}

export function getPendingSignup(): SignupDraft | null {
  return pending;
}

export function clearPendingSignup(): void {
  pending = null;
}
