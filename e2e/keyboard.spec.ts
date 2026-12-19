import { test, expect, type Page } from './fixtures';

// Calendar and dialogs with the keyboard only, and fields that do not make an iPhone zoom.

const focusInside = (page: Page, sel: string) => page.evaluate((s) => document.querySelector(s)!.contains(document.activeElement), sel);
const focusedDay = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement).dataset.jumpdateHub);
const shift = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

async function openDemo(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+07:00'));
  await page.goto('/?demo=1');
  await expect(page.locator('#demoModeBanner')).toBeVisible();
}
async function openView(page: Page, view: string) {
  const nav = page.locator(`[data-nav="${view}"]`).filter({ visible: true });
  if ((await nav.count()) === 0) await page.locator('[data-nav="todos"]').filter({ visible: true }).first().click();
  await nav.first().click();
  await expect(page.locator(`#view-${view}`)).toBeVisible();
}

test('calendar: one Tab stop, arrows move by day and week, past the edge turns the month, Enter opens the day', async ({ page }) => {
  await openDemo(page);
  await openView(page, 'calendar');
  await expect(page.locator('#calendarViewport .cal-day[tabindex="0"]')).toHaveCount(1);
  // Tab from the control just before the grid lands on the selected day
  await page.locator('#calendarViewport .cal-day[tabindex="0"]').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(await focusedDay(page)).toBe('2026-12-19');
  await expect(page.getByRole('button', { name: /^วันเสาร์ที่ 19 ธันวาคม.*กำลังดูอยู่/ })).toBeFocused();

  for (const [key, days] of [['ArrowRight', 1], ['ArrowDown', 7], ['ArrowLeft', -1], ['ArrowUp', -7]] as const) {
    const before = (await focusedDay(page))!;
    await page.keyboard.press(key);
    expect(await focusedDay(page)).toBe(shift(before, days));
  }
  const title = await page.locator('#calHeaderTitle').textContent();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  expect(await focusedDay(page)).toBe('2027-01-16');
  await expect(page.locator('#calHeaderTitle')).not.toHaveText(title!);
  await expect(page.locator('#calendarViewport .cal-day[tabindex="0"]')).toHaveCount(1);

  await page.keyboard.press('Enter');
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('#inputGlobalDate')).toHaveValue('2027-01-16');
  await expect(page.locator('#mainViewTitle')).toBeFocused();
});

test('calendar week view: arrows move between its days', async ({ page }) => {
  await openDemo(page);
  await openView(page, 'calendar');
  await page.locator('[data-calmode="week"]').click();
  await page.locator('#calendarViewport .cal-day[tabindex="0"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight'); // Monday of the next week
  expect(await focusedDay(page)).toBe('2026-12-21');
});

test('every dialog opened from the page keeps Tab inside and gives the focus back', async ({ page }) => {
  await openDemo(page);
  const check = async (openBtn: string, modal: string) => {
    const opener = page.locator(openBtn).filter({ visible: true }).first();
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(modal)).toBeVisible();
    await expect.poll(() => focusInside(page, modal), { message: modal }).toBe(true);
    const stops = await page.locator(modal).evaluate((m) => [...m.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href]')]
      .filter((el) => el.getClientRects().length && !el.matches(':disabled')).length);
    for (const key of ['Shift+Tab', 'Tab', 'Tab']) {
      await page.keyboard.press(key);
      expect(await focusInside(page, modal), `${modal} ${key}`).toBe(true);
    }
    for (let i = 0; i < Math.min(stops, 40) + 1; i++) await page.keyboard.press('Tab');
    expect(await focusInside(page, modal), `${modal} after a full round`).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator(modal)).toBeHidden();
    await expect(opener, modal).toBeFocused();
  };
  await check('#btnQuickNewTracker', '#modalTrackerBuilder');
  await check('#btnOpenWeeklyReview', '#modalWeeklyReview');
  await check('#btnOpenCommandPalette, #btnOpenCommandMobile', '#modalCommandPalette');
  await check('#btnOpenAuthModal, #btnOpenAuthMobile', '#modalAuth');
  await check('#hubTodoListContainer [data-del-task]', '#modalConfirmAction');
  await openView(page, 'todos');
  await check('#btnOpenNewTaskModal', '#modalTaskBuilder');
});

test('after the row that opened a dialog is deleted, the focus goes to the page title', async ({ page }) => {
  await openDemo(page);
  await page.locator('#hubTodoListContainer [data-del-task]').first().focus();
  await page.keyboard.press('Enter');
  await page.locator('#btnExecuteConfirmModal').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#modalConfirmAction')).toBeHidden();
  await expect(page.locator('#mainViewTitle')).toBeFocused();
});

test('a confirmation over the photo dialog returns to the photo dialog', async ({ page }) => {
  await openDemo(page);
  const photo = page.locator('[data-open-lightbox]').first();
  if ((await photo.count()) === 0) {
    await page.locator('#inputPhotoUpload').setInputFiles('public/icon-192.png');
  }
  await photo.click();
  await page.locator('#btnDeleteLightboxPhoto').click();
  await expect(page.locator('#modalConfirmAction')).toBeVisible();
  await page.locator('#btnCancelConfirmModal').click();
  await expect(page.locator('#btnDeleteLightboxPhoto')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#modalPhotoLightbox')).toBeHidden();
  expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-open-lightbox'))).toBe(true);
});

test('pinch zoom is allowed, and on a phone every field is at least 16px', async ({ page }, testInfo) => {
  await openDemo(page);
  expect(await page.locator('meta[name="viewport"]').getAttribute('content')).not.toMatch(/maximum-scale|user-scalable/);
  test.skip(testInfo.project.name !== 'mobile', 'field size is a phone rule');
  for (const view of ['today', 'habits', 'mood', 'todos', 'calendar', 'analytics']) {
    await openView(page, view);
    // Dialog fields are in the document too, so hidden ones are checked as well
    const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type="checkbox"]):not([type="file"]), select, textarea')]
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => el.id || el.outerHTML.slice(0, 80)));
    expect(small, view).toEqual([]);
  }
});
