import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MAX_DELIVERY_BYTES, MAX_FILE_BYTES, addPdfs, checkFile, deliverAll, groupVersions } from './files.ts';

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

const file = (name: string, size = 1000, mimeType = 'application/pdf') => ({ uri: `file:///${name}`, name, size, mimeType });
const chosen = (...names: string[]) => {
  const r = addPdfs([], names.map((n) => file(n)));
  assert.ok(r.ok);
  return r.files;
};

test('a delivery takes PDFs up to 20 MB, and nothing else', () => {
  assert.equal(addPdfs([], [file('a.pdf', MAX_DELIVERY_BYTES)]).ok, true);
  const big = addPdfs([], [file('a.pdf', MAX_DELIVERY_BYTES + 1)]);
  assert.match(big.ok ? '' : big.error, /^a\.pdf: .*largest allowed is 20 MB/);
  assert.equal(addPdfs([], [file('a.pdf', 0)]).ok, false);
  const photo = addPdfs(chosen('a.pdf'), [file('b.pdf'), file('c.jpg', 1000, 'image/jpeg')]);
  assert.match(photo.ok ? '' : photo.error, /^c\.jpg: only PDF/);
  assert.equal(addPdfs([], [file('a.docx', 1000, 'application/msword')]).ok, false);
});

test('ten files go in one version, not eleven', () => {
  const ten = chosen(...Array.from({ length: 10 }, (_, i) => `${i}.pdf`));
  assert.equal(ten.length, 10);
  assert.equal(addPdfs(ten, [file('x.pdf')]).ok, false);
});

test('a retry sends only what is missing, and the same files in the same order', async () => {
  const files = chosen('a.pdf', 'b.pdf');
  const uploaded = new Map();
  const sent: string[] = [];
  let broken = true;
  const send = {
    upload: async (f: (typeof files)[number]) => {
      if (f.file.name === 'b.pdf' && broken) throw new Error('offline');
      sent.push(f.file.name);
      return `id-${f.file.name}`;
    },
    deliver: async (ids: string[]) => ids,
  };
  await assert.rejects(deliverAll(files, uploaded, send), /offline/);
  broken = false;
  assert.deepEqual(await deliverAll(files, uploaded, send), ['id-a.pdf', 'id-b.pdf']);
  assert.deepEqual(await deliverAll(files, uploaded, send), ['id-a.pdf', 'id-b.pdf']);
  assert.deepEqual(sent, ['a.pdf', 'b.pdf']);
});

test('nothing is delivered while a file is missing', async () => {
  let delivered = 0;
  const upload = async () => Promise.reject(new Error('refused'));
  await assert.rejects(deliverAll(chosen('a.pdf'), new Map(), { upload, deliver: async () => (delivered += 1) }), /refused/);
  assert.equal(delivered, 0);
});

test('versions are listed newest first', () => {
  const v = (id: string, version: number) => ({ id, version });
  assert.deepEqual(
    groupVersions([v('a', 1), v('c', 2), v('d', 2)]).map((g) => [g.version, g.files.map((f) => f.id)]),
    [[2, ['c', 'd']], [1, ['a']]],
  );
});

test('a smaller limit is enforced and named', () => {
  const photo = { uri: 'x', name: 'me.jpg', mimeType: 'image/jpeg' };
  const max = 5 * 1024 * 1024;
  assert.equal(checkFile({ ...photo, size: max }, max).ok, true);
  const refused = checkFile({ ...photo, size: max + 1 }, max);
  assert.match(refused.ok ? '' : refused.error, /largest allowed is 5 MB/);
});
