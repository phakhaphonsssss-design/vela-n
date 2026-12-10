import { test, expect, type Page } from '@playwright/test';

// The browser's real install prompt can't be triggered in a test, so dispatch a stand-in
// `beforeinstallprompt` event that records whether the app called prompt().

let errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('/?demo=1');
  await expect(page.locator('#demoModeBanner')).toBeVisible();
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

async function fireInstallPrompt(page: Page, outcome: 'accepted' | 'dismissed') {
  await page.evaluate((choice) => {
    const ev = new Event('beforeinstallprompt', { cancelable: true }) as any;
    (window as any).__promptCalls = 0;
    ev.prompt = () => { (window as any).__promptCalls++; };
    ev.userChoice = Promise.resolve({ outcome: choice });
    window.dispatchEvent(ev);
  }, outcome);
}

test('install prompt shows the banner, and the banner install button uses the native prompt', async ({ page }) => {
  const banner = page.locator('#pwaInstallBanner');
  await expect(banner).toBeHidden();
  await fireInstallPrompt(page, 'accepted');
  await expect(banner).toBeVisible();

  await page.locator('#btnInstallFromBanner').click();
  await expect.poll(() => page.evaluate(() => (window as any).__promptCalls)).toBe(1);
  await expect(banner).toBeHidden();
});

test('dismissing the install banner hides it for the session', async ({ page }) => {
  await fireInstallPrompt(page, 'dismissed');
  await expect(page.locator('#pwaInstallBanner')).toBeVisible();
  await page.locator('#btnDismissInstallBanner').click();
  await expect(page.locator('#pwaInstallBanner')).toBeHidden();
  expect(await page.evaluate(() => sessionStorage.getItem('vela_install_banner_dismissed'))).toBe('1');

  // A later prompt event in the same session keeps the banner hidden
  await fireInstallPrompt(page, 'dismissed');
  await expect(page.locator('#installNativePromptBox')).toBeAttached();
  await expect(page.locator('#pwaInstallBanner')).toBeHidden();
});

test('desktop install button opens the install guide with the native install box', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the header install button is desktop only');
  await fireInstallPrompt(page, 'dismissed');
  await page.locator('#btnInstallAppDesktop').click();
  await expect(page.locator('#modalInstallApp')).toBeVisible();
  await expect(page.locator('#installNativePromptBox')).toBeVisible();
  await page.locator('#btnCloseInstallModal').click();
  await expect(page.locator('#modalInstallApp')).toBeHidden();
});
