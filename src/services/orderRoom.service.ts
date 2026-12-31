import { api } from './api';
import type {
  Addon,
  CallState,
  CallToken,
  ClientFile,
  Deliverable,
  FilingDetails,
  FilingValue,
  MessagePage,
  OrderSummary,
  Revision,
  Room,
  SentMessage,
} from './models';
import { uploadMultipart } from './upload';
import type { UploadFile } from './upload';

/**
 * The room of one document order. The contract is
 * legalX-backend/docs/API_ORDER_ROOM.md; nothing here goes beyond it.
 *
 * Errors are ApiError and reach the caller: branch on `code`, show `message`.
 */

const at = (orderId: string, rest = '') => `/api/orders/${encodeURIComponent(orderId)}${rest}`;

export async function getRoom(orderId: string): Promise<Room> {
  return (await api<{ room: Room }>(at(orderId, '/room'))).room;
}

// ─── Chat ───────────────────────────────────────────────────────────────────

export function getMessages(
  orderId: string,
  cursor: { after?: number; before?: number; limit?: number } = {},
): Promise<MessagePage> {
  const query = Object.entries(cursor)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return api(at(orderId, `/messages${query ? `?${query}` : ''}`));
}

export function sendMessage(
  orderId: string,
  message: { content?: string; fileId?: string; clientMessageId: string },
): Promise<SentMessage> {
  return api(at(orderId, '/messages'), { method: 'POST', body: message });
}

export function markRead(orderId: string, seq: number): Promise<{ lastReadSeq: number }> {
  return api(at(orderId, '/messages/read'), { method: 'POST', body: { seq } });
}

export function uploadAttachment(
  orderId: string,
  file: UploadFile,
  onProgress?: (fraction: number) => void,
): Promise<{ fileId: string; name: string; mime: string; size: number }> {
  return uploadMultipart(at(orderId, '/attachment'), file, 'Could not upload that file.', onProgress);
}

export async function getClientFiles(orderId: string): Promise<ClientFile[]> {
  return (await api<{ files: ClientFile[] }>(at(orderId, '/files'))).files;
}

// ─── Voice ──────────────────────────────────────────────────────────────────

/** Starts or answers a call; with a callId, renews the token of that call. */
export function getCallToken(orderId: string, callId?: string): Promise<CallToken> {
  return api(at(orderId, '/call/token'), { method: 'POST', body: callId ? { callId } : {} });
}

export function getCall(orderId: string): Promise<CallState> {
  return api(at(orderId, '/call'));
}

/** Hang up, decline and cancel. Safe to repeat. */
export function endCall(orderId: string, callId: string): Promise<{ ok: boolean; durationSeconds: number }> {
  return api(at(orderId, `/call/${encodeURIComponent(callId)}/end`), { method: 'POST', body: {} });
}

// ─── Add-ons ────────────────────────────────────────────────────────────────

export async function getAddons(orderId: string): Promise<Addon[]> {
  return (await api<{ addons: Addon[] }>(at(orderId, '/addons'))).addons;
}

export async function quoteAddon(
  orderId: string,
  quote: { title?: string; amountPaise: number; note?: string; turnaroundDays: number; clientRequestId: string },
): Promise<Addon> {
  return (await api<{ addon: Addon }>(at(orderId, '/addons'), { method: 'POST', body: quote })).addon;
}

export async function withdrawAddon(orderId: string, addonId: string): Promise<Addon> {
  const path = at(orderId, `/addons/${encodeURIComponent(addonId)}/withdraw`);
  return (await api<{ addon: Addon }>(path, { method: 'POST', body: {} })).addon;
}

// ─── Filing details ─────────────────────────────────────────────────────────

/** Every read is audited: call it when the form is opened, never on a poll. */
export function getFilingDetails(orderId: string): Promise<FilingDetails> {
  return api(at(orderId, '/filing-details'));
}

/** Replaces the whole form. */
export function saveFilingDetails(
  orderId: string,
  data: Record<string, FilingValue>,
): Promise<{ ok: boolean; updatedAt: string }> {
  return api(at(orderId, '/filing-details'), { method: 'PUT', body: { data } });
}

// ─── Delivery and revisions ─────────────────────────────────────────────────

export async function getDeliverables(orderId: string): Promise<Deliverable[]> {
  return (await api<{ deliverables: Deliverable[] }>(at(orderId, '/deliverables'))).deliverables;
}

/** One PDF of a delivery. The client sees nothing until `deliverFiles`. */
export async function uploadDeliverable(
  orderId: string,
  file: UploadFile,
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const path = at(orderId, '/deliverables/files');
  return (await uploadMultipart<{ fileId: string }>(path, file, 'Could not upload that file.', onProgress)).fileId;
}

/** Delivers the uploaded files together as the next version. The same files again are the same version. */
export function deliverFiles(orderId: string, fileIds: string[]): Promise<{ order: OrderSummary; version: number }> {
  return api(at(orderId, '/deliverables'), { method: 'POST', body: { fileIds } });
}

export function replyToRevision(
  orderId: string,
  answer: { reply: string; documentCorrect: boolean },
): Promise<{ orderStatus: string; revision: Revision }> {
  return api(at(orderId, '/revision-reply'), { method: 'POST', body: answer });
}

/**
 * The answer to a revision past the free ones. A price can be named once; after
 * the client turns it down, what is left is to do it free or to refuse.
 */
export function chooseRevision(
  orderId: string,
  answer:
    | { choice: 'free' }
    | { choice: 'refuse'; note?: string }
    | { choice: 'quote'; amountPaise: number; note?: string; turnaroundDays: number; clientRequestId: string },
): Promise<{ orderStatus: string }> {
  return api(at(orderId, '/revision-choice'), { method: 'POST', body: answer });
}

/** Asks an admin to look at the order. */
export function reportProblem(orderId: string, reason: string): Promise<unknown> {
  return api(at(orderId, '/report-problem'), { method: 'POST', body: { reason } });
}
