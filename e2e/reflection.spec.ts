import { test, expect, type Page } from '@playwright/test';

async function expectCleanDemoState(page: Page, errors: string[]) {
  const stored = await page.evaluate(() => localStorage.getItem('vela_life_os_v1'));
  expect(stored).toBeNull();
  expect(errors).toEqual([]);
}

test.describe('Demo mode daily reflection', () => {
  let errors: string[] = [];

  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/?demo=1');
    await expect(page.locator('#demoModeBanner')).toBeVisible();
    await expect(page.locator('#view-today')).toBeVisible();
  });

  test('เลือกปัจจัยแวดล้อม + บันทึกเรื่องดีของวัน แล้วค่ายังอยู่หลังสลับวัน', async ({ page }) => {
    const win = 'E2E เรื่องดีวันนี้';
    const factorBtn = page.locator('.biofactor-btn').first();
    await factorBtn.scrollIntoViewIfNeeded();

    // Make sure the first factor starts unselected, then select it.
    if (/bg-indigo-600/.test((await factorBtn.getAttribute('class')) ?? '')) {
      await factorBtn.click();
      await expect(factorBtn).not.toHaveClass(/bg-indigo-600/);
    }
    await factorBtn.click();
    await expect(factorBtn).toHaveClass(/bg-indigo-600/);

    await page.locator('#inputDailyWin').fill(win);
    await page.locator('#btnSaveDailyReflection').click();
    await expect(page.locator('#toastContainer')).toContainText('บันทึกปัจจัยแวดล้อม');

    // Leave the day and come back: the card is re-rendered from state.
    const yesterday = page.locator('[data-quickday="-1"]').filter({ visible: true }).first();
    const today = page.locator('[data-quickday="0"]').filter({ visible: true }).first();
    await yesterday.click();
    await expect(page.locator('#inputDailyWin')).not.toHaveValue(win);
    await today.click();
    await expect(page.locator('#inputDailyWin')).toHaveValue(win);
    await expect(factorBtn).toHaveClass(/bg-indigo-600/);

    await expectCleanDemoState(page, errors);
  });
});
