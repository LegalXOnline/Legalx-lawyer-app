import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ConsultMessageRow, ConsultThread } from '../../services/consultations.service';
import { createConsultChat } from './consultChat.ts';

const T0 = Date.parse('2026-12-29T10:00:00.000Z');
const fail = (status: number, code?: string, body?: object) => Object.assign(new Error('Did not work'), { status, code, body });
const file = { uri: 'file://a.pdf', name: 'a.pdf', type: 'application/pdf' };

function setup() {
  const rows: ConsultMessageRow[] = [];
  let id = 0;
  const s = {
    rows,
    now: T0,
    thread: { startedAt: new Date(T0 - 60_000).toISOString(), endedAt: null, status: 'in_progress', secondsRemaining: 240, heldMinutes: 5, exhausted: false } as Partial<ConsultThread>,
    threadError: null as unknown,
    sendError: null as unknown,
    /** The message is stored, but its answer never arrives. */
    loseAnswer: false,
    sent: 0,
    uploads: 0,
    pageSize: 500,
    row(content: string | null, sender = 'client', consultation = 'c1', path: string | null = null): ConsultMessageRow {
      id += 1;
      const m = {
        id: `m${id}`, sender_id: sender, content, created_at: new Date(T0 + id * 1000).toISOString(),
        consultation_id: consultation, attachment_url: path, attachment_name: path ? 'a.pdf' : null,
      };
      rows.push(m);
      return m;
    },
  };
  let local = 0;
  const chat = createConsultChat('c1', {
    thread: async (before) => {
      if (s.threadError) throw s.threadError;
      const until = before ? rows.findIndex((r) => r.id === before) : rows.length;
      const from = Math.max(0, until - s.pageSize);
      return { messages: rows.slice(from, until), hasMore: from > 0, selfId: 'me', graceSecondsRemaining: 0, ...s.thread } as ConsultThread;
    },
    send: async (m) => {
      s.sent += 1;
      if (s.sendError) throw s.sendError;
      const row = s.row(m.content ?? null, 'me', 'c1', m.attachmentUrl ?? null);
      if (s.loseAnswer) throw fail(0);
      return row;
    },
    upload: async (_f, onProgress) => {
      s.uploads += 1;
      onProgress(1);
      return { path: `chat/c1/${s.uploads}.pdf`, name: 'a.pdf', size: 10 };
    },
    end: async () => ({ durationSeconds: 75 }),
    newId: () => `local-${(local += 1)}`,
    now: () => s.now,
  });
  return { s, chat, view: chat.getSnapshot };
}

test('tells sides and earlier sessions apart', async () => {
  const { s, chat, view } = setup();
  s.row('Last week', 'client', 'c0');
  s.row('Hello', 'me');
  await chat.sync();
  assert.deepEqual(view().lines.map((l) => [l.body, l.mine, l.consultationId]), [
    ['Last week', false, 'c0'],
    ['Hello', true, 'c1'],
  ]);
  assert.equal(view().phase, 'live');
  assert.equal(view().elapsed, 60);
  assert.equal(view().remaining, 240);
});

test('the clock runs between reads and stops when the time is used', async () => {
  const { s, chat, view } = setup();
  await chat.sync();
  s.now += 10_000;
  chat.tick();
  assert.equal(view().elapsed, 70);
  assert.equal(view().remaining, 230);
  s.now += 900_000;
  chat.tick();
  assert.equal(view().elapsed, 300);
  assert.equal(view().remaining, 0);
});

test('nothing is billed while the client is still on the way', async () => {
  const { s, chat, view } = setup();
  s.thread.startedAt = null;
  await chat.sync();
  assert.equal(view().phase, 'waiting');
  assert.equal(view().elapsed, null);
});

test('a sent message appears once', async () => {
  const { chat, view } = setup();
  await chat.sync();
  await chat.sendText('  Hi  ');
  await chat.sync();
  assert.deepEqual(view().lines.map((l) => l.body), ['Hi']);
  assert.equal(view().outbox.length, 0);
});

