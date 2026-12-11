import { test, expect, type Page } from '@playwright/test';

async function expectCleanDemoState(page: Page, errors: string[]) {
  const stored = await page.evaluate(() => localStorage.getItem('vela_life_os_v1'));
  expect(stored).toBeNull();
  expect(errors).toEqual([]);
}

test.describe('Demo mode calendar', () => {
  let errors: string[] = [];

  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/?demo=1');
    await expect(page.locator('#demoModeBanner')).toBeVisible();

    // On mobile the calendar is a tab of the tasks page
    await page.locator('[data-nav="todos"]').filter({ visible: true }).click();
    const calNav = page.locator('[data-nav="calendar"]').filter({ visible: true });
    await expect(calNav).toHaveCount(1);
    await calNav.click();
    await expect(page.locator('#view-calendar')).toBeVisible();
  });

  test('เลือกวันในปฏิทิน แล้วเปิดภาพรวมของวันนั้น', async ({ page }) => {
    const cells = page.locator('#calendarViewport [data-jumpdate-hub]');
    await expect(cells).toHaveCount(42);

    // Pick a day other than the currently selected one: the 10th cell is always in the grid.
    const cell = cells.nth(10);
    const targetDate = await cell.getAttribute('data-jumpdate-hub');
    expect(targetDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await cell.click();

    await expect(page.locator('#view-today')).toBeVisible();
    await expect(page.locator('#view-calendar')).toBeHidden();
    await expect(page.locator('#inputGlobalDate')).toHaveValue(targetDate!);
    await expect(page.locator('#inputMobileDate')).toHaveValue(targetDate!);

    await expectCleanDemoState(page, errors);
  });

  test('สลับมุมมองเดือน/สัปดาห์/วัน และเลื่อนเดือน', async ({ page }) => {
    const viewport = page.locator('#calendarViewport');
    const title = page.locator('#calHeaderTitle');

    const titleBefore = await title.textContent();
    await page.locator('#btnCalNext').click();
    await expect(title).not.toHaveText(titleBefore ?? '');
    await page.locator('#btnCalToday').click();
    await expect(title).toHaveText(titleBefore ?? '');

    await page.locator('.calmode-btn[data-calmode="week"]').click();
    await expect(viewport.getByText('GMT+7')).toBeVisible();
    await expect(viewport.locator('[data-jumpdate-hub]')).toHaveCount(7 + 7 * 8);

    await page.locator('.calmode-btn[data-calmode="day"]').click();
    await expect(viewport.getByText('GMT+7')).toHaveCount(0);
    await expect(viewport.locator('h4')).toBeVisible();

    await page.locator('.calmode-btn[data-calmode="month"]').click();
    await expect(viewport.locator('[data-jumpdate-hub]')).toHaveCount(42);

    await expectCleanDemoState(page, errors);
  });
});
