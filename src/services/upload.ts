import { Platform } from 'react-native';

import { ApiError, apiBaseUrl } from './api';
import { getAccessToken, refreshAccessToken } from './supabase';

/**
 * Multipart upload, over XMLHttpRequest rather than fetch.
 *
 * Expo replaces the global fetch with a WinterCG implementation, and that one
 * refuses React Native's file shape outright — convertFormData throws
 * "Unsupported FormDataPart implementation" on any part carrying a `uri`,
 * which is the only shape a picked file has on a device. The request never
 * leaves the phone, so nothing reaches the server to fail loudly.
 *
 * React Native's own networking does understand that shape: FormData.getParts
 * turns {uri, name, type} into a file part, and XMLHttpRequest streams it from
 * disk instead of pulling the whole thing into memory first. On web the same
 * call takes a real File, which XMLHttpRequest handles natively too.
 */
export interface UploadFile {
  uri: string;
  name: string;
  type: string;
}

/** 15 MB on a slow mobile connection, plus a sleeping backend, takes minutes. */
const TIMEOUT_MS = 300_000;

const UNREACHABLE = 'The upload did not finish. Check your connection and try again.';

/** Fails with an ApiError: status 0 when no answer arrived, as in the JSON client. */
export async function uploadMultipart<T>(
  path: string,
  file: UploadFile,
  fallbackError: string,
  onProgress?: (fraction: number) => void,
): Promise<T> {
  const token = await getAccessToken();
  try {
    return await send<T>(path, file, token, fallbackError, onProgress);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err;
    // Refused before it was acted on, so sending it again is safe.
    const fresh = await refreshAccessToken().catch(() => {
      throw new ApiError(UNREACHABLE, 0);
    });
    if (!fresh) throw err;
    return send<T>(path, file, fresh, fallbackError, onProgress);
  }
}

async function send<T>(
  path: string,
  file: UploadFile,
  token: string | null,
  fallbackError: string,
  onProgress?: (fraction: number) => void,
): Promise<T> {
  const body = new FormData();
  if (Platform.OS === 'web') {
    // The browser's FormData has no idea what {uri, name, type} means — it
    // stringifies the object and the server receives a text field, not a file.
    const blob = await (await fetch(file.uri)).blob();
    body.append('file', new File([blob], file.name, { type: file.type || blob.type }));
  } else {
    body.append('file', file as unknown as Blob);
  }

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${apiBaseUrl()}${path}`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    // Without this the request waits forever on a stalled connection, and the
    // upload slot spins with nothing to report.
    xhr.timeout = TIMEOUT_MS;

    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
      };
    }

    xhr.onload = () => {
      let parsed: { error?: string; code?: string } | null = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        // A proxy timing out returns HTML, not JSON.
      }
      const ok = xhr.status >= 200 && xhr.status < 300;
      if (ok && parsed) resolve(parsed as T);
      // A 200 that is not JSON came from a proxy: we do not know what happened.
      else reject(new ApiError(parsed?.error || fallbackError, ok ? 502 : xhr.status, parsed?.code));
    };

    xhr.onerror = () => reject(new ApiError(UNREACHABLE, 0));
    xhr.onabort = () => reject(new ApiError(UNREACHABLE, 0));
    xhr.ontimeout = () => reject(new ApiError('That upload timed out. Please try again.', 0));

    xhr.send(body);
  });
}
