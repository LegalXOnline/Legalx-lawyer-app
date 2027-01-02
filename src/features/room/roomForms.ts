/** Pure rules for the room's forms. Limits here only save a round trip. */
import type { Addon, AddonSlot, FilingValue, FurtherRevision, Revision } from '../../services/models';
import { formatPaise } from '../../shared/format.ts';
import { parseDays, parseRupeesToPaise } from '../services/offeringLogic.ts';

// ─── Decline ────────────────────────────────────────────────────────────────

export function declineReasonError(reason: string): string | null {
  const length = reason.trim().length;
  if (length < 3) return 'Tell the client why, in a few words.';
  return length > 500 ? 'Keep the reason under 500 characters.' : null;
}

// ─── Problem report ─────────────────────────────────────────────────────────

export function problemError(reason: string): string | null {
  return reason.trim().length < 5 ? 'Describe the problem in a few words.' : null;
}

// ─── Prices: extra work and further revisions ───────────────────────────────

export interface QuoteDraft {
  title: string;
  amount: string;
  days: string;
  note: string;
}

export interface Quote {
  title?: string;
  amountPaise: number;
  turnaroundDays: number;
  note?: string;
}

export type QuoteErrors = Partial<Record<keyof QuoteDraft, string>>;
export type QuoteCheck = { ok: true; quote: Quote } | { ok: false; errors: QuoteErrors };

/** `maxPaise` is the server's. A revision has no name of its own, and may go without a note. */
export function checkQuote(kind: 'addon' | 'revision', draft: QuoteDraft, maxPaise: number): QuoteCheck {
  const errors: QuoteErrors = {};
  const addon = kind === 'addon';
  const title = draft.title.trim();
  const note = draft.note.trim();
  const amountPaise = parseRupeesToPaise(draft.amount);
  const turnaroundDays = parseDays(draft.days);
  if (addon && (title.length < 3 || title.length > 80)) errors.title = 'Name the work in 3 to 80 characters.';
  if (!amountPaise) errors.amount = 'Enter the price in rupees, for example 200.';
  else if (amountPaise > maxPaise) errors.amount = `This can be ${formatPaise(maxPaise)} at most.`;
  if (!turnaroundDays || turnaroundDays > 60) errors.days = 'Enter 1 to 60 days.';
  if (addon && !note) errors.note = 'Say what the extra work is.';
  else if (note.length > 1000) errors.note = 'Keep this under 1000 characters.';
  if (!amountPaise || !turnaroundDays || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, quote: { ...(addon ? { title } : {}), amountPaise, turnaroundDays, ...(note ? { note } : {}) } };
}

/** What one of the two boxes says above its form or its request. */
export function slotText(slot: AddonSlot, canQuote: boolean): string | undefined {
  if (slot.state === 'used') return undefined;
  if (slot.state === 'locked') return `Opens once request ${slot.slot - 1} is used. Up to ${formatPaise(slot.maxPaise)}.`;
  if (!canQuote) return 'A request can be sent only while you are working on the order.';
  return `Up to ${formatPaise(slot.maxPaise)}. The client accepts or declines, and either way this box is used up. The same work cannot be asked for again.`;
}

/**
 * The same quote sent again keeps its id, so a retry after a lost answer cannot
 * charge twice. A changed quote is a new one: under the old id the server would
 * return the first amount.
 */
export function createRequestIds(newId: () => string) {
  let last: { key: string; id: string } | null = null;
  return {
    idFor(content: unknown): string {
      const key = JSON.stringify(content);
      if (last?.key !== key) last = { key, id: newId() };
      return last.id;
    },
    done(): void {
      last = null;
    },
  };
}

export function addonLabel(a: Addon): { label: string; tone: 'gold' | 'success' | 'neutral' | 'danger' } {
  if (a.refundedAt) return { label: 'Refunded', tone: 'neutral' };
  if (a.status === 'quoted') return { label: 'Waiting for client', tone: 'gold' };
  if (a.status === 'paid') return { label: 'Paid', tone: 'success' };
  if (a.status === 'declined') return { label: 'Declined by client', tone: 'danger' };
  return { label: 'Withdrawn', tone: 'neutral' };
}

// ─── Revisions ──────────────────────────────────────────────────────────────

