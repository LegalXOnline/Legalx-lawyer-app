import * as DocumentPicker from 'expo-document-picker';

import type { UploadFile } from '@services/upload';

import { FILE_TYPES, addPdfs, checkFile } from './files';
import type { DeliveryFile } from './files';

/** Null when the lawyer backed out. Throws a readable error for a wrong file. */
export async function pickFile(
  { types = FILE_TYPES, maxBytes }: { types?: string[]; maxBytes?: number } = {},
): Promise<{ file: UploadFile; size: number | null } | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  const check = checkFile(asset, maxBytes);
  if (!check.ok) throw new Error(check.error);
  if (!types.includes(check.file.type)) throw new Error('Choose a JPG or PNG picture.');
  return { file: check.file, size: asset.size ?? null };
}

/** The delivery with the PDFs just chosen added to it; unchanged when the lawyer backed out. */
export async function pickPdfs(chosen: DeliveryFile[]): Promise<DeliveryFile[]> {
  const picked = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', multiple: true, copyToCacheDirectory: true });
  if (picked.canceled) return chosen;
  const next = addPdfs(chosen, picked.assets);
  if (!next.ok) throw new Error(next.error);
  return next.files;
}
