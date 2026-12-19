import { test as base, expect, type Page } from './fixtures';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import type { AddressInfo } from 'node:net';

export { expect };
export type { Page };

// For tests that need the real service worker: each one serves dist/ from its own little server, which can
// "deploy" a new version and can go away (offline).

const DIST = join(process.cwd(), 'dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};

export type Site = { url: string; deploy: () => void; stop: () => Promise<void> };

/** A changed precache revision of index.html is what a real deploy looks like to the browser. */
function withVersion(sw: string, version: number) {
  const entry = /\{[^{}]*"?url"?:\s*"index\.html"[^{}]*\}/;
  const changed = sw.replace(entry, (e) => e.replace(/("?revision"?:\s*")/, `$1v${version}-`));
  if (changed === sw) throw new Error('sw.js format changed: update this test');
  return changed;
}

export const test = base.extend<{ site: Site; blockExternal: void }>({
  // Not context.route(): while it is on, a new service worker hangs in "activating" and Reload may never finish
  blockExternal: [async ({}, use) => use(), { auto: true }],
  // Same goal as blockExternal in fixtures.ts (no internet), done by the browser's DNS instead
  launchOptions: [{ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'] }, { scope: 'worker', option: true }],
  serviceWorkers: 'allow',
  site: async ({}, use) => {
    let version = 1;
    const server = createServer(async (req, res) => {
      const path = new URL(req.url!, 'http://x').pathname;
      const file = normalize(join(DIST, path === '/' ? 'index.html' : path));
      try {
        if (!file.startsWith(DIST)) throw new Error('outside dist');
        let body: Buffer | string = await readFile(file);
        if (file.endsWith('index.html')) {
          body = body.toString().replace('<head>', `<head><meta name="e2e-version" content="${version}">`);
        } else if (file.endsWith('sw.js')) {
          body = withVersion(body.toString(), version);
        }
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const stop = async () => {
      if (!server.listening) return;
      const closed = new Promise((resolve) => server.close(resolve));
      server.closeAllConnections();
      await closed;
    };
    await use({ url: `http://localhost:${(server.address() as AddressInfo).port}/`, deploy: () => { version++; }, stop });
    await stop();
  },
});
/** Open the app the way a returning user does: already controlled by the installed service worker. */
export async function openControlled(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect(page.locator('#view-today')).toBeVisible();
}
