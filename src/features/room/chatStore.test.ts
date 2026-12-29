import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { MessagePage, RoomMessage } from '../../services/models.ts';
import { createChatStore, pollDelay } from './chatStore.ts';

const failure = (status: number, code?: string) => Object.assign(new Error(code ?? 'failed'), { status, code });
const pdf = { uri: 'file:///a.pdf', name: 'a.pdf', type: 'application/pdf' };

/** A server holding one chat, with failures that can be queued up. */
function setup(pageSize = 50) {
  const all: RoomMessage[] = [];
  const byClientId = new Map<string, RoomMessage>();
  const reads: number[] = [];
  const cursors: object[] = [];
  const sends: { content?: string; fileId?: string; clientMessageId: string }[] = [];
  const failSend: { err: unknown; landed: boolean }[] = [];
  const failUpload: unknown[] = [];
  const failPage: unknown[] = [];
  const server = { lastReadSeq: 0, other: 0, readOnly: false, uploads: 0 };
  let ids = 0;

  function put(seq: number, mine: boolean, body: string | null): RoomMessage {
    const m: RoomMessage = {
      id: `m${seq}`, seq, mine, senderRole: mine ? 'lawyer' : 'client', body, maskCategories: [],
      attachment: null, createdAt: '2026-12-29T10:00:00Z',
    };
    all.push(m);
    return m;
  }

  const store = createChatStore({
    page: async (c) => {
      cursors.push(c);
      const err = failPage.shift();
      if (err) throw err;
      let found = [...all].sort((a, b) => a.seq - b.seq);
      const size = c.limit ?? pageSize;
      let hasMore = false;
      if (c.after !== undefined) {
        found = found.filter((m) => m.seq > c.after!);
        hasMore = found.length > size;
        found = found.slice(0, size);
      } else {
        if (c.before !== undefined) found = found.filter((m) => m.seq < c.before!);
        hasMore = found.length > size;
        found = found.slice(-size);
      }
      return {
        messages: found, hasMore, lastReadSeq: server.lastReadSeq, otherLastReadSeq: server.other, unread: 0,
        readOnly: server.readOnly,
      } satisfies MessagePage;
    },
    send: async (m) => {
      sends.push(m);
      const fail = failSend.shift();
      if (fail && !fail.landed) throw fail.err;
      const seq = Math.max(0, ...all.map((x) => x.seq)) + 1;
      const message = byClientId.get(m.clientMessageId) ?? put(seq, true, m.content ?? null);
      byClientId.set(m.clientMessageId, message);
      if (fail) throw fail.err;
      return { message, warning: m.content?.includes('98') ? 'Contact details were hidden' : null, flagged: false };
    },
    upload: async (_file, onProgress) => {
      const err = failUpload.shift();
      if (err) throw err;
      onProgress(0.5);
      server.uploads += 1;
      return { fileId: `f${server.uploads}` };
    },
    read: async (seq) => {
      reads.push(seq);
      server.lastReadSeq = seq;
      return { lastReadSeq: seq };
    },
    newId: () => `c${++ids}`,
  });
  return { store, put, reads, cursors, sends, failSend, failUpload, failPage, server };
}
const bodies = (s: ReturnType<typeof setup>['store']) => s.getSnapshot().messages.map((m) => m.body);

test('polling backs off 10, 20, 40 seconds and no further', () => {
  assert.deepEqual([0, 1, 2, 3, 9].map(pollDelay), [5_000, 10_000, 20_000, 40_000, 40_000]);
});

test('the first read takes the newest page, later reads only what is new', async () => {
  const t = setup(2);
  t.put(1, false, 'a');
  t.put(4, false, 'b');
  t.put(9, false, 'c');
  assert.equal(await t.store.sync(), true);
  assert.deepEqual(bodies(t.store), ['b', 'c']);
  assert.equal(t.store.getSnapshot().hasOlder, true);
  for (const [seq, body] of [[10, 'd'], [12, 'e'], [15, 'f']] as const) t.put(seq, false, body);
  await t.store.sync();
  assert.deepEqual(bodies(t.store), ['b', 'c', 'd', 'e', 'f']);
  assert.deepEqual(t.cursors, [{}, { after: 9 }, { after: 12 }]);
});

test('older pages go above without changing where polling continues', async () => {
  const t = setup(2);
  for (const n of [1, 2, 3, 4, 5]) t.put(n, false, String(n));
  await t.store.sync();
  await t.store.loadOlder();
  assert.deepEqual(bodies(t.store), ['2', '3', '4', '5']);
  await t.store.loadOlder();
  assert.deepEqual(bodies(t.store), ['1', '2', '3', '4', '5']);
  assert.equal(t.store.getSnapshot().hasOlder, false);
  await t.store.sync();
  assert.deepEqual(t.cursors.at(-1), { after: 5 });
});

test("a client's message written just before ours is not skipped", async () => {
  const t = setup();
  t.put(1, false, 'hello');
  await t.store.sync();
  t.put(2, false, 'wait'); // arrives unseen
  await t.store.sendText('reply'); // becomes seq 3
  assert.deepEqual(bodies(t.store), ['hello', 'reply']);
  await t.store.sync();
  assert.deepEqual(bodies(t.store), ['hello', 'wait', 'reply']);
});

