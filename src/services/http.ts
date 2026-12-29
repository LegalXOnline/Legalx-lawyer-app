/**
 * The typed API client, free of React Native and Supabase so it can be tested
 * on its own. `api.ts` wires it to the real session.
 */

/** Render's free tier takes 30–50 s to wake, so this has to be generous. */
const DEFAULT_TIMEOUT_MS = 60_000;

const UNREACHABLE = 'Could not reach LegalX. Check your connection and try again.';

export class ApiError extends Error {
  /** HTTP status, or 0 when no answer arrived (offline, DNS, timeout). */
  readonly status: number;
  readonly code?: string;
  /** Per-field messages from a validation failure. */
  readonly details?: Record<string, string[]>;
  /** The whole answer, for the refusals that carry numbers with them. */
  readonly body?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: Record<string, string[]>,
    body?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.body = body;
  }
}

export interface ApiOptions extends Omit<RequestInit, 'body' | 'signal'> {
  body?: unknown;
  /** Public endpoints skip the token lookup. */
  auth?: boolean;
}

export interface ApiDeps {
  baseUrl: string;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  getToken: () => Promise<string | null>;
  /** A new access token, null if the session is over; throws if it could not ask. */
  refreshToken: () => Promise<string | null>;
  timeoutMs?: number;
}

interface ErrorPayload {
  error?: string;
  code?: string;
  details?: Record<string, string[]>;
}

export function createApiClient(deps: ApiDeps) {
  // One refresh at a time: Supabase rotates the refresh token, so parallel
  // refreshes can invalidate each other and sign the lawyer out.
  let refreshing: Promise<string | null> | null = null;

  function refresh(): Promise<string | null> {
    refreshing ??= deps.refreshToken().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function send(path: string, init: RequestInit): Promise<{ status: number; ok: boolean; text: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    try {
      const res = await deps.fetch(`${deps.baseUrl}${path}`, { ...init, signal: controller.signal });
      return { status: res.status, ok: res.ok, text: await res.text() };
    } catch {
      throw new ApiError(UNREACHABLE, 0);
    } finally {
      clearTimeout(timer);
    }
  }

  /** The token to retry with after a 401, or null if there is none. */
  async function tokenAfter401(rejected: string | null): Promise<string | null> {
    try {
      const current = await deps.getToken();
      // Someone else may have refreshed while this request was in flight.
      if (current && current !== rejected) return current;
      return await refresh();
    } catch {
      throw new ApiError(UNREACHABLE, 0);
    }
  }

  return async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
    const { body, auth = true, headers, ...rest } = options;

    const request = (token: string | null) => {
      const finalHeaders: Record<string, string> = {
        Accept: 'application/json',
        ...(headers as Record<string, string>),
      };
      if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';
      if (token) finalHeaders.Authorization = `Bearer ${token}`;
      return send(path, {
        ...rest,
        headers: finalHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    };

    const token = auth ? await deps.getToken() : null;
    let res = await request(token);

    // A 401 means the request was not acted on, so repeating it is safe even for
    // a POST.
    if (res.status === 401 && auth) {
      const fresh = await tokenAfter401(token);
      if (fresh) res = await request(fresh);
    }

    const data = res.text ? safeParse(res.text) : null;

    if (!res.ok) {
      const payload = data as ErrorPayload | null;
      const message = firstFieldError(payload) ?? payload?.error ?? fallbackMessage(res.status);
      throw new ApiError(
        message,
        res.status,
        payload?.code,
        payload?.details,
        payload && typeof payload === 'object' ? { ...payload } : undefined,
      );
    }
    // A 200 carrying a proxy's HTML page must not reach a screen as "no data".
    if (res.text && data === undefined) throw new ApiError(fallbackMessage(500), res.status);

    return data as T;
  };
}

/**
 * A zod failure answers with "Validation failed" and the real reasons in
 * details. Showing the first of those is the only version worth reading.
 */
function firstFieldError(payload: ErrorPayload | null | undefined): string | undefined {
  for (const messages of Object.values(payload?.details ?? {})) {
    if (messages?.length) return messages[0];
  }
  return undefined;
}

/** undefined (which JSON cannot express) marks text that is not JSON. */
function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function fallbackMessage(status: number): string {
  if (status === 401) return 'Please sign in again.';
  if (status === 403) return 'You do not have access to that.';
  if (status === 429) return 'Too many attempts. Please wait a few minutes.';
  if (status >= 500) return 'LegalX is having trouble right now. Please try again shortly.';
  return 'Something went wrong. Please try again.';
}
