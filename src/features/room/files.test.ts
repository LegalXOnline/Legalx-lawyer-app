import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MAX_FILE_BYTES, checkFile, deliverOnce } from './files.ts';

const failure = (status: number, code?: string) => Object.assign(new Error(code ?? 'failed'), { status, code });
const pick = (name: string, mimeType?: string, size = 1000) => checkFile({ uri: 'file:///x', name, mimeType, size });
const typeOf = (r: ReturnType<typeof checkFile>) => (r.ok ? r.file.type : null);

test('PDF, JPG and PNG are accepted, by type or by name', () => {
  assert.equal(typeOf(pick('a.pdf', 'application/pdf')), 'application/pdf');
  assert.equal(typeOf(pick('a.jpg', 'image/jpg')), 'image/jpeg');
  assert.equal(typeOf(pick('A.PNG')), 'image/png');
  assert.equal(typeOf(pick('scan.JPEG', 'application/octet-stream')), 'image/jpeg');
});

test('anything else is refused, whatever it is called', () => {
  assert.equal(pick('a.docx').ok, false);
  assert.equal(pick('a.pdf', 'text/html').ok, false);
  assert.equal(pick('noextension').ok, false);
});

test('15 MB is allowed, one byte more or an empty file is not', () => {
  assert.equal(pick('a.pdf', undefined, MAX_FILE_BYTES).ok, true);
  assert.equal(pick('a.pdf', undefined, MAX_FILE_BYTES + 1).ok, false);
  assert.equal(pick('a.pdf', undefined, 0).ok, false);
  assert.equal(checkFile({ uri: 'x', name: 'a.pdf' }).ok, true);
});

function delivery(sendErr: unknown, status: string | Error) {
  const calls = { send: 0, read: 0 };
  return {
    calls,
    deps: {
      send: async () => {
        calls.send += 1;
        if (sendErr) throw sendErr;
      },
      readStatus: async () => {
        calls.read += 1;
        if (status instanceof Error) throw status;
        return status;
      },
    },
  };
}

test('a clean delivery asks nothing more', async () => {
  const d = delivery(null, 'in_progress');
  assert.deepEqual(await deliverOnce({ ...d.deps, unsure: false }), { ok: true });
  assert.deepEqual(d.calls, { send: 1, read: 0 });
});

test('a lost answer counts as delivered when the order says so', async () => {
  for (const err of [failure(0), failure(502), failure(409)]) {
    const d = delivery(err, 'delivered');
    assert.deepEqual(await deliverOnce({ ...d.deps, unsure: false }), { ok: true });
  }
});

test('a retry after a lost answer checks before sending a second copy', async () => {
  const arrived = delivery(null, 'delivered');
  assert.deepEqual(await deliverOnce({ ...arrived.deps, unsure: true }), { ok: true });
  assert.equal(arrived.calls.send, 0);

  const offline = delivery(null, failure(0));
  const result = await deliverOnce({ ...offline.deps, unsure: true });
  assert.equal(result.ok, false);
  assert.equal(offline.calls.send, 0);

  const missing = delivery(null, 'in_progress');
  assert.deepEqual(await deliverOnce({ ...missing.deps, unsure: true }), { ok: true });
  assert.equal(missing.calls.send, 1);
});

test('a refusal is final and shown as sent', async () => {
  const d = delivery(failure(413, 'FILE_TOO_LARGE'), 'in_progress');
  assert.deepEqual(await deliverOnce({ ...d.deps, unsure: false }), { ok: false, error: 'FILE_TOO_LARGE', unsure: false });
  assert.equal(d.calls.read, 0);
});

test('still unknown after asking stays unsure', async () => {
  const d = delivery(failure(0), failure(0));
  const result = await deliverOnce({ ...d.deps, unsure: false });
  assert.equal(!result.ok && result.unsure, true);
});

test('a smaller limit is enforced and named', () => {
  const photo = { uri: 'x', name: 'me.jpg', mimeType: 'image/jpeg' };
  const max = 5 * 1024 * 1024;
  assert.equal(checkFile({ ...photo, size: max }, max).ok, true);
  const refused = checkFile({ ...photo, size: max + 1 }, max);
  assert.match(refused.ok ? '' : refused.error, /largest allowed is 5 MB/);
});
