import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createResource, createSubmitGate, phaseOf } from './resource.ts';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function scripted<T>() {
  const pending: ReturnType<typeof deferred<T>>[] = [];
  const resource = createResource<T>(() => {
    const d = deferred<T>();
    pending.push(d);
    return d.promise;
  });
  return { resource, pending };
}

const offline = Object.assign(new Error('Could not reach LegalX.'), { status: 0 });
const broken = Object.assign(new Error('Server trouble'), { status: 500 });

test('loads, then is ready', async () => {
  const { resource, pending } = scripted<number[]>();
  const done = resource.load();
  assert.equal(phaseOf(resource.getSnapshot()), 'loading');
  pending[0].resolve([1]);
  await done;
  assert.deepEqual(resource.getSnapshot(), { data: [1], error: null, loading: false });
  assert.equal(phaseOf(resource.getSnapshot()), 'ready');
});

test('no answer is offline, any other failure is an error, never an empty list', async () => {
  for (const [err, phase] of [[offline, 'offline'], [broken, 'error']] as const) {
    const { resource, pending } = scripted<number[]>();
    const done = resource.load();
    pending[0].reject(err);
    await done;
    assert.equal(phaseOf(resource.getSnapshot()), phase);
    assert.equal(resource.getSnapshot().data, null);
  }
});

test('a failed refresh keeps the last data and says so', async () => {
  const { resource, pending } = scripted<number[]>();
  let done = resource.load();
  pending[0].resolve([1]);
  await done;
  done = resource.load();
  pending[1].reject(offline);
  await done;
  const snap = resource.getSnapshot();
  assert.deepEqual(snap.data, [1]);
  assert.equal(snap.error?.offline, true);
  assert.equal(phaseOf(snap), 'ready');
});

test('a slow older read cannot overwrite a newer one', async () => {
  const { resource, pending } = scripted<string>();
  const first = resource.load();
  const second = resource.load();
  pending[1].resolve('new');
  await second;
  pending[0].resolve('old');
  await first;
  assert.equal(resource.getSnapshot().data, 'new');
});

test('a read begun before an action cannot undo its result', async () => {
  const { resource, pending } = scripted<string>();
  let done = resource.load();
  pending[0].resolve('new');
  await done;
  done = resource.load();
  resource.mutate(() => 'accepted');
  pending[1].resolve('new');
  await done;
  assert.equal(resource.getSnapshot().data, 'accepted');
  assert.equal(resource.getSnapshot().loading, false);
});

test('mutate before the first answer does nothing', async () => {
  const { resource, pending } = scripted<string>();
  const done = resource.load();
  resource.mutate(() => 'x');
  pending[0].resolve('server');
  await done;
  assert.equal(resource.getSnapshot().data, 'server');
});

test('subscribers hear changes until they leave', async () => {
  const { resource, pending } = scripted<number>();
  let heard = 0;
  const leave = resource.subscribe(() => (heard += 1));
  const done = resource.load();
  pending[0].resolve(1);
  await done;
  assert.equal(heard, 2);
  leave();
  void resource.load();
  assert.equal(heard, 2);
});

test('the submit gate lets one request through at a time', () => {
  const gate = createSubmitGate();
  assert.equal(gate.tryEnter(), true);
  assert.equal(gate.tryEnter(), false);
  gate.leave();
  assert.equal(gate.tryEnter(), true);
});
