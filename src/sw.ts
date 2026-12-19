// Service worker. Keeps the app usable offline; the page decides when a new version takes over
// (src/ui/appUpdate.ts sends SKIP_WAITING after the user presses Reload), so never call skipWaiting() on install
// or clientsClaim() here.
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { receiveSharedPhotos, SHARE_PATH } from './utils/shareInbox';

declare const self: ServiceWorkerGlobalScope;

const YEAR_SECONDS = 60 * 60 * 24 * 365;

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Every in-app address opens the app shell
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// Photos shared from another app (share_target in the manifest): keep them, then open the app to confirm
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && url.pathname === SHARE_PATH,
  async ({ request }) => Response.redirect(await receiveSharedPhotos(request, caches), 303),
  'POST'
);

function cacheFonts(origin: RegExp, cacheName: string, maxEntries: number) {
  registerRoute(
    origin,
    new CacheFirst({
      cacheName,
      plugins: [
        new ExpirationPlugin({ maxEntries, maxAgeSeconds: YEAR_SECONDS }),
        new CacheableResponsePlugin({ statuses: [0, 200] }),
      ],
    })
  );
}
cacheFonts(/^https:\/\/fonts\.googleapis\.com\/.*/i, 'google-fonts-cache', 12);
cacheFonts(/^https:\/\/fonts\.gstatic\.com\/.*/i, 'gstatic-fonts-cache', 20);
