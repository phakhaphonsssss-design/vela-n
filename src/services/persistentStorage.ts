// Ask the browser not to evict VELA's local data (localStorage + IndexedDB photos) when space runs low.
// The browser decides by itself, so nothing is shown here; failing is fine, the app works the same.
export async function requestPersistentStorage() {
  try {
    if (!navigator.storage?.persist) return;
    if (await navigator.storage.persisted?.()) return;
    await navigator.storage.persist();
  } catch (e) {
    console.warn('Persistent storage notice:', e);
  }
}