/** Revisions come newest first; the one still being dealt with, if any. */
export function openRevision(revisions: readonly Revision[]): Revision | null {
  return revisions.find((r) => r.status !== 'resolved') ?? null;
}

const OUTCOME: Record<string, string> = {
  redelivered: 'Corrected document delivered',
  superseded: 'Replaced by a newer request',
  approved: 'Document approved',
  free_revision: 'LegalX asked for another revision',
  refund: 'Client refunded',
  closed: 'Closed',
  refused: 'You refused it',
};

export function revisionLabel(r: Revision): string {
  if (r.status === 'extra_requested') return 'Past the free revisions';
  if (r.status === 'open') return r.orderedByAdmin ? 'Ordered by LegalX' : 'Needs your answer';
  if (r.status === 'replied') return r.documentCorrect ? 'You said the document is correct' : 'You replied';
  if (r.status === 'in_review') return 'LegalX is reviewing';
  return (r.outcome && OUTCOME[r.outcome]) || 'Resolved';
}

/** Whose move it is on a revision past the free ones. */
export function furtherText(further: FurtherRevision): { text: string; yourMove: boolean } {
  const { quote } = further;
  if (quote?.status === 'quoted') {
    return { text: `You asked ${formatPaise(quote.amountPaise)}. Waiting for the client to accept or decline.`, yourMove: false };
  }
  if (quote?.status === 'declined') {
    const reason = quote.declineReason ? ` Reason: ${quote.declineReason}` : '';
    return { text: `The client declined ${formatPaise(quote.amountPaise)}.${reason}`, yourMove: true };
  }
  return { text: 'The free revisions are used. This one is your choice.', yourMove: true };
}

export interface ReplyDraft {
  reply: string;
  /** Null until chosen: the two answers move the order in different directions. */
  documentCorrect: boolean | null;
}

export type ReplyCheck =
  | { ok: true; answer: { reply: string; documentCorrect: boolean } }
  | { ok: false; errors: { reply?: string; choice?: string } };

export function checkReply(draft: ReplyDraft): ReplyCheck {
  const reply = draft.reply.trim();
  const errors: { reply?: string; choice?: string } = {};
  if (!reply) errors.reply = 'Write an answer for the client.';
  else if (reply.length > 2000) errors.reply = 'Keep the answer under 2000 characters.';
  if (draft.documentCorrect === null) errors.choice = 'Choose one.';
  if (errors.reply || draft.documentCorrect === null) return { ok: false, errors };
  return { ok: true, answer: { reply, documentCorrect: draft.documentCorrect } };
}

// ─── Filing details ─────────────────────────────────────────────────────────

export interface FilingRow {
  id: string;
  name: string;
  value: string;
  /** What the server sent, so an untouched number or yes/no keeps its type. */
  original?: FilingValue;
}

function shown(value: FilingValue): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

export function rowsFrom(data: Record<string, FilingValue> | null, newId: () => string): FilingRow[] {
  return Object.entries(data ?? {}).map(([name, value]) => ({ id: newId(), name, value: shown(value), original: value }));
}

export type FilingCheck =
  | { ok: true; data: Record<string, FilingValue> }
  | { ok: false; errors: Record<string, string>; message: string };

/** The save replaces the whole form, so one bad row stops all of it. */
export function checkFiling(rows: readonly FilingRow[]): FilingCheck {
  const used = rows.filter((r) => r.name.trim() || r.value.trim());
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  const entries: [string, FilingValue][] = [];

  for (const row of used) {
    const name = row.name.trim();
    const value = row.value.trim();
    if (!name) errors[row.id] = 'Name this detail.';
    else if (name.length > 64) errors[row.id] = 'Keep the name under 64 characters.';
    else if (seen.has(name.toLowerCase())) errors[row.id] = 'This name is used twice.';
    else if (value.length > 2000) errors[row.id] = 'Keep the value under 2000 characters.';
    seen.add(name.toLowerCase());
    entries.push([name, row.original !== undefined && shown(row.original) === row.value ? row.original : value]);
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors, message: 'Some details need fixing.' };
  if (entries.length > 60) return { ok: false, errors, message: 'The form can hold 60 details at most.' };
  return { ok: true, data: Object.fromEntries(entries) };
}

// ─── Call clock ─────────────────────────────────────────────────────────────

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
