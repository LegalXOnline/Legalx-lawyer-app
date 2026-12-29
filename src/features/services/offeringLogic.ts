/**
 * Pure rules for the service form. Only shape is checked here (is it a number?);
 * the minimum price and the turnaround range are the server's to enforce, and
 * its message is what the lawyer sees. No fee or earning is ever computed.
 */
import type { Offering, OfferingUpdate, SavedOffering } from '../../services/models';

export interface Draft {
  enabled: boolean;
  price: string;
  days: string;
}

export interface FieldErrors {
  price?: string;
  days?: string;
}

/**
 * "1,499.50" → 149950, read digit by digit so no float rounding creeps in. A
 * comma counts only as a thousands separator (the last group has three digits),
 * so "99,50" is refused rather than read as ₹9,950.
 */
export function parseRupeesToPaise(input: string): number | null {
  const match = /^(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const paise = Number(match[1].replace(/,/g, '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : null;
}

export function parseDays(input: string): number | null {
  const text = input.trim();
  return /^\d{1,6}$/.test(text) ? Number(text) : null;
}

function rupeeInput(paise: number | null): string {
  if (paise === null) return '';
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

export function draftFrom(o: Offering): Draft {
  return {
    enabled: o.enabled,
    price: rupeeInput(o.pricePaise),
    days: o.turnaroundDays === null ? '' : String(o.turnaroundDays),
  };
}

export function isDirty(o: Offering, draft: Draft): boolean {
  const price = draft.price.trim() === '' ? null : parseRupeesToPaise(draft.price);
  const days = draft.days.trim() === '' ? null : parseDays(draft.days);
  const unreadable = (draft.price.trim() !== '' && price === null) || (draft.days.trim() !== '' && days === null);
  return unreadable || draft.enabled !== o.enabled || price !== o.pricePaise || days !== o.turnaroundDays;
}

export function buildUpdate(
  o: Offering,
  draft: Draft,
): { ok: true; body: OfferingUpdate } | { ok: false; errors: FieldErrors } {
  const body: OfferingUpdate = { enabled: draft.enabled };
  const errors: FieldErrors = {};

  if (draft.price.trim() !== '') {
    const paise = parseRupeesToPaise(draft.price);
    if (paise === null) errors.price = 'Enter the price in rupees, for example 499.';
    else body.pricePaise = paise;
  } else if (o.pricePaise !== null) {
    // Left out, the server would keep the old price and it would reappear.
    errors.price = 'Enter a price.';
  }

  if (draft.days.trim() !== '') {
    const days = parseDays(draft.days);
    if (days === null) errors.days = 'Enter a whole number of days.';
    else body.turnaroundDays = days;
  } else if (o.turnaroundDays !== null) {
    errors.days = 'Enter the number of days.';
  }

  return errors.price || errors.days ? { ok: false, errors } : { ok: true, body };
}

export type OfferingState = 'active' | 'paused' | 'unset';

export function offeringState(o: Offering): OfferingState {
  if (o.enabled) return 'active';
  return o.pricePaise === null ? 'unset' : 'paused';
}

/** Cannot be switched on from the list: the form has to be filled first. */
export function needsSetup(o: Offering): boolean {
  return !o.enabled && (o.pricePaise === null || o.turnaroundDays === null);
}

/** PUT answers without title and duty note, so merge rather than replace. */
export function mergeSaved(list: Offering[], saved: SavedOffering): Offering[] {
  return list.map((o) => (o.slug === saved.slug ? { ...o, ...saved } : o));
}
