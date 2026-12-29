/**
 * One order's chat: what the server has sent, plus what is still on its way out.
 * Kept free of React so the ordering and resend rules can be tested, and so a
 * message being sent survives leaving the screen.
 */
import type { MessagePage, RoomMessage, SentMessage } from '../../services/models';
import type { UploadFile } from '../../services/upload';
import { codeOf, messageOf, statusOf } from '../../shared/errors.ts';

export interface ChatApi {
  page: (cursor: { after?: number; before?: number; limit?: number }) => Promise<MessagePage>;
  send: (m: { content?: string; fileId?: string; clientMessageId: string }) => Promise<SentMessage>;
  upload: (file: UploadFile, onProgress: (fraction: number) => void) => Promise<{ fileId: string }>;
  read: (seq: number) => Promise<{ lastReadSeq: number }>;
  newId: () => string;
}

export interface Outgoing {
  /** The clientMessageId, kept across retries so a resend is never a second message. */
  id: string;
  text: string | null;
  file: UploadFile | null;
  /** 0–1 while a file uploads. */
  progress: number | null;
  status: 'sending' | 'failed';
  error: string | null;
}

export interface ChatSnapshot {
  loaded: boolean;
  messages: RoomMessage[];
  hasOlder: boolean;
  loadingOlder: boolean;
  outbox: Outgoing[];
  otherLastReadSeq: number;
  readOnly: boolean;
  /** Why the last read failed; null once one succeeds. */
  error: { message: string; offline: boolean } | null;
  /** This lawyer is no longer on the order. Nothing more will load. */
  lostAccess: boolean;
  /** The server's warning after contact details were hidden. */
  warning: string | null;
}

export type ChatStore = ReturnType<typeof createChatStore>;

const MAX_PAGES_PER_SYNC = 5;

/** 5 s while all is well, then 10, 20, 40 s after failures in a row. */
export function pollDelay(failures: number): number {
  return failures === 0 ? 5_000 : Math.min(40_000, 5_000 * 2 ** failures);
}

function merge(current: RoomMessage[], incoming: RoomMessage[]): RoomMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
}

