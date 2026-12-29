/** Pure rules for the profile forms. The server decides; these save a round trip. */
import type { LawyerSettings } from '../../services/lawyer.service';

export const RATE_MIN = 25;
export const RATE_MAX = 5000;
export const BIO_MAX = 500;

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const UPI = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** An emptied optional field is cleared, not saved as empty text. */
const orNull = (v: string) => v.trim() || null;

function changed<T extends object>(before: LawyerSettings, next: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(next).filter(([key, value]) => !same(before[key as keyof LawyerSettings], value)),
  ) as Partial<T>;
}

export type FormCheck = { ok: true; patch: Partial<LawyerSettings> } | { ok: false; errors: Record<string, string> };

function result(errors: Record<string, string | null>, patch: Partial<LawyerSettings>): FormCheck {
  const found = Object.fromEntries(Object.entries(errors).filter((e): e is [string, string] => e[1] !== null));
  return Object.keys(found).length > 0 ? { ok: false, errors: found } : { ok: true, patch };
}

// ─── Public profile ─────────────────────────────────────────────────────────

export interface ProfileDraft {
  firstName: string;
  lastName: string;
  firmName: string;
  linkedinUrl: string;
  bio: string;
  courtsPracticed: string[];
  languages: string[];
}

export function profileDraft(s: LawyerSettings): ProfileDraft {
  return {
    firstName: s.firstName,
    lastName: s.lastName,
    firmName: s.firmName ?? '',
    linkedinUrl: s.linkedinUrl ?? '',
    bio: s.bio ?? '',
    courtsPracticed: s.courtsPracticed,
    languages: s.languages,
  };
}

export function checkProfile(saved: LawyerSettings, d: ProfileDraft): FormCheck {
  const name = (v: string, what: string) =>
    !v.trim() ? `Enter your ${what}.` : v.trim().length > 50 ? 'Keep it under 50 characters.' : null;
  return result(
    {
      firstName: name(d.firstName, 'first name'),
      lastName: name(d.lastName, 'last name'),
      firmName: d.firmName.trim().length > 150 ? 'Keep it under 150 characters.' : null,
      linkedinUrl: d.linkedinUrl.trim() && !/^https:\/\/\S+\.\S+/i.test(d.linkedinUrl.trim()) ? 'Use the full link, starting with https://' : null,
      // A longer one written on the website may stay as it is.
      bio: d.bio.trim().length > BIO_MAX && d.bio !== (saved.bio ?? '') ? `Keep it under ${BIO_MAX} characters.` : null,
      languages: d.languages.length > 12 ? 'Choose 12 at most.' : null,
    },
    changed(saved, {
      firstName: d.firstName.trim(),
      lastName: d.lastName.trim(),
      firmName: orNull(d.firmName),
      linkedinUrl: orNull(d.linkedinUrl),
      bio: orNull(d.bio),
      courtsPracticed: d.courtsPracticed,
      languages: d.languages,
    }),
  );
}

export function toggleItem<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

// ─── Consultations and rates ────────────────────────────────────────────────

export type Channel = 'chat' | 'voice' | 'video';
export const CHANNELS: { key: Channel; label: string; fee: 'feeChat' | 'feeVoice' | 'feeVideo' }[] = [
  { key: 'chat', label: 'Chat', fee: 'feeChat' },
  { key: 'voice', label: 'Voice call', fee: 'feeVoice' },
  { key: 'video', label: 'Video call', fee: 'feeVideo' },
];

export interface RatesDraft {
  types: Channel[];
  feeChat: string;
  feeVoice: string;
  feeVideo: string;
  draftingEnabled: boolean;
  verificationEnabled: boolean;
}

export function ratesDraft(s: LawyerSettings): RatesDraft {
  return {
    types: s.consultationTypes,
    feeChat: String(s.feeChat),
    feeVoice: String(s.feeVoice),
    feeVideo: String(s.feeVideo),
    draftingEnabled: s.draftingEnabled,
    verificationEnabled: s.verificationEnabled,
  };
}

