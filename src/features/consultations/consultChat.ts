/**
 * The chat inside one consultation. Free of React and the network so the
 * sending rules can be tested.
 *
 * Unlike the order chat, the server gives no way to recognise a repeated
 * message. So when an answer is lost, the thread is read again first, and the
 * message is sent again only if it is not there.
 */
import type { ConsultMessageRow, ConsultThread, EndResult } from '../../services/consultations.service';
import type { UploadFile } from '../../services/upload';
import { codeOf, detailOf, mayHaveLanded, messageOf, statusOf } from '../../shared/errors.ts';
import { elapsedSeconds } from './consultSession.ts';

export interface ChatLine {
  id: string;
  mine: boolean;
  body: string | null;
  attachment: { path: string; name: string } | null;
  createdAt: string;
  /** The session it was said in: the thread carries earlier ones with this client. */
  consultationId: string;
}

export interface Unsent {
  id: string;
  text: string | null;
  file: UploadFile | null;
  progress: number | null;
  status: 'sending' | 'failed';
  error: string | null;
}

export interface ConsultChatSnapshot {
  loaded: boolean;
  hasOlder: boolean;
  loadingOlder: boolean;
  lines: ChatLine[];
  outbox: Unsent[];
  phase: 'waiting' | 'live' | 'ended';
  /** The paid time is used up, and the client has a moment to add more. */
  outOfTime: boolean;
  elapsed: number | null;
  remaining: number | null;
  error: { message: string; offline: boolean } | null;
  /** Not this lawyer's consultation, or gone. */
  lost: boolean;
}

export interface ConsultChatApi {
  thread: (before?: string) => Promise<ConsultThread>;
  send: (message: { content?: string; attachmentUrl?: string; attachmentName?: string; attachmentSize?: number }) => Promise<ConsultMessageRow>;
  upload: (file: UploadFile, onProgress: (fraction: number) => void) => Promise<{ path: string; name: string; size: number }>;
  end: () => Promise<EndResult>;
  newId: () => string;
  now: () => number;
}

export type ConsultChat = ReturnType<typeof createConsultChat>;

/** 4 s while all is well, then 8, 16 and 30 s after failures in a row. */
export function chatDelay(failures: number): number {
  return Math.min(30_000, 4_000 * 2 ** failures);
}

