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
  // Chart.js is a separate file, fetched only on the summary page: it must come from the offline copy
  await page.locator('[data-nav="analytics"]').filter({ visible: true }).click();
  await expect.poll(() => page.locator('#chartTrendsCanvas').evaluate((c: HTMLCanvasElement) =>
    c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0))).toBe(true);
  // Any in-app address falls back to the app shell
  await page.goto(`${site.url}some/page`);
  await expect(page.locator('#view-today')).toBeVisible();
});
