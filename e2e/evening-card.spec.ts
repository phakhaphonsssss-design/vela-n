import { test, expect, type Page } from './fixtures';

const card = (page: Page) => page.locator('#eveningCard');
async function openAt(page: Page, time: string) {
  await page.clock.setFixedTime(new Date(time));
  await page.goto('/');
  await expect(page.locator('#view-today')).toBeVisible();
}

test('no card before 20:00; after 20:00 it offers the mood sheet and leaves once a mood is saved', async ({ page }) => {
  await openAt(page, '2026-12-19T19:59:00+07:00');
  await expect(card(page)).toBeHidden();

  await openAt(page, '2026-12-19T20:00:00+07:00');
  await expect(card(page)).toContainText('วันนี้เป็นยังไงบ้าง');
  await card(page).getByRole('button', { name: 'บันทึก' }).click();
  await page.locator('[data-quick-emotion="tired"]').click();
  await page.locator('#btnSaveQuickMood').click();
  await expect(card(page)).toBeHidden();
  await page.reload();
  await expect(page.locator('#heroMoodMainTitle')).toContainText('เหนื่อยล้า');
  await expect(card(page)).toBeHidden();
});

test('"not today" hides it until midnight, and it can come back the next evening', async ({ page }) => {
  await openAt(page, '2026-12-19T21:00:00+07:00');
  await card(page).getByRole('button', { name: 'ไม่ใช่วันนี้' }).click();
  await expect(card(page)).toBeHidden();
  await openAt(page, '2026-12-19T23:30:00+07:00');
  await expect(card(page)).toBeHidden();
  await openAt(page, '2026-12-20T20:30:00+07:00');
  await expect(card(page)).toBeVisible();
});

test('only for today, and never in demo mode', async ({ page }) => {
  await openAt(page, '2026-12-19T21:00:00+07:00');
  const date = page.locator('#inputGlobalDate, #inputMobileDate').filter({ visible: true });
  await date.fill('2026-12-18');
  await date.dispatchEvent('change');
  await expect(card(page)).toBeHidden();
  await page.goto('/?demo=1');
  await expect(page.locator('#demoModeBanner')).toBeVisible();
  await expect(card(page)).toBeHidden();
});
