import { test, expect, openControlled } from './pwaSite';

test('the service worker registers for the whole site', async ({ page, site }) => {
  await page.goto(site.url);
  const sw = await page.evaluate(() => navigator.serviceWorker.ready.then((r) => ({ scope: r.scope, script: r.active!.scriptURL })));
  expect(sw).toEqual({ scope: site.url, script: `${site.url}sw.js` });
});

test('reload without a network still opens the today page with saved data', async ({ page, site }) => {
  await openControlled(page, site.url);
  await page.locator('#inputQuickTodoTitle').fill('งานก่อนเน็ตหลุด');
  await page.locator('#inputQuickTodoTitle').press('Enter');
  await expect(page.locator('#hubTodoListContainer')).toContainText('งานก่อนเน็ตหลุด');

  await site.stop();
  await page.reload();
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('#hubTodoListContainer')).toContainText('งานก่อนเน็ตหลุด');
  // Any in-app address falls back to the app shell
  await page.goto(`${site.url}some/page`);
  await expect(page.locator('#view-today')).toBeVisible();
});
