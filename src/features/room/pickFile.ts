import * as DocumentPicker from 'expo-document-picker';

import type { UploadFile } from '@services/upload';

import { FILE_TYPES, checkFile } from './files';

/** Null when the lawyer backed out. Throws a readable error for a wrong file. */
export async function pickFile(): Promise<{ file: UploadFile; size: number | null } | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: FILE_TYPES, copyToCacheDirectory: true });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  const check = checkFile(asset);
  if (!check.ok) throw new Error(check.error);
  return { file: check.file, size: asset.size ?? null };
}
