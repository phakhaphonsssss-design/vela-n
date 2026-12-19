import { test, expect, type Page } from './fixtures';

// Home-screen shortcuts open `/?action=...`. Real (signed-out) mode, so saving is checked after a reload too.

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

const address = (page: Page) => page.evaluate(() => location.pathname + location.search);

test('mood shortcut: two taps save a mood for today, and a reload does not reopen the sheet', async ({ page }) => {
  await page.goto('/?action=mood');
  const sheet = page.locator('#modalQuickMood');
  await expect(sheet).toBeVisible();
  expect(await address(page)).toBe('/');
  await expect(page.locator('#btnSaveQuickMood')).toBeDisabled();

  await sheet.getByRole('button', { name: 'สงบนิ่ง' }).click();
  await expect(sheet.getByRole('button', { name: 'สงบนิ่ง' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#btnSaveQuickMood').click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('#heroMoodMainTitle')).toContainText('สงบนิ่ง');

  await page.reload();
  await expect(page.locator('#heroMoodMainTitle')).toContainText('สงบนิ่ง');
  await expect(sheet).toBeHidden();
});

test('mood sheet leads to the full list and keeps the emotion picked so far', async ({ page }) => {
  await page.goto('/?action=mood');
  await page.locator('[data-quick-emotion="tired"]').click();
  await page.locator('#btnQuickMoodAll').click();
  await expect(page.locator('#view-mood')).toBeVisible();
  await expect(page.locator('#selectedEmotionPreviewBadge')).toContainText('เหนื่อยล้าอ่อนเพลีย');
});

test('task shortcut opens the new task dialog ready to type', async ({ page }) => {
  await page.goto('/?action=task');
  await expect(page.locator('#modalTaskBuilder')).toBeVisible();
  await expect(page.locator('#inputModalTaskTitle')).toBeFocused();
  expect(await address(page)).toBe('/');

  await page.keyboard.type('งานจากทางลัด');
  await page.keyboard.press('Enter');
  await expect(page.locator('#modalTaskBuilder')).toBeHidden();
  await expect(page.locator('#hubTodoListContainer')).toContainText('งานจากทางลัด');
});

test('habit shortcut shows the trackers, even if the app was left on another page', async ({ page }) => {
  await page.goto('/');
  await page.locator('#dailyTrackersList [data-trk-inc]').first().click(); // writes the saved state
  await page.evaluate(() => {
    const key = 'vela_life_os_v1';
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), activeView: 'todos' }));
  });
  await page.goto('/?action=habit');
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('#dailyTrackersSection h3')).toBeInViewport();
  const plus = page.locator('#dailyTrackersList [data-trk-inc]').first();
  await expect(plus).toBeInViewport();
  expect(await address(page)).toBe('/');
});

test('an action keeps demo mode, and an unknown action opens nothing', async ({ page }) => {
  await page.goto('/?demo=1&action=mood');
  await expect(page.locator('#demoModeBanner')).toBeVisible();
  await expect(page.locator('#modalQuickMood')).toBeVisible();
  expect(await address(page)).toBe('/?demo=1');

  await page.goto('/?action=wipe');
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('[id^="modal"].fixed:not(.hidden)')).toHaveCount(0);
  expect(await address(page)).toBe('/');
});

test('a share that could not be received says so on the today page', async ({ page }) => {
  // vercel.json sends POST /share-target here when no service worker answers; an empty inbox ends the same way
  for (const action of ['share-failed', 'photo']) {
    await page.goto(`/?action=${action}`);
    await expect(page.locator('#toastContainer')).toContainText('รับรูปที่แชร์มาไม่ได้');
    await expect(page.locator('#view-today')).toBeVisible();
    await expect(page.locator('#modalSharedPhotos')).toBeHidden();
    expect(await address(page)).toBe('/');
  }
});

test('the manifest lists the three shortcuts with icons that exist', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.shortcuts.map((s: any) => s.url)).toEqual(['/?action=mood', '/?action=task', '/?action=habit']);
  for (const s of manifest.shortcuts) {
    const icon = await request.get(s.icons[0].src);
    expect(icon.headers()['content-type']).toBe('image/png');
  }
});
