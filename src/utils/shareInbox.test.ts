import assert from 'node:assert/strict';
import test from 'node:test';
import { receiveSharedPhotos, SHARE_CACHE, SHARE_FIELD, takeSharedPhotos } from './shareInbox';

/** The parts of CacheStorage the inbox uses. `failOnPut`: the n-th write fails, like a full disk. */
function fakeStorage(failOnPut = Infinity) {
  const stores = new Map<string, Map<string, Response>>();
  let puts = 0;
  return {
    has: async (name: string) => stores.has(name),
    delete: async (name: string) => stores.delete(name),
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        put: async (key: string, res: Response) => {
          if (++puts >= failOnPut) throw new Error('QuotaExceededError');
          store.set(key, res);
        },
        keys: async () => [...store.keys()],
        match: async (key: string) => store.get(key),
      };
    },
  } as unknown as CacheStorage;
}

function share(...files: (File | string)[]) {
  const body = new FormData();
  for (const f of files) body.append(SHARE_FIELD, f);
  return new Request('https://vela.test/share-target', { method: 'POST', body });
}
const photo = (text: string, type = 'image/jpeg') => new File([text], 'รูปทะเล.jpg', { type });

test('shared photos are kept in order until the app takes them, once', async () => {
  const storage = fakeStorage();
  assert.equal(await receiveSharedPhotos(share(photo('a'), photo('b', 'image/png')), storage), '/?action=photo');
  const taken = await takeSharedPhotos(storage);
  assert.deepEqual(await Promise.all(taken.map((b) => b.text())), ['a', 'b']);
  assert.deepEqual(taken.map((b) => b.type), ['image/jpeg', 'image/png']);
  assert.equal(await storage.has(SHARE_CACHE), false);
  assert.deepEqual(await takeSharedPhotos(storage), []);
});

test('a new share replaces photos nobody took', async () => {
  const storage = fakeStorage();
  await receiveSharedPhotos(share(photo('old 1'), photo('old 2')), storage);
  await receiveSharedPhotos(share(photo('new')), storage);
  assert.deepEqual(await Promise.all((await takeSharedPhotos(storage)).map((b) => b.text())), ['new']);
});

test('nothing usable in the share: the app is told it failed', async () => {
  const storage = fakeStorage();
  for (const req of [share(), share('just text'), share(photo('x', 'application/pdf')), share(photo(''))]) {
    assert.equal(await receiveSharedPhotos(req, storage), '/?action=share-failed');
  }
  assert.equal(await storage.has(SHARE_CACHE), false);
});

test('a full disk or an unreadable request fails cleanly and leaves nothing behind', async () => {
  const full = fakeStorage(2);
  assert.equal(await receiveSharedPhotos(share(photo('a'), photo('b')), full), '/?action=share-failed');
  assert.equal(await full.has(SHARE_CACHE), false);
  const broken = new Request('https://vela.test/share-target', { method: 'POST', body: 'not a form' });
  assert.equal(await receiveSharedPhotos(broken, fakeStorage()), '/?action=share-failed');
});
