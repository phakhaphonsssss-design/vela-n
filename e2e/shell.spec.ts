import { test, expect, type Page } from '@playwright/test';

// App shell controls still wired in app.ts: day stepping / date pickers, header shortcuts,
// preset tracker library, Escape and backdrop click to close modals.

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

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => localStorage.getItem('vela_life_os_v1'))).toBeNull();
  expect(errors).toEqual([]);
});

function dateInput(page: Page, project: string) {
  return page.locator(project === 'mobile' ? '#inputMobileDate' : '#inputGlobalDate');
}

function shiftISO(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

test('date picker selects a day; desktop prev/next/today buttons step through days', async ({ page }, testInfo) => {
  const input = dateInput(page, testInfo.project.name);
  const today = await input.inputValue();
  expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  const target = shiftISO(today, -3);
  await input.fill(target);
  await input.dispatchEvent('change');
  await expect(input).toHaveValue(target);

  if (testInfo.project.name === 'desktop') {
    await page.locator('#btnPrevDaySidebar').click();
    await expect(input).toHaveValue(shiftISO(target, -1));
    await page.locator('#btnNextDaySidebar').click();
    await page.locator('#btnNextDaySidebar').click();
    await expect(input).toHaveValue(shiftISO(target, 1));
    await page.locator('#btnJumpTodaySidebar').click();
    await expect(input).toHaveValue(today);
    await expect(page.locator('#toastContainer')).toContainText('กลับมาที่ข้อมูลของวันนี้แล้ว');
  }
});

test('header shortcuts switch to the mood and habits views', async ({ page }) => {
  await page.locator('#btnHeroChangeMood').click();
  await expect(page.locator('#view-mood')).toBeVisible();
  await page.locator('[data-nav="today"]').filter({ visible: true }).click();
  await expect(page.locator('#view-today')).toBeVisible();
  await page.locator('#btnGoFullHeatmaps').click();
  await expect(page.locator('#view-habits')).toBeVisible();
});

test('preset library opens, adds a tracker, and closes', async ({ page }) => {
  await page.locator('#btnOpenPresetLibrary').click();
  const modal = page.locator('#modalPresetLibrary');
  await expect(modal).toBeVisible();
  const addBtn = modal.locator('[data-add-preset]:not([disabled])').first();
  const presetId = await addBtn.getAttribute('data-add-preset');
  await addBtn.click();
  await expect(page.locator(`#dailyTrackersList [data-trk-input="${presetId}"]`)).toBeAttached();
  await page.locator('#btnClosePresetLibraryBottom').click();
  await expect(modal).toBeHidden();

  await page.locator('#btnOpenPresetLibrary').click();
  await expect(modal).toBeVisible();
  await page.locator('#btnClosePresetLibrary').click();
  await expect(modal).toBeHidden();
});

test('Escape closes the confirm modal; clicking the backdrop closes the task builder', async ({ page }) => {
  // Open the confirm modal from a tracker delete button
  await page.locator('[data-nav="habits"]').filter({ visible: true }).click();
  await page.locator('[data-del-tracker]').first().click();
  await expect(page.locator('#modalConfirmAction')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#modalConfirmAction')).toBeHidden();

  await page.locator('[data-nav="todos"]').filter({ visible: true }).click();
  await page.locator('#btnOpenNewTaskModal').click();
  const taskModal = page.locator('#modalTaskBuilder');
  await expect(taskModal).toBeVisible();
  // Click the backdrop itself (top-left corner), not the dialog
  await taskModal.click({ position: { x: 5, y: 5 } });
  await expect(taskModal).toBeHidden();
});
