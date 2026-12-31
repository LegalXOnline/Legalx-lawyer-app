import { api } from './api';
import { uploadMultipart } from './upload';

/**
 * Lawyer profile, stats, availability and settings.
 *
 * Every endpoint here is one the web lawyer PWA already uses (lib/api.ts); the
 * native app reaches the same routes with a Bearer token instead of a cookie.
 * No numbers are computed on the device — money, rates and earnings are read
 * from the server exactly as sent.
 */

export type VerificationStatus =
  | 'pending_signup'
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'unverified';

export interface LawyerMe {
  onboarding_complete: boolean;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  /** What the advocate chose. The toggle shows this; the heartbeat renews it. */
  is_online: boolean;
  /** Whether a client can reach them right now (read-only — never seed the toggle from it). */
  online: boolean;
  profile: {
    name?: string;
    initials?: string;
    /** A path on the backend, which signs the picture afresh each time. */
    avatarUrl?: string | null;
    barNumber?: string | null;
    bio?: string | null;
  } | null;
}

export interface LawyerStats {
  consultationsThisMonth: number;
  totalHandled: number;
  minutesThisMonth: number;
  /** After commission and TDS, consultations and accepted documents together. */
  earnedThisMonth: number;
  /** The consultations' part of it. */
  netThisMonth: number;
  documentsThisMonth?: number;
  documentNetThisMonth?: number;
  avgRating: number | null;
  reviewCount: number;
}

/**
 * The fields this app edits. The bank account is not among them: it is replaced
 * whole through payouts.service.ts, never a field at a time.
 */
export interface LawyerSettings {
  firstName: string;
  lastName: string;
  bio: string | null;
  firmName: string | null;
  /** A storage path, not a link. */
  profilePhotoUrl: string | null;
  languages: string[];
  courtsPracticed: string[];
  linkedinUrl: string | null;
  draftingEnabled: boolean;
  verificationEnabled: boolean;
  /** Empty means consultations are switched off. */
  consultationTypes: ('chat' | 'voice' | 'video')[];
  feeChat: number;
  feeVoice: number;
  feeVideo: number;
  upiId: string | null;
  gstNumber: string | null;
  panNumber: string | null;
}

export type LawyerDocType =
  | 'profile_photo'
  | 'enrolment_cert'
  | 'bar_id_front'
  | 'bar_id_back'
  | 'govt_id';

export function getLawyerMe(): Promise<LawyerMe> {
  return api('/api/lawyers/me');
}

export function getLawyerStats(): Promise<LawyerStats> {
  return api('/api/lawyers/me/stats');
}

export function getLawyerSettings(): Promise<LawyerSettings> {
  return api('/api/lawyers/settings');
}

/**
 * Saves only the fields given. `draftingEnabled` and `verificationEnabled` must
 * travel together: the server reads a missing one as switched off.
 */
export async function updateLawyerSettings(data: Partial<LawyerSettings>): Promise<void> {
  await api('/api/lawyers/settings', { method: 'PATCH', body: data });
}

/**
 * Sets the advocate's availability. The body key must be `isOnline` — the
 * backend rejects anything else with a 400. Returns the cadence the client
 * should renew at.
 */
export async function setOnlineStatus(isOnline: boolean): Promise<{ heartbeatIntervalMs?: number }> {
  return api<{ heartbeatIntervalMs?: number }>('/api/lawyers/me/status', {
    method: 'PATCH',
    body: { isOnline },
  });
}

/** Renews the availability lease. `renewed: false` means the server has them offline. */
export async function heartbeat(): Promise<{ renewed?: boolean; heartbeatIntervalMs?: number }> {
  return api('/api/lawyers/me/heartbeat', { method: 'POST' });
}

/** Uploads a lawyer document (e.g. the profile photo). Returns the storage path. */
export async function uploadLawyerDoc(
  file: { uri: string; name: string; type: string },
  docType: LawyerDocType,
): Promise<{ path: string }> {
  return uploadMultipart<{ path: string }>(
    `/api/upload/lawyer-doc?docType=${docType}`,
    file,
    'Could not upload that file.',
  );
}
