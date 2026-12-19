import { AxeBuilder } from '@axe-core/playwright';
import { test, expect, type Page } from './fixtures';

// Every page and dialog, light and dark: no serious or critical accessibility violation (contrast, names, labels).

const VIEWS = ['today', 'habits', 'mood', 'todos', 'calendar', 'analytics'] as const;
// A full-page scan takes several seconds on a slow machine
test.describe.configure({ timeout: 60_000 });

const THEMES = ['light', 'dark'] as const;

async function openDemo(page: Page, theme: string, query = '') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((t) => localStorage.setItem('vela_theme_mode', t), theme);
  await page.goto(`/?demo=1${query}`);
  await expect(page.locator('#demoModeBanner')).toBeVisible();
  // A toast caught mid-fade is half transparent and would fail the contrast check
  await page.addStyleTag({ content: '#toastContainer { display: none !important; }' });
}

/** `within` limits the scan to one element: the pages behind a dialog hold hundreds of heatmap cells and are slow to scan. */
async function expectAccessible(page: Page, where: string, within?: string) {
  const builder = new AxeBuilder({ page });
  if (within) builder.include(within);
  const { violations } = await builder.analyze();
  const bad = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${where}: ${v.id}: ${n.html.slice(0, 160)} (${n.any[0]?.message ?? ''})`));
  expect(bad).toEqual([]);
}

async function openView(page: Page, view: string) {
  const nav = page.locator(`[data-nav="${view}"]`).filter({ visible: true });
  if (view === 'calendar' && (await nav.count()) === 0) {
    // On mobile the calendar is a tab of the tasks page
    await page.locator('[data-nav="todos"]').filter({ visible: true }).first().click();
  }
  await nav.first().click();
  await expect(page.locator(`#view-${view}`)).toBeVisible();
  if (view === 'analytics') {
    await expect(page.locator('#statsKpiGrid > *').first()).toBeVisible();
    // Chart.js loads on the first visit and sizes the canvas when it draws
    await expect(page.locator('#chartTodoCategoriesCanvas')).toHaveAttribute('style', /height/);
  }
}

for (const theme of THEMES) {
  for (const view of VIEWS) {
    test(`${view} page, ${theme}`, async ({ page }, testInfo) => {
      await openDemo(page, theme);
      await openView(page, view);
      await expectAccessible(page, `${view}/${theme}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, 'page must not scroll sideways').toBeLessThanOrEqual(0);
      await page.screenshot({ path: `screenshots/${view}-${testInfo.project.name}-${theme}.png`, fullPage: true });
    });
  }

  test(`other tabs of tasks and calendar, ${theme}`, async ({ page }) => {
    await openDemo(page, theme);
    await openView(page, 'todos');
    for (const tab of ['daily', 'routines']) {
      await page.locator(`[data-todotab="${tab}"]`).click();
      await expectAccessible(page, `todos ${tab}/${theme}`, '#view-todos');
    }
    await openView(page, 'calendar');
    for (const mode of ['week', 'day']) {
      await page.locator(`[data-calmode="${mode}"]`).click();
      await expectAccessible(page, `calendar ${mode}/${theme}`, '#view-calendar');
    }
  });

  test(`dialogs, ${theme}`, async ({ page }, testInfo) => {
    await openDemo(page, theme);
    const shown = async (name: string, modal: string, open: () => Promise<void>) => {
      await open();
      await expect(page.locator(modal)).toBeVisible();
      await expectAccessible(page, `${name}/${theme}`, modal);
      await page.screenshot({ path: `screenshots/dialog-${name}-${testInfo.project.name}-${theme}.png` });
      await page.keyboard.press('Escape');
      await expect(page.locator(modal)).toBeHidden();
    };
    await shown('tracker', '#modalTrackerBuilder', () => page.locator('#btnQuickNewTracker').click());
    await shown('presets', '#modalPresetLibrary', () => page.locator('#btnOpenPresetLibrary').click());
    await shown('weekly', '#modalWeeklyReview', () => page.locator('#btnOpenWeeklyReview').click());
    await shown('search', '#modalCommandPalette', () =>
      page.locator('#btnOpenCommandPalette, #btnOpenCommandMobile').filter({ visible: true }).click());
    await shown('account', '#modalAuth', () =>
      page.locator('#btnOpenAuthModal, #btnOpenAuthMobile').filter({ visible: true }).click());
    await shown('confirm', '#modalConfirmAction', () =>
      page.locator('#hubTodoListContainer [data-del-task]').first().click());
    await openView(page, 'todos');
    await shown('task', '#modalTaskBuilder', () => page.locator('#btnOpenNewTaskModal').click());
  });

  test(`evening card and settings switch, ${theme}`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((t) => localStorage.setItem('vela_theme_mode', t), theme);
    await page.clock.setFixedTime(new Date('2026-12-19T21:00:00+07:00'));
    await page.goto('/');
    await expect(page.locator('#eveningCard')).toBeVisible();
    await expectAccessible(page, `evening card/${theme}`, '#eveningCard');
    await page.screenshot({ path: `screenshots/evening-card-${testInfo.project.name}-${theme}.png` });
    await page.locator('#btnOpenAuthModal, #btnOpenAuthMobile').filter({ visible: true }).click();
    await page.locator('#rowHapticsSetting').scrollIntoViewIfNeeded();
    await expectAccessible(page, `haptics switch/${theme}`, '#modalAuth');
    await page.screenshot({ path: `screenshots/haptics-switch-${testInfo.project.name}-${theme}.png` });
  });

  test(`quick mood sheet, ${theme}`, async ({ page }, testInfo) => {
    await openDemo(page, theme, '&action=mood');
    await page.locator('[data-quick-emotion="calm"]').click();
    await expectAccessible(page, `quick mood/${theme}`, '#modalQuickMood');
    await page.screenshot({ path: `screenshots/dialog-quick-mood-${testInfo.project.name}-${theme}.png` });
    await page.keyboard.press('Escape');
    await expect(page.locator('#modalQuickMood')).toBeHidden();
  });

  test(`shared photos dialog, ${theme}`, async ({ page }, testInfo) => {
    await page.goto('/icon-192.png');
    await page.evaluate(async () => {
      const cache = await caches.open('vela-shared-photos');
      for (const i of [0, 1]) await cache.put(`/share-target/${i}`, await fetch('/icon-192.png'));
    });
    await openDemo(page, theme, '&action=photo');
    await expect(page.locator('#sharedPhotosPreview img')).toHaveCount(2);
    await expectAccessible(page, `shared photos/${theme}`, '#modalSharedPhotos');
    await page.screenshot({ path: `screenshots/dialog-shared-photos-${testInfo.project.name}-${theme}.png` });
    await page.keyboard.press('Escape');
    await expect(page.locator('#modalSharedPhotos')).toBeHidden();
  });

  test(`welcome and onboarding, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((t) => localStorage.setItem('vela_theme_mode', t), theme);
    await page.goto('/');
    await expect(page.locator('#welcomeOnboardingBanner')).toBeVisible();
    await expectAccessible(page, `welcome/${theme}`);
    await page.locator('#btnStartOnboarding').click();
    for (const step of [1, 2, 3]) {
      await expect(page.locator(`#onboardingStep${step}`)).toBeVisible();
      await expectAccessible(page, `onboarding ${step}/${theme}`, '#modalOnboarding');
      if (step < 3) await page.locator('#btnOnboardingNext').click();
    }
  });
}
