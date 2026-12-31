/** Rules for the files a lawyer sends. The server judges the content again. */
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

/** Files in one version. */
export const MAX_DELIVERY_FILES = 10;
/** What the server allows in one delivered PDF. */
export const MAX_DELIVERY_BYTES = 20 * 1024 * 1024;

export interface DeliveryFile {
  file: { uri: string; name: string; type: string };
  size: number | null;
}

/** Adds PDFs to a delivery. All or none, so a refused one is never missed. */
export function addPdfs(
  chosen: readonly DeliveryFile[],
  picked: readonly PickedFile[],
): { ok: true; files: DeliveryFile[] } | { ok: false; error: string } {
  if (chosen.length + picked.length > MAX_DELIVERY_FILES) {
    return { ok: false, error: `You can deliver up to ${MAX_DELIVERY_FILES} files at once.` };
  }
  const files = [...chosen];
  for (const p of picked) {
    const check = checkFile(p, MAX_DELIVERY_BYTES);
    const name = p.name || 'That file';
    if (typeOf(p) !== 'application/pdf') return { ok: false, error: `${name}: only PDF files can be delivered.` };
    if (!check.ok) return { ok: false, error: `${name}: ${check.error}` };
    files.push({ file: check.file, size: p.size ?? null });
  }
  return { ok: true, files };
}

/**
 * Uploads what is not uploaded yet, then delivers everything as one version.
 * `uploaded` outlives a failure, so a retry sends only what is missing. The server
 * treats the same files as the same delivery, so repeating a lost answer is safe.
 */
export async function deliverAll<R>(
  files: readonly DeliveryFile[],
  uploaded: Map<DeliveryFile, string>,
  send: { upload: (f: DeliveryFile, index: number) => Promise<string>; deliver: (fileIds: string[]) => Promise<R> },
): Promise<R> {
  const ids: string[] = [];
  for (const [i, f] of files.entries()) {
    const id = uploaded.get(f) ?? (await send.upload(f, i));
    uploaded.set(f, id);
    ids.push(id);
  }
  return send.deliver(ids);
}

/** Newest version first, each with its files. */
export function groupVersions<T extends { version: number }>(files: readonly T[]): { version: number; files: T[] }[] {
  const byVersion = new Map<number, T[]>();
  for (const f of files) byVersion.set(f.version, [...(byVersion.get(f.version) ?? []), f]);
  return [...byVersion].map(([version, list]) => ({ version, files: list })).sort((a, b) => b.version - a.version);
}
