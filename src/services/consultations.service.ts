import { api } from './api';
import { uploadMultipart } from './upload';
import type { UploadFile } from './upload';

/**
 * Consultations from the lawyer's side: the list, the ring, and the room.
 *
 * The contract is legalX-backend/src/routes/consultations.ts, the same routes
 * the website uses. Errors reach the caller, so a failed read is never shown as
 * an empty list.
 */

export type ConsultType = 'chat' | 'voice' | 'video';
/** `active` is the server's word for a consultation that has started. */
export type ConsultStatus = 'pending' | 'active' | 'completed' | 'cancelled';

export interface PortalConsultation {
  id: string;
  type: ConsultType;
  status: ConsultStatus;
  /** When it started, or when it was asked for if it never did. */
  scheduledAt: string | null;
  clientName: string;
  clientId: string;
  durationMin: number | null;
  /** What the client was charged, or the rate per minute when nothing was. */
  fee: number;
}

export interface IncomingCall {
  consultationId: string;
  type: ConsultType;
  expiresAt: string;
  feePerMinute: number | null;
}

export interface ConsultToken {
  consultationId: string;
  channelName: string;
  agoraAppId: string;
  token: string;
  uid: number;
  type: ConsultType;
  counterpartName: string | null;
  /** Null until both sides are in: nothing is billed before that. */
  startedAt: string | null;
  /** Seconds of the client's paid time left. */
  secondsRemaining: number | null;
  heldMinutes: number | null;
  tokenTtlSeconds: number | null;
}

export interface EndResult {
  answered?: boolean;
  durationSeconds?: number;
  /** The paid time ran out, and the client has a moment to add more. */
  stillOpen?: boolean;
}

export interface ConsultMessageRow {
  id: string;
  sender_id: string;
  content: string | null;
  attachment_url?: string | null;
  attachment_name?: string | null;
  attachment_size?: number | null;
  created_at: string;
  consultation_id?: string | null;
}

export interface ConsultThread {
  messages: ConsultMessageRow[];
  /** Whether there are messages before the first of these. */
  hasMore?: boolean;
  selfId: string;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  secondsRemaining: number | null;
  heldMinutes: number | null;
  exhausted: boolean;
  graceSecondsRemaining: number | null;
}

const at = (id: string, rest = '') => `/api/consultations/${encodeURIComponent(id)}${rest}`;

export function getConsultations(status?: ConsultStatus): Promise<PortalConsultation[]> {
  return api(`/api/consultations/lawyer${status ? `?status=${status}` : ''}`);
}

export async function getIncomingCall(): Promise<IncomingCall | null> {
  return (await api<{ call: IncomingCall | null }>('/api/consultations/incoming')).call;
}

/** Declines a ring. Before the start it closes the consultation and frees the client's money. */
export async function declineConsultation(id: string): Promise<void> {
  await api(at(id, '/cancel'), { method: 'PATCH', body: {} });
}

/** Opens the room, and renews its token. The first one tells the client the lawyer is in. */
export function getConsultToken(id: string): Promise<ConsultToken> {
  return api(at(id, '/agora-token'));
}

/** Starts the clock. Only for when the other side is really in the call. */
export function reportMediaConnected(id: string): Promise<{ startedAt: string | null }> {
  return api(at(id, '/media-connected'), { method: 'POST', body: {} });
}

/** `peer_left`: the client dropped out, rather than the lawyer hanging up. */
export function endConsultation(id: string, reason?: 'peer_left'): Promise<EndResult> {
  return api(at(id, '/end'), { method: 'POST', body: reason ? { reason } : {} });
}

/** The newest page, or the one before the message named. */
export function getConsultThread(id: string, before?: string): Promise<ConsultThread> {
  return api(at(id, `/messages${before ? `?before=${encodeURIComponent(before)}` : ''}`));
}

export async function sendConsultMessage(
  id: string,
  message: { content?: string; attachmentUrl?: string; attachmentName?: string; attachmentSize?: number },
): Promise<ConsultMessageRow> {
  return (await api<{ message: ConsultMessageRow }>(at(id, '/messages'), { method: 'POST', body: message })).message;
}

export function uploadChatAttachment(
  id: string,
  file: UploadFile,
  onProgress?: (fraction: number) => void,
): Promise<{ path: string; name: string; size: number }> {
  return uploadMultipart(
    `/api/upload/chat-attachment?consultationId=${encodeURIComponent(id)}`,
    file,
    'Could not upload that file.',
    onProgress,
  );
}

/** A short-lived link, so it is asked for when the file is opened. */
export async function getAttachmentUrl(id: string, path: string): Promise<string | null> {
  return (await api<{ url?: string }>(at(id, `/attachment?format=json&path=${encodeURIComponent(path)}`))).url ?? null;
}
