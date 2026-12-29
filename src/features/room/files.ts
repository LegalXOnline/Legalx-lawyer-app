/** Rules for the files a lawyer sends. The server judges the content again. */
import { mayHaveLanded, messageOf, statusOf } from '../../shared/errors.ts';

export const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/** Uploads stop here whatever the server's own setting is. */
export const MAX_FILE_BYTES = 15 * 1024 * 1024;

const BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

export interface PickedFile {
  uri: string;
  name: string;
  size?: number;
  mimeType?: string;
}

export type FileCheck =
  | { ok: true; file: { uri: string; name: string; type: string } }
  | { ok: false; error: string };

/** Some file managers give no type, or a vague one, so the name is asked next. */
function typeOf(picked: PickedFile): string | null {
  const stated = picked.mimeType?.toLowerCase();
  if (stated === 'image/jpg') return 'image/jpeg';
  if (stated && FILE_TYPES.includes(stated)) return stated;
  if (stated && stated !== 'application/octet-stream') return null;
  return BY_EXTENSION[picked.name.split('.').pop()?.toLowerCase() ?? ''] ?? null;
}

export function checkFile(picked: PickedFile, maxBytes = MAX_FILE_BYTES): FileCheck {
  const type = typeOf(picked);
  if (!type) return { ok: false, error: 'Choose a PDF, JPG or PNG file.' };
  if (picked.size === 0) return { ok: false, error: 'That file is empty.' };
  if (picked.size !== undefined && picked.size > maxBytes) {
    return { ok: false, error: `That file is ${fileSize(picked.size)}. The largest allowed is ${Math.round(maxBytes / (1024 * 1024))} MB.` };
  }
  return { ok: true, file: { uri: picked.uri, name: picked.name || 'document', type } };
}

export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type DeliveryResult = { ok: true } | { ok: false; error: string; unsure: boolean };

/**
 * Delivering has no request id, so a lost answer cannot simply be sent again:
 * the client could receive the document twice. The order's own status settles
 * whether it arrived.
 */
export async function deliverOnce(deps: {
  send: () => Promise<unknown>;
  readStatus: () => Promise<string>;
  /** An earlier attempt ended without an answer. */
  unsure: boolean;
}): Promise<DeliveryResult> {
  const arrived = async () => ['delivered', 'completed'].includes(await deps.readStatus());
  const unknown: DeliveryResult = {
    ok: false,
    unsure: true,
    error: 'We could not confirm whether the document was delivered. Try again when you are back online; it will not be sent twice.',
  };

  if (deps.unsure) {
    try {
      if (await arrived()) return { ok: true };
    } catch {
      return unknown;
    }
  }
  try {
    await deps.send();
    return { ok: true };
  } catch (err) {
    // A 409 may be the order refusing a second copy of what just arrived.
    if (!mayHaveLanded(err) && statusOf(err) !== 409) return { ok: false, error: messageOf(err), unsure: false };
    try {
      if (await arrived()) return { ok: true };
    } catch {
      return unknown;
    }
    return { ok: false, error: messageOf(err), unsure: mayHaveLanded(err) };
  }
}
