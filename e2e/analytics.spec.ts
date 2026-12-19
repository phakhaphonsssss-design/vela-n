import { test, expect, type Page } from './fixtures';

async function expectCleanDemoState(page: Page, errors: string[]) {
  const stored = await page.evaluate(() => localStorage.getItem('vela_life_os_v1'));
  expect(stored).toBeNull();
  expect(errors).toEqual([]);
}

function isoDaysBetween(start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
}

test.describe('Demo mode analytics date range', () => {
  let errors: string[] = [];

  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/?demo=1');
    await expect(page.locator('#demoModeBanner')).toBeVisible();

    const nav = page.locator('[data-nav="analytics"]').filter({ visible: true });
    await expect(nav).toHaveCount(1);
    await nav.click();
    await expect(page.locator('#view-analytics')).toBeVisible();
    await expect(page.locator('#chartSpiderCanvas')).toBeVisible();
  });

  test('เลือกช่วง 7 วัน / 30 วัน แล้วช่วงวันที่และหัวกราฟเปลี่ยน', async ({ page }) => {
    const start = page.locator('#inputAnalyticsStartDate');
    const end = page.locator('#inputAnalyticsEndDate');
    const subtitle = page.locator('#trendRangeSubtitle');

    for (const days of [7, 30]) {
      await page.locator(`.analytics-preset-btn[data-analytics-preset="${days}"]`).click();
      await expect(subtitle).toContainText(`(รวม ${days}`);
      const s = await start.inputValue();
      const e = await end.inputValue();
      expect(isoDaysBetween(s, e)).toBe(days);
      await expect(page.locator(`.analytics-preset-btn[data-analytics-preset="${days}"]`)).toHaveClass(/font-bold/);
    }

    await expectCleanDemoState(page, errors);
  });

  test('กำหนดช่วงเอง (สลับวันเริ่ม/จบให้อัตโนมัติ)', async ({ page }) => {
    const end = await page.locator('#inputAnalyticsEndDate').inputValue();
    const endMs = Date.parse(end);
    const tenBefore = new Date(endMs - 9 * 86_400_000).toISOString().slice(0, 10);

    // Enter the range backwards: the app swaps start/end.
    await page.locator('#inputAnalyticsStartDate').fill(end);
    await page.locator('#inputAnalyticsEndDate').fill(tenBefore);
    await page.locator('#btnApplyCustomRange').click();

    await expect(page.locator('#trendRangeSubtitle')).toContainText(`ช่วงวันที่ ${tenBefore} ถึง ${end} (รวม 10`);
    await expect(page.locator('#inputAnalyticsStartDate')).toHaveValue(tenBefore);

    await expectCleanDemoState(page, errors);
  });

  test('ทุกชนิดกราฟวาดได้ ไม่มี error และกราฟไม่ว่าง', async ({ page }) => {
    // Only the chart parts listed in src/ui/chartLib.ts are loaded: a missing one throws or draws nothing
    const inked = (canvas: string) => page.locator(canvas).evaluate((el: HTMLCanvasElement) => {
      const px = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
      return px.some((v, i) => i % 4 === 3 && v > 0);
    });
    const charts = {
      selectSpiderChartType: '#chartSpiderCanvas',
      selectTrendChartType: '#chartTrendsCanvas',
      selectHabitChartType: '#chartHabitRatesCanvas',
      selectMoodChartType: '#chartMoodDistributionCanvas',
      selectTodoChartType: '#chartTodoCategoriesCanvas',
    };
    for (const [select, canvas] of Object.entries(charts)) {
      const types = await page.locator(`#${select} option`).evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
      expect(types.length).toBeGreaterThan(1);
      for (const type of types) {
        await page.locator(`#${select}`).selectOption(type);
        await expect.poll(() => inked(canvas), { message: `${select}=${type}` }).toBe(true);
      }
    }
    await expectCleanDemoState(page, errors);
  });
});

test('Chart.js ไม่ถูกโหลดจนกว่าจะเปิดหน้าสรุป และบอกเมื่อโหลดไม่ได้', async ({ page }) => {
  const asked: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => asked.push(r.url()));
  await page.route(/\/assets\/chartLib-.*\.js/, (route) => route.abort());
  await page.goto('/?demo=1');
  await expect(page.locator('#demoModeBanner')).toBeVisible();
  expect(asked.filter((u) => u.includes('chartLib'))).toEqual([]);

  await page.locator('[data-nav="analytics"]').filter({ visible: true }).click();
  await expect(page.locator('#toastContainer')).toContainText('โหลดกราฟไม่สำเร็จ');
  await expect(page.locator('#statsKpiGrid > *')).toHaveCount(4);
  expect(errors).toEqual([]);
});
