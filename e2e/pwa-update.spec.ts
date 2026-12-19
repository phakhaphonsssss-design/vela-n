import { test as base, expect, type Page } from './fixtures';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import type { AddressInfo } from 'node:net';

// A new deploy must never reload the app by itself (half-typed text would be lost): it shows a bar and waits for
// the user. Uses the real service worker, so each test serves dist/ from its own little server that can "deploy".

const DIST = join(process.cwd(), 'dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};
const DRAFT = 'ข้อความที่พิมพ์ค้างอยู่';

type Site = { url: string; deploy: () => void };

const test = base.extend<{ site: Site; blockExternal: void }>({
  // Not context.route(): while it is on, a new service worker hangs in "activating" and Reload may never finish
  blockExternal: [async ({}, use) => use(), { auto: true }],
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
          // A changed precache revision is what a real deploy looks like to the browser
          body = body.toString().replace(/(url:"index\.html",revision:")/, `$1v${version}-`);
          if (!body.includes(`"v${version}-`)) throw new Error('sw.js format changed: update this test');
        }
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    await use({ url: `http://localhost:${(server.address() as AddressInfo).port}/`, deploy: () => { version++; } });
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  },
});
test.use({
  serviceWorkers: 'allow',
  // Same goal as blockExternal in fixtures.ts (no internet), done by the browser's DNS instead
  launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'] },
});

function updateBar(page: Page) {
  return page.locator('#appUpdateBar');
}

/** Open the app the way a returning user does: already controlled by the installed service worker. */
async function openControlled(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect(page.locator('#view-today')).toBeVisible();
}

async function typeDraft(page: Page) {
  await page.locator('#inputDailyWin').fill(DRAFT);
  await page.evaluate(() => { (window as any).__sameDocument = true; });
}

async function expectUntouched(page: Page) {
  expect(await page.evaluate(() => (window as any).__sameDocument)).toBe(true);
  await expect(page.locator('#inputDailyWin')).toHaveValue(DRAFT);
}

/** Ask the browser to look for a new version (it does this itself on navigation / every 24 h). */
async function checkForUpdate(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.update()).then(() => {})).catch(() => {});
}

function version(page: Page) {
  return page.locator('meta[name="e2e-version"]').getAttribute('content');
}

test('first visit and normal reloads show no update bar', async ({ page, site }) => {
  await openControlled(page, site.url);
  await checkForUpdate(page);
  await page.waitForTimeout(1000);
  await expect(updateBar(page)).toHaveCount(0);
});

test('a new version shows the bar and keeps half-typed text until Reload is pressed', async ({ page, site }) => {
  await openControlled(page, site.url);
  await typeDraft(page);
  site.deploy();
  await checkForUpdate(page);

  await page.waitForTimeout(1500);
  await expectUntouched(page);
  await expect(updateBar(page)).toBeVisible();
  await expect(updateBar(page)).toContainText('มีเวอร์ชันใหม่');
  expect(await version(page)).toBe('1');

  await updateBar(page).getByRole('button', { name: 'รีโหลด' }).click();
  await expect.poll(() => version(page).catch(() => null)).toBe('2');
  await expect(page.locator('#view-today')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(updateBar(page)).toHaveCount(0);
});

test('Reload in one tab leaves the other tab alone', async ({ page, context, site }) => {
  await openControlled(page, site.url);
  const other = await context.newPage();
  await openControlled(other, site.url);
  await typeDraft(other);
  site.deploy();
  await checkForUpdate(page);
  await expect(updateBar(page)).toBeVisible();
  await expect(updateBar(other)).toBeVisible();

  await page.bringToFront();
  await updateBar(page).getByRole('button', { name: 'รีโหลด' }).click();
  await expect.poll(() => version(page).catch(() => null)).toBe('2');

  await other.bringToFront();
  await other.waitForTimeout(1000);
  await expectUntouched(other);
  await updateBar(other).getByRole('button', { name: 'รีโหลด' }).click();
  await expect.poll(() => version(other).catch(() => null)).toBe('2');
});

test('Later hides the bar, and it returns the next time the app opens', async ({ page, site }) => {
  await openControlled(page, site.url);
  await typeDraft(page);
  site.deploy();
  await checkForUpdate(page);
  await updateBar(page).getByRole('button', { name: 'ไว้ทีหลัง' }).click();
  await expect(updateBar(page)).toHaveCount(0);
  await expectUntouched(page);

  await page.reload();
  await expect(updateBar(page)).toBeVisible();
});
