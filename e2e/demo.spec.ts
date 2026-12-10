import { test, expect } from '@playwright/test';

test('/?demo=1 opens Demo Mode without sign-in', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

  await page.goto('/?demo=1');
  await expect(page.locator('#demoModeBanner')).toBeVisible();

  // Demo Mode must never write the real app state
  const stored = await page.evaluate(() => localStorage.getItem('vela_life_os_v1'));
  expect(stored).toBeNull();
  expect(errors).toEqual([]);
});
