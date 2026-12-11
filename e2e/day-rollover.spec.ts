import { test, expect, type Page } from '@playwright/test';

// "Today" must follow the clock while the app stays open past midnight, and when it is reopened the next day.
// Real-data mode (no `?demo=1`). The browser clock is faked; times are Asia/Bangkok (see playwright.config.ts).

const BEFORE_MIDNIGHT = new Date('2026-12-11T23:58:00+07:00');
const AFTER_MIDNIGHT = new Date('2026-12-12T00:03:00+07:00');
const OLD_DAY = '2026-12-11';
const NEW_DAY = '2026-12-12';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: BEFORE_MIDNIGHT });
  await page.goto('/');
  await expect(selectedDay(page)).toHaveValue(OLD_DAY);
});

function selectedDay(page: Page) {
  // Both date inputs always hold the selected day; the sidebar one is only hidden by CSS on mobile
  return page.locator('#inputGlobalDate');
}

/** The phone wakes up after midnight: the date jumped, no timer ran, then the app comes back to the front. */
async function comeBackAfterMidnight(page: Page, via: 'visibilitychange' | 'focus' = 'visibilitychange') {
  await page.clock.setSystemTime(AFTER_MIDNIGHT);
  await page.evaluate((type) => {
    (type === 'focus' ? window : document).dispatchEvent(new Event(type));
  }, via);
}

function readStored(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('vela_life_os_v1') || 'null'));
}

for (const via of ['visibilitychange', 'focus'] as const) {
  test(`coming back after midnight (${via}) moves to the new day and logs go there`, async ({ page }) => {
    await comeBackAfterMidnight(page, via);
    await expect(selectedDay(page)).toHaveValue(NEW_DAY);
    await expect(page.locator('#badgeSelectedDayStatus')).toHaveText('วันนี้');

    await page.locator('#dailyTrackersList [data-trk-inc]').first().click();
    const { logs } = await readStored(page);
    expect(Object.keys(logs[NEW_DAY])).toHaveLength(1);
    // Rendering leaves an empty entry for the old day; nothing may be logged in it
    expect(logs[OLD_DAY] || {}).toEqual({});
  });
}

test('staying on screen past midnight moves to the new day by itself', async ({ page }) => {
  await page.clock.fastForward('05:00');
  await expect(selectedDay(page)).toHaveValue(NEW_DAY);
});

test('a past day being viewed stays put, but "today" now means the new day', async ({ page }) => {
  await page.locator('[data-quickday="-2"]').first().evaluate((el: HTMLElement) => el.click());
  await expect(selectedDay(page)).toHaveValue('2026-12-09');

  await comeBackAfterMidnight(page);
  await expect(selectedDay(page)).toHaveValue('2026-12-09');

  await page.locator('[data-quickday="0"]').first().evaluate((el: HTMLElement) => el.click());
  await expect(selectedDay(page)).toHaveValue(NEW_DAY);
});

test('unsaved writing is kept for the day it was written, then the day moves on', async ({ page }) => {
  await page.locator('#inputDailyWin').fill('เขียนค้างไว้ตอน 23:58');
  await comeBackAfterMidnight(page);
  await expect(page.locator('#inputDailyWin')).toHaveValue('เขียนค้างไว้ตอน 23:58');
  await expect(selectedDay(page)).toHaveValue(OLD_DAY);

  await page.locator('#btnSaveDailyReflection').click();
  expect((await readStored(page)).reflections[OLD_DAY].win).toBe('เขียนค้างไว้ตอน 23:58');

  await page.clock.fastForward('02:00');
  await expect(selectedDay(page)).toHaveValue(NEW_DAY);
  await expect(page.locator('#inputDailyWin')).toHaveValue('');
});

test('an open dialog is not disturbed at midnight', async ({ page }) => {
  await page.locator('#btnOpenAuthModal, #btnOpenAuthMobile').filter({ visible: true }).first().click();
  await comeBackAfterMidnight(page);
  await expect(selectedDay(page)).toHaveValue(OLD_DAY);
  await page.locator('#btnCloseAuthModal').click();
  await page.clock.fastForward('02:00');
  await expect(selectedDay(page)).toHaveValue(NEW_DAY);
});

test('reopening the app the next day starts on the new day, not the saved one', async ({ page }) => {
  await page.locator('#dailyTrackersList [data-trk-inc]').first().click();
  expect((await readStored(page)).selectedDate).toBe(OLD_DAY);

  await page.clock.setSystemTime(AFTER_MIDNIGHT);
  await page.reload();
  await expect(selectedDay(page)).toHaveValue(NEW_DAY);
  // Yesterday's log is still there
  expect(Object.keys((await readStored(page)).logs[OLD_DAY])).toHaveLength(1);
});

test('leaving demo after midnight lands on the new day', async ({ page }) => {
  await page.locator('#btnTryDemoMode').click();
  await comeBackAfterMidnight(page);
  await page.locator('#btnExitDemoMode').filter({ visible: true }).click();
  await expect(page.locator('#demoModeBanner')).toBeHidden();
  await expect(selectedDay(page)).toHaveValue(NEW_DAY);
});