export function createConsultChat(consultationId: string, api: ConsultChatApi) {
  let snapshot: ConsultChatSnapshot = {
    loaded: false,
    hasOlder: false,
    loadingOlder: false,
    lines: [],
    outbox: [],
    phase: 'waiting',
    outOfTime: false,
    elapsed: null,
    remaining: null,
    error: null,
    lost: false,
  };
  const listeners = new Set<() => void>();
  let clock: { at: number; elapsed: number; remaining: number | null } | null = null;
  let syncing: Promise<boolean> | null = null;
  let queue: Promise<void> = Promise.resolve();
  const uploads = new Map<string, { path: string; name: string; size: number }>();
  // For sends whose answer was lost: the messages known before the attempt.
  const unsure = new Map<string, Set<string>>();

  function set(change: Partial<ConsultChatSnapshot>) {
    snapshot = { ...snapshot, ...change };
    listeners.forEach((l) => l());
  }

  function patch(id: string, change: Partial<Unsent>) {
    set({ outbox: snapshot.outbox.map((o) => (o.id === id ? { ...o, ...change } : o)) });
  }

  const toLine = (m: ConsultMessageRow, mine: boolean): ChatLine => ({
    id: m.id,
    mine,
    body: m.content || null,
    attachment: m.attachment_url ? { path: m.attachment_url, name: m.attachment_name || 'Document' } : null,
    createdAt: m.created_at,
    consultationId: m.consultation_id ?? consultationId,
  });

  function merge(incoming: ChatLine[]): ChatLine[] {
    const byId = new Map(snapshot.lines.map((l) => [l.id, l]));
    for (const l of incoming) byId.set(l.id, l);
    return [...byId.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  function forget(id: string) {
    uploads.delete(id);
    unsure.delete(id);
  }

  /** Drops an unsent copy of anything the server turns out to have. */
  function settle(lines: ChatLine[]): Unsent[] {
    const claimed = new Set<string>();
    return snapshot.outbox.filter((o) => {
      const known = unsure.get(o.id);
      if (!known || o.status !== 'failed') return true;
      const path = uploads.get(o.id)?.path;
      const landed = lines.find(
        (l) => l.mine && !known.has(l.id) && !claimed.has(l.id) && (o.file ? !!path && l.attachment?.path === path : l.body === o.text),
      );
      if (!landed) return true;
      claimed.add(landed.id);
      forget(o.id);
      return false;
    });
  }

  function showClock() {
    if (!clock || snapshot.phase === 'ended') return;
    const passed = Math.max(0, Math.floor((api.now() - clock.at) / 1000));
    const elapsed = clock.elapsed + (clock.remaining === null ? passed : Math.min(passed, clock.remaining));
    const remaining = clock.remaining === null ? null : Math.max(0, clock.remaining - passed);
    if (elapsed !== snapshot.elapsed || remaining !== snapshot.remaining) set({ elapsed, remaining });
  }

  async function read(): Promise<boolean> {
    try {
      const t = await api.thread();
      const over = t.status === 'completed' || t.status === 'cancelled' || t.endedAt !== null;
      const now = api.now();
      const page = t.messages.map((m) => toLine(m, m.sender_id === t.selfId));
      const known = new Set(snapshot.lines.map((l) => l.id));
      const joined = page.some((l) => known.has(l.id));
      // A whole page of new messages leaves a gap below what was read before, so
      // the thread starts again from this page and the rest is loaded on asking.
      const restart = !joined && t.hasMore === true;
      const lines = restart ? page : merge(page);
      const outbox = settle(lines);
      clock = t.startedAt && !over
        ? { at: now, elapsed: elapsedSeconds(t.startedAt, now, t.heldMinutes, t.secondsRemaining), remaining: t.secondsRemaining }
        : null;
      set({
        loaded: true,
        lines,
        hasOlder: joined ? snapshot.hasOlder : t.hasMore === true,
        outbox,
        phase: over ? 'ended' : t.startedAt ? 'live' : 'waiting',
        outOfTime: !over && t.exhausted && t.startedAt !== null,
        error: null,
        lost: false,
        ...(over
          ? {
              elapsed: t.startedAt && t.endedAt ? Math.max(0, Math.floor((Date.parse(t.endedAt) - Date.parse(t.startedAt)) / 1000)) : null,
              remaining: null,
            }
          : {}),
      });
      showClock();
      return true;
    } catch (err) {
      const status = statusOf(err);
      set({ error: { message: messageOf(err), offline: status === 0 }, lost: status === 403 || status === 404 });
      return false;
    }
  }

  const sync = (): Promise<boolean> => {
    syncing ??= read().finally(() => {
      syncing = null;
    });
    return syncing;
  };

  async function deliver(id: string): Promise<void> {
    const item = snapshot.outbox.find((o) => o.id === id);
    if (!item) return;
    const before = new Set(snapshot.lines.map((l) => l.id));
    let sending = false;
    try {
      let up = uploads.get(id);
      if (item.file && !up) {
        patch(id, { progress: 0 });
        up = await api.upload(item.file, (progress) => patch(id, { progress }));
        uploads.set(id, up);
      }
      patch(id, { progress: null });
      sending = true;
      const row = await api.send({
        ...(item.text ? { content: item.text } : {}),
        ...(up ? { attachmentUrl: up.path, attachmentName: up.name, attachmentSize: up.size } : {}),
      });
      forget(id);
      set({ lines: merge([toLine(row, true)]), outbox: snapshot.outbox.filter((o) => o.id !== id) });
    } catch (err) {
      if (sending && mayHaveLanded(err)) unsure.set(id, unsure.get(id) ?? before);
      const status = statusOf(err);
      const spent = codeOf(err) === 'BALANCE_EXHAUSTED';
      if ((sending && status === 409) || (spent && detailOf(err, 'closed') === true)) set({ phase: 'ended', outOfTime: false });
      else if (spent) set({ outOfTime: true });
      patch(id, { status: 'failed', progress: null, error: messageOf(err) });
    }
  }

  /** One at a time, so messages arrive in the order they were written. */
  function enqueue(task: () => Promise<void>): Promise<void> {
    queue = queue.then(task);
    return queue;
  }

  function add(text: string | null, file: UploadFile | null): Promise<void> {
    const id = api.newId();
    set({ outbox: [...snapshot.outbox, { id, text, file, progress: null, status: 'sending', error: null }] });
    return enqueue(() => deliver(id));
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Reading is also how the server knows the lawyer is in the room. */
    sync,
    tick: showClock,
    loadOlder: async (): Promise<void> => {
      const oldest = snapshot.lines[0];
      if (!oldest || !snapshot.hasOlder || snapshot.loadingOlder) return;
      set({ loadingOlder: true });
      try {
        const t = await api.thread(oldest.id);
        // A sync may have started the thread again meanwhile; this page is then not next to it.
        if (snapshot.lines[0]?.id === oldest.id) {
          set({ lines: merge(t.messages.map((m) => toLine(m, m.sender_id === t.selfId))), hasOlder: t.hasMore === true });
        }
      } catch (err) {
        set({ error: { message: messageOf(err), offline: statusOf(err) === 0 } });
      } finally {
        set({ loadingOlder: false });
      }
    },
    sendText: (text: string): Promise<void> => {
      const content = text.trim();
      return content ? add(content, null) : Promise.resolve();
    },
    sendFile: (file: UploadFile): Promise<void> => add(null, file),
    retry: (id: string): Promise<void> => {
      if (snapshot.outbox.find((o) => o.id === id)?.status !== 'failed') return Promise.resolve();
      return enqueue(async () => {
        // A read already under way may have begun before the message arrived.
        if (unsure.has(id)) {
          await syncing;
          if (!(await sync())) return;
        }
        if (!snapshot.outbox.some((o) => o.id === id)) return;
        patch(id, { status: 'sending', error: null });
        await deliver(id);
      });
    },
    discard: (id: string): void => {
      if (snapshot.outbox.find((o) => o.id === id)?.status !== 'failed') return;
      forget(id);
      set({ outbox: snapshot.outbox.filter((o) => o.id !== id) });
    },
    end: async (): Promise<void> => {
      const res = await api.end();
      clock = null;
      set({ phase: 'ended', outOfTime: false, elapsed: res.durationSeconds ?? snapshot.elapsed, remaining: null });
    },
  };
}
