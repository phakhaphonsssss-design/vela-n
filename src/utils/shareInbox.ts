// Photos shared from another app (Android share sheet). The service worker receives the POST and puts the files
// in a temporary cache; the app takes them out once. Used by both sides: no DOM, no service worker globals.

/** Same address as share_target in vite.config.ts and the redirect in vercel.json (used when no service worker answers). */
export const SHARE_PATH = '/share-target';
export const SHARE_FIELD = 'photos';
export const SHARE_CACHE = 'vela-shared-photos';

/** Stores the shared photos (replacing any left from before) and returns the address the app should open next. */
export async function receiveSharedPhotos(request: Request, storage: CacheStorage): Promise<string> {
  try {
    await storage.delete(SHARE_CACHE);
    const form = await request.formData();
    const photos = form.getAll(SHARE_FIELD).filter((f): f is File => typeof f !== 'string' && f.type.startsWith('image/') && f.size > 0);
    if (!photos.length) return '/?action=share-failed';
    const cache = await storage.open(SHARE_CACHE);
    for (const [i, photo] of photos.entries()) {
      await cache.put(`${SHARE_PATH}/${i}`, new Response(photo, { headers: { 'content-type': photo.type } }));
    }
    return '/?action=photo';
  } catch {
    // Unreadable form or no storage left: do not keep half of the photos
    await storage.delete(SHARE_CACHE).catch(() => {});
    return '/?action=share-failed';
  }
}

/** Returns the photos waiting in the temporary cache and empties it. */
export async function takeSharedPhotos(storage: CacheStorage): Promise<Blob[]> {
  if (!(await storage.has(SHARE_CACHE))) return [];
  const cache = await storage.open(SHARE_CACHE);
  const photos: Blob[] = [];
  for (const key of await cache.keys()) {
    const stored = await cache.match(key);
    if (stored) photos.push(await stored.blob());
  }
  await storage.delete(SHARE_CACHE);
  return photos;
}
