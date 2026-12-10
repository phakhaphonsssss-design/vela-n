import { test, expect, type Page } from '@playwright/test';

async function expectCleanDemoState(page: Page, errors: string[]) {
  const stored = await page.evaluate(() => localStorage.getItem('vela_life_os_v1'));
  expect(stored).toBeNull();
  expect(errors).toEqual([]);
}

test.describe('Demo mode core actions: tracker/heatmap, mood, and to-do', () => {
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

  test('เพิ่มค่า tracker วันนี้ แล้ว heatmap เปลี่ยน', async ({ page }) => {
    const firstCard = page.locator('#dailyTrackersList > div').first();
    await expect(firstCard).toBeVisible();

    const valueInput = firstCard.locator('[data-trk-input]');
    const decButton = firstCard.locator('[data-trk-dec]');
    const incButton = firstCard.locator('[data-trk-inc]');
    const todayHeatmapCell = firstCard.locator('[data-jumpdate]').last();

    await expect(valueInput).toBeVisible();
    await expect(todayHeatmapCell).toBeVisible();

    const step = Number(await valueInput.getAttribute('step')) || 1;

    // If today's value is already at or above a plateau level, decrement until the heatmap level drops
    // so incrementing by one step is guaranteed to change both the value and today's heatmap cell.
    const initialBg = await todayHeatmapCell.evaluate((el) => getComputedStyle(el).backgroundColor);
    let currentVal = Number(await valueInput.inputValue());
    let guard = 0;
    while (currentVal > 0 && guard < 30) {
      const currentBg = await todayHeatmapCell.evaluate((el) => getComputedStyle(el).backgroundColor);
      if (currentBg !== initialBg) break;
      await decButton.click();
      const expectedNext = Math.max(0, +(currentVal - step).toFixed(1));
      await expect(valueInput).toHaveValue(String(expectedNext));
      currentVal = expectedNext;
      guard++;
    }

    const beforeVal = Number(await valueInput.inputValue());
    const beforeTitle = await todayHeatmapCell.getAttribute('title');
    const beforeBg = await todayHeatmapCell.evaluate((el) => getComputedStyle(el).backgroundColor);

    await incButton.click();

    const expectedVal = +(beforeVal + step).toFixed(1);
    await expect(valueInput).toHaveValue(String(expectedVal));
    await expect(todayHeatmapCell).not.toHaveAttribute('title', beforeTitle ?? '');
    await expect
      .poll(() => todayHeatmapCell.evaluate((el) => getComputedStyle(el).backgroundColor))
      .not.toBe(beforeBg);

    await expectCleanDemoState(page, errors);
  });

  test('บันทึกอารมณ์ 1 อัน', async ({ page }) => {
    const todayMoodEntries = page.locator('#heroMoodTimeline [data-del-mood-idx]');
    const beforeCount = await todayMoodEntries.count();

    const moodNav = page.locator('[data-nav="mood"]').filter({ visible: true });
    await expect(moodNav).toHaveCount(1);
    await moodNav.click();
    await expect(page.locator('#view-mood')).toBeVisible();

    const emotionButton = page.locator('[data-pick-emotion]').first();
    await expect(emotionButton).toBeVisible();
    await emotionButton.click();

    await page.locator('#btnCommitMoodLog').click();

    const todayNav = page.locator('[data-nav="today"]').filter({ visible: true });
    await expect(todayNav).toHaveCount(1);
    await todayNav.click();
    await expect(page.locator('#view-today')).toBeVisible();

    await expect(todayMoodEntries).toHaveCount(beforeCount + 1);

    await expectCleanDemoState(page, errors);
  });

  test('เพิ่ม และติ๊ก To-Do', async ({ page }) => {
    const todoTitle = 'E2E งานทดสอบ';

    const todosNav = page.locator('[data-nav="todos"]').filter({ visible: true });
    await expect(todosNav).toHaveCount(1);
    await todosNav.click();
    await expect(page.locator('#view-todos')).toBeVisible();

    await page.locator('#btnOpenNewTaskModal').click();
    await expect(page.locator('#modalTaskBuilder')).toBeVisible();

    await page.locator('#inputModalTaskTitle').fill(todoTitle);
    await page.locator('#formModalTask button[type="submit"]').click();
    await expect(page.locator('#modalTaskBuilder')).toBeHidden();

    const taskTitleEl = page.locator('#todoSubWeekly').getByText(todoTitle, { exact: true });
    await expect(taskTitleEl).toBeVisible();

    const toggleButton = taskTitleEl.locator('..').locator('[data-toggle-task]');
    await expect(toggleButton).toHaveText('');

    const taskId = await toggleButton.getAttribute('data-toggle-task');
    expect(taskId).toBeTruthy();

    await toggleButton.click();

    const updatedToggleButton = page.locator(`#todoSubWeekly [data-toggle-task="${taskId}"]`);
    await expect(updatedToggleButton).toHaveText('✓');

    await expectCleanDemoState(page, errors);
  });
});
