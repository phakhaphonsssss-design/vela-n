import { test, expect, type Page } from './fixtures';

const buzzes = (page: Page) => page.evaluate(() => (window as any).__buzzes as number[]);

async function recordVibrations(page: Page) {
  await page.addInitScript(() => {
    (window as any).__buzzes = [];
    Object.defineProperty(Navigator.prototype, 'vibrate', {
      configurable: true,
      value: (ms: number) => { (window as any).__buzzes.push(ms); return true; },
    });
  });
}
const openSettings = (page: Page) => page.locator('#btnOpenAuthModal, #btnOpenAuthMobile').filter({ visible: true }).click();

test('saving a mood, logging a habit and finishing a task each vibrate once; undoing them does not', async ({ page }) => {
  await recordVibrations(page);
  await page.goto('/?action=mood');
  await page.locator('[data-quick-emotion="calm"]').click();
  await page.locator('#btnSaveQuickMood').click();
  expect(await buzzes(page)).toEqual([10]);

  const hit = page.locator('#dailyTrackersList [data-trk-hit]').first();
  await hit.click();
  expect(await buzzes(page)).toHaveLength(2);
  await hit.click(); // back to zero
  expect(await buzzes(page)).toHaveLength(2);
  await page.locator('#dailyTrackersList [data-trk-inc]').first().click();
  expect(await buzzes(page)).toHaveLength(3);

  await page.locator('#inputQuickTodoTitle').fill('งานสั่น');
  await page.locator('#inputQuickTodoTitle').press('Enter');
  const tick = page.locator('#hubTodoListContainer [data-toggle-task]').first();
  await tick.click();
  expect(await buzzes(page)).toHaveLength(4);
  await tick.click(); // not done after all
  expect(await buzzes(page)).toHaveLength(4);
});

test('the switch turns vibration off and is remembered on this device', async ({ page }) => {
  await recordVibrations(page);
  await page.goto('/');
  await openSettings(page);
  const toggle = page.getByRole('switch', { name: 'สั่นเมื่อบันทึก' });
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await page.reload();
  await page.locator('#dailyTrackersList [data-trk-inc]').first().click();
  expect(await buzzes(page)).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('vela_life_os_v1'))).not.toContain('haptics');
  await openSettings(page);
  await expect(toggle).not.toBeChecked();
});

test('a device without vibration (iPhone) does not show the switch, and saving still works', async ({ page }) => {
  await page.addInitScript(() => { delete (Navigator.prototype as any).vibrate; });
  await page.goto('/');
  await page.locator('#dailyTrackersList [data-trk-inc]').first().click();
  await openSettings(page);
  await expect(page.locator('#modalAuth')).toBeVisible();
  await expect(page.locator('#rowHapticsSetting')).toBeHidden();
});