export function rateError(text: string): string | null {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) return 'Enter the rate in rupees.';
  const rate = Number(text);
  if (rate < RATE_MIN) return `The minimum is ₹${RATE_MIN}.`;
  return rate > RATE_MAX ? `The maximum is ₹${RATE_MAX}.` : null;
}

export function checkRates(saved: LawyerSettings, d: RatesDraft): FormCheck {
  const errors: Record<string, string | null> = {};
  const fees: Partial<Pick<LawyerSettings, 'feeChat' | 'feeVoice' | 'feeVideo'>> = {};
  for (const { key, fee } of CHANNELS) {
    // The rate of a channel that is switched off is left as it was.
    if (!d.types.includes(key)) continue;
    errors[fee] = rateError(d[fee]);
    fees[fee] = Number(d[fee]);
  }
  const patch: Partial<LawyerSettings> = changed(saved, {
    // The order the lawyer tapped them in means nothing.
    consultationTypes: CHANNELS.map((c) => c.key).filter((k) => d.types.includes(k)),
    ...fees,
  });
  if (same([...saved.consultationTypes].sort(), [...d.types].sort())) delete patch.consultationTypes;
  if (d.draftingEnabled !== saved.draftingEnabled || d.verificationEnabled !== saved.verificationEnabled) {
    // Always both: the server reads a missing one as switched off.
    patch.draftingEnabled = d.draftingEnabled;
    patch.verificationEnabled = d.verificationEnabled;
  }
  return result(errors, patch);
}

// ─── Tax details ────────────────────────────────────────────────────────────

export interface TaxDraft {
  panNumber: string;
  gstNumber: string;
  upiId: string;
}

export function taxDraft(s: LawyerSettings): TaxDraft {
  return { panNumber: s.panNumber ?? '', gstNumber: s.gstNumber ?? '', upiId: s.upiId ?? '' };
}

export function checkTax(saved: LawyerSettings, d: TaxDraft): FormCheck {
  const pan = d.panNumber.trim().toUpperCase();
  const gst = d.gstNumber.trim().toUpperCase();
  const upi = d.upiId.trim();
  return result(
    {
      panNumber: pan && !PAN.test(pan) ? 'A PAN looks like ABCDE1234F.' : null,
      gstNumber: gst && !GSTIN.test(gst) ? 'A GST number has 15 characters, like 22AAAAA0000A1Z5.' : null,
      upiId: upi && !UPI.test(upi) ? 'A UPI ID looks like name@bank.' : null,
    },
    changed(saved, { panNumber: orNull(pan), gstNumber: orNull(gst), upiId: orNull(upi) }),
  );
}

// ─── Bank account ───────────────────────────────────────────────────────────

export interface BankDraft {
  beneficiary: string;
  accountNumber: string;
  confirmNumber: string;
  ifsc: string;
  bankName: string;
}

export const EMPTY_BANK: BankDraft = { beneficiary: '', accountNumber: '', confirmNumber: '', ifsc: '', bankName: '' };

export type BankCheck =
  | { ok: true; details: { beneficiary: string; accountNumber: string; ifsc: string; bankName: string } }
  | { ok: false; errors: Partial<Record<keyof BankDraft, string>> };

/** The whole account at once: the server never takes half a change. */
export function checkBank(d: BankDraft): BankCheck {
  const digits = (v: string) => v.replace(/\s/g, '');
  const accountNumber = digits(d.accountNumber);
  const ifsc = digits(d.ifsc).toUpperCase();
  const errors: Partial<Record<keyof BankDraft, string>> = {};
  if (d.beneficiary.trim().length < 2) errors.beneficiary = 'Enter the name on the account.';
  if (!/^\d{9,18}$/.test(accountNumber)) errors.accountNumber = 'An account number has 9 to 18 digits.';
  else if (digits(d.confirmNumber) !== accountNumber) errors.confirmNumber = 'The two account numbers do not match.';
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) errors.ifsc = 'An IFSC has 11 characters, like HDFC0001234.';
  if (d.bankName.trim().length < 2) errors.bankName = 'Enter the name of the bank.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, details: { beneficiary: d.beneficiary.trim(), accountNumber, ifsc, bankName: d.bankName.trim() } };
}
