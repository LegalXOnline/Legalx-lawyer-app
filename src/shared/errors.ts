/**
 * Reads a failed request without depending on the API client's class, so the
 * pure modules that branch on errors can be tested on their own.
 */

/** HTTP status, 0 when no answer arrived, -1 when it was not a request at all. */
export function statusOf(err: unknown): number {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : -1;
}

export function codeOf(err: unknown): string | null {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
}

/** One value from the refusal's own answer. */
export function detailOf(err: unknown, key: string): unknown {
  const body = (err as { body?: unknown } | null)?.body;
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[key] : undefined;
}

export function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.';
}

/** The server may have acted even though we saw a failure. */
export function mayHaveLanded(err: unknown): boolean {
  const status = statusOf(err);
  return status === 0 || status >= 500;
}