test('an unseen message is never marked read because ours is newer', async () => {
  const t = setup();
  t.put(1, false, 'hello');
  await t.store.sync();
  t.put(2, false, 'wait');
  await t.store.sendText('reply');
  await t.store.markSeen();
  assert.deepEqual(t.reads, [1]);
  await t.store.sync();
  await t.store.markSeen();
  await t.store.markSeen();
  assert.deepEqual(t.reads, [1, 2]);
});

test('our own messages are not something to mark read', async () => {
  const t = setup();
  await t.store.sync();
  await t.store.sendText('hi');
  await t.store.sync();
  await t.store.markSeen();
  assert.deepEqual(t.reads, []);
});

test('a resend after a lost answer keeps the id and shows one message', async () => {
  const t = setup();
  await t.store.sync();
  t.failSend.push({ err: failure(0), landed: true });
  await t.store.sendText('once');
  const [out] = t.store.getSnapshot().outbox;
  assert.equal(out.status, 'failed');
  assert.equal(out.text, 'once');
  await t.store.sync(); // the first copy did arrive
  await t.store.retry(out.id);
  assert.deepEqual(bodies(t.store), ['once']);
  assert.deepEqual(t.store.getSnapshot().outbox, []);
  assert.deepEqual(new Set(t.sends.map((s) => s.clientMessageId)).size, 1);
});

test('messages leave in the order they were written, past a failed one', async () => {
  const t = setup();
  await t.store.sync();
  t.failSend.push({ err: failure(429, 'RATE_LIMITED'), landed: false });
  await Promise.all([t.store.sendText('one'), t.store.sendText('two'), t.store.sendText('three')]);
  assert.deepEqual(t.sends.map((s) => s.content), ['one', 'two', 'three']);
  assert.deepEqual(t.store.getSnapshot().outbox.map((o) => [o.text, o.status]), [['one', 'failed']]);
});

test('a file is uploaded once even when its message has to be resent', async () => {
  const t = setup();
  await t.store.sync();
  t.failSend.push({ err: failure(500), landed: false });
  await t.store.sendFile(pdf);
  await t.store.retry(t.store.getSnapshot().outbox[0].id);
  assert.equal(t.server.uploads, 1);
  assert.deepEqual(t.sends.map((s) => s.fileId), ['f1', 'f1']);
  assert.deepEqual(t.store.getSnapshot().outbox, []);
});

test('a file the server no longer has is uploaded again', async () => {
  const t = setup();
  await t.store.sync();
  t.failSend.push({ err: failure(404, 'FILE_NOT_FOUND'), landed: false });
  await t.store.sendFile(pdf);
  await t.store.retry(t.store.getSnapshot().outbox[0].id);
  assert.deepEqual(t.sends.map((s) => s.fileId), ['f1', 'f2']);
});

test('a failed upload sends nothing and can be discarded', async () => {
  const t = setup();
  await t.store.sync();
  t.failUpload.push(failure(415, 'FILE_TYPE'));
  await t.store.sendFile(pdf);
  assert.equal(t.sends.length, 0);
  t.store.discard(t.store.getSnapshot().outbox[0].id);
  assert.deepEqual(t.store.getSnapshot().outbox, []);
});

test('a closed room turns read-only and keeps the unsent text', async () => {
  const t = setup();
  await t.store.sync();
  t.failSend.push({ err: failure(409, 'ROOM_CLOSED'), landed: false });
  await t.store.sendText('late');
  assert.equal(t.store.getSnapshot().readOnly, true);
  assert.equal(t.store.getSnapshot().outbox[0].text, 'late');
});

test('a failed read keeps the messages; losing the order is told apart from being offline', async () => {
  const t = setup();
  t.put(1, false, 'hello');
  await t.store.sync();
  t.failPage.push(failure(0), failure(403, 'NOT_PARTICIPANT'));
  assert.equal(await t.store.sync(), false);
  assert.equal(t.store.getSnapshot().error?.offline, true);
  assert.equal(t.store.getSnapshot().lostAccess, false);
  assert.deepEqual(bodies(t.store), ['hello']);
  await t.store.sync();
  assert.equal(t.store.getSnapshot().lostAccess, true);
});

test('the masking warning is shown until dismissed or the next message', async () => {
  const t = setup();
  await t.store.sync();
  await t.store.sendText('98xxxx');
  assert.equal(t.store.getSnapshot().warning, 'Contact details were hidden');
  await t.store.sendText('ok');
  assert.equal(t.store.getSnapshot().warning, null);
});

test('opening a file asks for exactly that message again', async () => {
  const t = setup();
  t.put(3, false, null).attachment = { name: 'a.pdf', mime: 'application/pdf', url: 'https://fresh' };
  t.put(8, false, 'later');
  assert.equal(await t.store.freshUrl(3), 'https://fresh');
  assert.deepEqual(t.cursors, [{ before: 4, limit: 1 }]);
});