export function createChatStore(api: ChatApi) {
  let snapshot: ChatSnapshot = {
    loaded: false,
    messages: [],
    hasOlder: false,
    loadingOlder: false,
    outbox: [],
    otherLastReadSeq: 0,
    readOnly: false,
    error: null,
    lostAccess: false,
    warning: null,
  };
  const listeners = new Set<() => void>();
  // The newest seq a *read* has reached. A sent message is not counted: one of
  // the client's may sit just before it, still unfetched.
  let cursor = 0;
  let lastReadSeq = 0;
  let syncing: Promise<boolean> | null = null;
  let marking = false;
  let queue: Promise<void> = Promise.resolve();
  const fileIds = new Map<string, string>();

  function set(change: Partial<ChatSnapshot>) {
    snapshot = { ...snapshot, ...change };
    listeners.forEach((l) => l());
  }

  function patchOutgoing(id: string, change: Partial<Outgoing>) {
    set({ outbox: snapshot.outbox.map((o) => (o.id === id ? { ...o, ...change } : o)) });
  }

  function absorb(page: MessagePage, change: Partial<ChatSnapshot> = {}) {
    lastReadSeq = Math.max(lastReadSeq, page.lastReadSeq);
    set({
      loaded: true,
      messages: merge(snapshot.messages, page.messages),
      otherLastReadSeq: Math.max(snapshot.otherLastReadSeq, page.otherLastReadSeq),
      readOnly: page.readOnly,
      error: null,
      ...change,
    });
  }

  function noteFailure(err: unknown) {
    const status = statusOf(err);
    set({
      error: { message: messageOf(err), offline: status === 0 },
      lostAccess: status === 403 || status === 404,
    });
  }

  async function readNew(): Promise<boolean> {
    try {
      if (!snapshot.loaded) {
        const page = await api.page({});
        cursor = page.messages.at(-1)?.seq ?? 0;
        absorb(page, { hasOlder: page.hasMore, lostAccess: false });
        return true;
      }
      for (let i = 0; i < MAX_PAGES_PER_SYNC; i += 1) {
        const page = await api.page({ after: cursor });
        cursor = Math.max(cursor, page.messages.at(-1)?.seq ?? 0);
        absorb(page, { lostAccess: false });
        if (!page.hasMore || page.messages.length === 0) break;
      }
      return true;
    } catch (err) {
      noteFailure(err);
      return false;
    }
  }

  async function deliver(id: string): Promise<void> {
    const item = snapshot.outbox.find((o) => o.id === id);
    if (!item) return;
    try {
      let fileId = fileIds.get(id);
      if (item.file && !fileId) {
        patchOutgoing(id, { progress: 0 });
        fileId = (await api.upload(item.file, (progress) => patchOutgoing(id, { progress }))).fileId;
        // Remembered, so a retry of the message does not upload it again.
        fileIds.set(id, fileId);
      }
      patchOutgoing(id, { progress: null });
      const sent = await api.send({
        ...(item.text ? { content: item.text } : {}),
        ...(fileId ? { fileId } : {}),
        clientMessageId: id,
      });
      fileIds.delete(id);
      set({
        messages: merge(snapshot.messages, [sent.message]),
        outbox: snapshot.outbox.filter((o) => o.id !== id),
        warning: sent.warning ?? snapshot.warning,
      });
    } catch (err) {
      const code = codeOf(err);
      if (code === 'FILE_NOT_FOUND') fileIds.delete(id);
      if (code === 'ROOM_CLOSED') set({ readOnly: true });
      patchOutgoing(id, { status: 'failed', progress: null, error: messageOf(err) });
    }
  }

  /** One at a time, so messages arrive in the order they were written. */
  function enqueue(id: string): Promise<void> {
    queue = queue.then(() => deliver(id));
    return queue;
  }

  function add(text: string | null, file: UploadFile | null): Promise<void> {
    const id = api.newId();
    set({
      outbox: [...snapshot.outbox, { id, text, file, progress: null, status: 'sending', error: null }],
      warning: null,
    });
    return enqueue(id);
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Reads what is new. Resolves to false when it failed. Never overlaps itself. */
    sync: (): Promise<boolean> => {
      syncing ??= readNew().finally(() => {
        syncing = null;
      });
      return syncing;
    },
    loadOlder: async (): Promise<void> => {
      const oldest = snapshot.messages[0];
      if (!oldest || !snapshot.hasOlder || snapshot.loadingOlder) return;
      set({ loadingOlder: true });
      try {
        const page = await api.page({ before: oldest.seq });
        absorb(page, { hasOlder: page.hasMore });
      } catch (err) {
        noteFailure(err);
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
      patchOutgoing(id, { status: 'sending', error: null });
      return enqueue(id);
    },
    discard: (id: string): void => {
      const item = snapshot.outbox.find((o) => o.id === id);
      if (item?.status !== 'failed') return;
      fileIds.delete(id);
      set({ outbox: snapshot.outbox.filter((o) => o.id !== id) });
    },
    /** Tells the client their messages were seen. Call it while the chat is visible. */
    markSeen: async (): Promise<void> => {
      const newest = snapshot.messages.findLast((m) => !m.mine && m.seq <= cursor)?.seq ?? 0;
      if (marking || newest <= lastReadSeq) return;
      marking = true;
      try {
        lastReadSeq = Math.max(lastReadSeq, (await api.read(newest)).lastReadSeq);
      } catch {
        // The next poll tries again.
      } finally {
        marking = false;
      }
    },
    /** File links expire, so the message is fetched again for a fresh one. */
    freshUrl: async (seq: number): Promise<string | null> => {
      const page = await api.page({ before: seq + 1, limit: 1 });
      return page.messages.find((m) => m.seq === seq)?.attachment?.url ?? null;
    },
    dismissWarning: () => set({ warning: null }),
  };
}
