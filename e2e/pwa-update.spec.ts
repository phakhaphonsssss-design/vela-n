import { test, expect, openControlled, type Page } from './pwaSite';

// A new deploy must never reload the app by itself (half-typed text would be lost): it shows a bar and waits for
// the user. Uses the real service worker (see pwaSite.ts).

const DRAFT = 'ข้อความที่พิมพ์ค้างอยู่';

function updateBar(page: Page) {
  return page.locator('#appUpdateBar');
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
