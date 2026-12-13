import { test as base, expect } from '@playwright/test';

export { expect };
export type { Page } from '@playwright/test';

// Tests must not depend on the internet: fonts and Firebase requests that leave the site get an empty reply.
// An empty 200, not an abort: a failed request logs a console error, which several specs treat as a failure.
// A run against a deployed site (playwright.prod.config.ts) keeps the network and every console error:
// broken fonts or Firebase settings are what that run is there to find.
export const test = base.extend<{ blockExternal: void }>({
  blockExternal: [async ({ context, baseURL }, use) => {
    const own = new Set(['localhost', '127.0.0.1']);
    if (!own.has(new URL(baseURL!).hostname)) return use();
    await context.route((url) => url.protocol.startsWith('http') && !own.has(url.hostname), (route) =>
      route.fulfill({
        status: 200,
        contentType: route.request().resourceType() === 'stylesheet' ? 'text/css' : 'text/plain',
        // Firestore sends credentials, so the browser refuses a wildcard origin here
        headers: {
          'access-control-allow-origin': route.request().headers().origin ?? '*',
          'access-control-allow-credentials': 'true',
        },
        body: '',
      }));
    // Cut off, Firestore and the app's start-up check (src/firebase.ts) report "offline" as console errors.
    // Those two are expected here; every other error still counts.
    await context.addInitScript((expected) => {
      const log = console.error;
      console.error = (...args: unknown[]) => {
        const text = args.join(' ');
        if (!expected.some((part) => text.includes(part))) log.apply(console, args);
      };
    }, ['Could not reach Cloud Firestore backend', 'Please check your Firebase configuration.']);
    await use();
  }, { auto: true }],
});
