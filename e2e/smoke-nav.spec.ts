import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';

const VIEWS = ['habits', 'mood', 'todos', 'calendar', 'analytics', 'today'] as const;

test.describe('Demo mode navigation, dark mode, and JSON export', () => {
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

  test('opens all 6 views without errors', async ({ page }, testInfo) => {
    await expect(page.locator('#view-today')).toBeVisible();
    // 'calendar' follows 'todos' on purpose: on mobile it is a tab of the tasks page
    if (testInfo.project.name === 'mobile') {
      await expect(page.locator('.nav-btn-mobile')).toHaveCount(5);
      await expect(page.locator('[data-nav="calendar"]').filter({ visible: true })).toHaveCount(0);
    }

    for (const view of VIEWS) {
      const navButton = page.locator(`[data-nav="${view}"]`).filter({ visible: true });
      await expect(navButton).toHaveCount(1);
      await navButton.click();
      await expect(page.locator(`#view-${view}`)).toBeVisible();

      if (view === 'analytics') {
        await expect(page.locator('#statsKpiGrid > *').first()).toBeVisible();
      }
    }

    expect(errors).toEqual([]);
  });

  test('toggles dark mode on html element and toggles back', async ({ page }) => {
    const html = page.locator('html');
    const themeButton = page.locator('#btnThemeDesktop, #btnThemeMobile').filter({ visible: true });
    await expect(themeButton).toHaveCount(1);

    const initiallyDark = await html.evaluate((el) => el.classList.contains('dark'));

    await themeButton.click();
    if (initiallyDark) {
      await expect(html).not.toHaveClass(/\bdark\b/);
    } else {
      await expect(html).toHaveClass(/\bdark\b/);
    }

    await themeButton.click();
    if (initiallyDark) {
      await expect(html).toHaveClass(/\bdark\b/);
    } else {
      await expect(html).not.toHaveClass(/\bdark\b/);
    }

    expect(errors).toEqual([]);
  });

  test('exports backup JSON with trackers and logs', async ({ page }, testInfo) => {
    let exportButton = page.locator('#btnExportJsonBackup');
    if (testInfo.project.name === 'mobile') {
      // The sidebar is hidden on mobile; the backup lives in the account/settings modal.
      await page.locator('#btnOpenAuthMobile').click();
      await expect(page.locator('#modalAuth')).toBeVisible();
      exportButton = page.locator('#btnExportJsonBackupAuth');
    }
    await expect(exportButton).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.json$/);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();

    const content = await readFile(downloadPath!, 'utf-8');
    const parsed = JSON.parse(content) as Record<string, unknown>;
    expect(parsed).toHaveProperty('trackers');
    expect(parsed).toHaveProperty('logs');
    expect(Array.isArray(parsed.trackers)).toBe(true);
    expect(typeof parsed.logs).toBe('object');
    expect(parsed.logs).not.toBeNull();

    expect(errors).toEqual([]);
  });
});