test('a lost answer is found on the next read instead of being sent twice', async () => {
  const { s, chat, view } = setup();
  await chat.sync();
  s.loseAnswer = true;
  await chat.sendText('Hi');
  assert.equal(view().outbox[0]?.status, 'failed');
  s.loseAnswer = false;
  await chat.retry(view().outbox[0]!.id);
  assert.equal(s.sent, 1);
  assert.equal(view().outbox.length, 0);
  assert.deepEqual(view().lines.map((l) => l.body), ['Hi']);
});

test('the same words said earlier are not mistaken for the lost message', async () => {
  const { s, chat, view } = setup();
  s.row('Hi', 'me');
  await chat.sync();
  s.sendError = fail(0);
  await chat.sendText('Hi');
  s.sendError = null;
  await chat.sync();
  assert.equal(view().outbox.length, 1);
  await chat.retry(view().outbox[0]!.id);
  assert.equal(s.sent, 2);
  assert.equal(view().lines.length, 2);
});

test('while still offline a retry does not send blindly', async () => {
  const { s, chat, view } = setup();
  await chat.sync();
  s.loseAnswer = true;
  await chat.sendText('Hi');
  s.threadError = fail(0);
  await chat.retry(view().outbox[0]!.id);
  assert.equal(s.sent, 1);
  assert.equal(view().outbox.length, 1);
  assert.equal(view().error?.offline, true);
});

test('a retried file is not uploaded again', async () => {
  const { s, chat, view } = setup();
  await chat.sync();
  s.sendError = fail(503);
  await chat.sendFile(file);
  s.sendError = null;
  await chat.retry(view().outbox[0]!.id);
  assert.equal(s.uploads, 1);
  assert.equal(view().lines[0]?.attachment?.path, 'chat/c1/1.pdf');
});

test('running out of time pauses the chat, and ending closes it', async () => {
  const { s, chat, view } = setup();
  await chat.sync();
  s.sendError = fail(402, 'BALANCE_EXHAUSTED', { closed: false });
  await chat.sendText('Hi');
  assert.equal(view().outOfTime, true);
  assert.equal(view().phase, 'live');
  s.sendError = fail(409);
  await chat.retry(view().outbox[0]!.id);
  assert.equal(view().phase, 'ended');
});

test('a consultation closed by the other side is shown with its length', async () => {
  const { s, chat, view } = setup();
  s.thread = { ...s.thread, status: 'completed', endedAt: new Date(T0 + 30_000).toISOString() };
  await chat.sync();
  assert.equal(view().phase, 'ended');
  assert.equal(view().elapsed, 90);
});

test('ending shows what the server billed', async () => {
  const { chat, view } = setup();
  await chat.sync();
  await chat.end();
  assert.equal(view().phase, 'ended');
  assert.equal(view().elapsed, 75);
});

test('a chat that belongs to someone else says so', async () => {
  const { s, chat, view } = setup();
  s.threadError = fail(403);
  assert.equal(await chat.sync(), false);
  assert.equal(view().lost, true);
});

test('older messages load a page at a time, and a later read does not forget them', async () => {
  const { s, chat, view } = setup();
  for (let i = 1; i <= 5; i++) s.row(String(i));
  s.pageSize = 2;
  const bodies = () => view().lines.map((l) => l.body).join('');
  await chat.sync();
  assert.equal(bodies(), '45');
  assert.equal(view().hasOlder, true);
  await chat.loadOlder();
  await chat.loadOlder();
  assert.equal(bodies(), '12345');
  assert.equal(view().hasOlder, false);
  s.row('6');
  await chat.sync();
  assert.equal(bodies(), '123456');
  assert.equal(view().hasOlder, false);
});

test('more than a page of new messages leaves no silent gap', async () => {
  const { s, chat, view } = setup();
  s.pageSize = 2;
  s.row('1');
  await chat.sync();
  for (const n of ['2', '3', '4']) s.row(n);
  await chat.sync();
  assert.deepEqual(view().lines.map((l) => l.body), ['3', '4']);
  assert.equal(view().hasOlder, true);
  await chat.loadOlder();
  assert.deepEqual(view().lines.map((l) => l.body), ['1', '2', '3', '4']);
});
