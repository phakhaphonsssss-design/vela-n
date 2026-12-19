import { readFileSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import { test, expect, type Page } from './fixtures';
import { topInsights } from '../src/insights/engine';
import { insightEvidence, insightSentence } from '../src/insights/text';
import { buildMonthCard, insightsFor, summarizeDays } from '../src/insights/summary';
import type { InsightState } from '../src/insights/dailyTable';
import { buildDemoDataset } from '../src/utils/demoData';
import { addDaysISO } from '../src/utils/dates';

const TODAY = '2026-12-19';
const demo = buildDemoDataset(TODAY) as InsightState;
const lastDays = (n: number, until = TODAY) => Array.from({ length: n }, (_, i) => addDaysISO(until, i - n + 1));

async function openSummary(page: Page, url: string, stored?: object) {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00+07:00`));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (stored) await page.addInitScript((s) => localStorage.setItem('vela_life_os_v1', s), JSON.stringify(stored));
  await page.goto(url);
  await page.locator('[data-nav="analytics"]').filter({ visible: true }).click();
  await expect(page.locator('#statsKpiGrid > *')).toHaveCount(4);
}

const tracker = { id: 'run', name: 'วิ่ง <b>"x"</b>', icon: '', unit: 'นาที', target: 30, step: 5, color: 'indigo' };
/** A real (not demo) user with `n` days before today. */
const userWith = (n: number, day: (i: number) => { run: number; emotion: string }) => {
  const logs: Record<string, object> = {};
  const moods: Record<string, object[]> = {};
  lastDays(n, addDaysISO(TODAY, -1)).forEach((d, i) => {
    logs[d] = { run: day(i).run };
    moods[d] = [{ id: `m${i}`, emotionId: day(i).emotion, time: '09:00', note: '' }];
  });
  return { trackers: [tracker], logs, moods, onboardingDone: true };
};
const FEW = userWith(9, (i) => ({ run: i % 2 ? 30 : 10, emotion: i % 2 ? 'joyful' : 'stressed' }));
const NOTHING_FOUND = userWith(40, (i) => ({ run: i % 2 ? 30 : 10, emotion: i % 4 < 2 ? 'calm' : 'content' }));

test('numbers on the page are the numbers of the engine', async ({ page }) => {
  await openSummary(page, '/?demo=1');
  const expected = topInsights(insightsFor(demo, TODAY));
  const cards = page.locator('[data-insight]');
  await expect(cards).toHaveCount(expected.length);
  for (const [k, i] of expected.entries()) {
    const card = cards.nth(k);
    await expect(card).toHaveAttribute('data-effect', String(i.effect));
    await expect(card.locator('h4')).toHaveText(insightSentence(i));
    await expect(card).toContainText(insightEvidence(i));
    await card.locator('summary').click();
    for (const side of i.numbers.sides!) await expect(card.locator('dl')).toContainText(`เฉลี่ย ${side.mean.toFixed(2)} (${side.days} วัน)`);
  }
  for (const n of [7, 30]) {
    await page.locator(`[data-analytics-preset="${n}"]`).click();
    const s = summarizeDays(demo, lastDays(n), TODAY);
    await expect(page.locator('#statsKpiGrid')).toContainText(`${s.loggedDays} วัน`);
    await expect(page.locator('#statsKpiGrid')).toContainText(s.mood!.toFixed(1));
    await expect(page.locator('#statsKpiGrid')).toContainText(`${s.sleep!.toFixed(1)} ชม.`);
    for (const h of s.habits) await expect(page.locator(`[data-goal-tracker="${h.id}"]`)).toContainText(`${h.goalDays} จาก ${n} วัน`);
    // Insights do not follow the range, and an opened card stays open
    await expect(cards.first()).toHaveAttribute('data-days', String(expected[0].days));
    await expect(cards.first().locator('details')).toHaveAttribute('open', '');
  }
});

test('too little data: how many more days, and no insight', async ({ page }) => {
  await openSummary(page, '/', FEW);
  await expect(page.locator('[data-insight]')).toHaveCount(0);
  await expect(page.locator('[data-insight-wait]')).toHaveText('อีก 5 วันจะเริ่มเห็นแพทเทิร์น');
  await expect(page.getByRole('progressbar', { name: 'ข้อมูลที่เก็บได้' })).toHaveAttribute('aria-valuenow', '9');
  // The tracker name is shown as typed, not as HTML
  await expect(page.locator('#goalDaysList')).toContainText(tracker.name);
  await expect(page.locator('#insightCards b, #goalDaysList b, #trendTableBody b')).toHaveCount(0);
});

test('enough data without a pattern says so', async ({ page }) => {
  await openSummary(page, '/', NOTHING_FOUND);
  await expect(page.locator('[data-insight-none]')).toBeVisible();
  await expect(page.locator('[data-insight], [data-insight-wait]')).toHaveCount(0);
});

test('the month card is a 1080x1350 PNG, downloaded where files cannot be shared', async ({ page }, testInfo) => {
  await page.addInitScript(() => { Navigator.prototype.canShare = () => false; });
  await openSummary(page, '/?demo=1');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#btnMonthCard').click()]);
  expect(download.suggestedFilename()).toBe('vela-2026-12.png');
  const path = `screenshots/month-card-${testInfo.project.name}.png`;
  await download.saveAs(path);
  const png = readFileSync(path);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
  expect(buildMonthCard(demo, TODAY).summary.days).toBe(19);
});

test('the month card is shared where possible; closing the share sheet downloads nothing', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__shared = [];
    Navigator.prototype.canShare = () => true;
    Navigator.prototype.share = async (data?: ShareData) => {
      (window as any).__shared.push(...data!.files!.map((f) => `${f.name} ${f.type} ${f.size > 10_000}`));
      throw new DOMException('closed', 'AbortError');
    };
  });
  let downloads = 0;
  page.on('download', () => { downloads++; });
  await openSummary(page, '/?demo=1');
  await page.locator('#btnMonthCard').click();
  await expect.poll(() => page.evaluate(() => (window as any).__shared)).toEqual(['vela-2026-12.png image/png true']);
  await expect(page.locator('#btnMonthCard')).toBeEnabled();
  expect(downloads).toBe(0);
});

for (const theme of ['light', 'dark']) {
  test(`every state is accessible, ${theme}`, async ({ browser }, testInfo) => {
    test.setTimeout(90_000);
    for (const [name, url, stored] of [['found', '/?demo=1', undefined], ['few', '/', FEW], ['none', '/', NOTHING_FOUND]] as const) {
      const context = await browser.newContext({ ...testInfo.project.use, serviceWorkers: 'block' });
      const page = await context.newPage();
      await page.route((u) => u.hostname !== 'localhost', (r) => r.abort());
      await page.addInitScript((t) => localStorage.setItem('vela_theme_mode', t), theme);
      await openSummary(page, url, stored);
      for (const d of await page.locator('#view-analytics summary').all()) await d.click();
      await expect(page.locator('#chartTrendsCanvas')).toHaveAttribute('style', /height/);
      const { violations } = await new AxeBuilder({ page }).include('#view-analytics').analyze();
      expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${name}: ${v.id} ${v.nodes[0].html.slice(0, 150)}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.addStyleTag({ content: '#toastContainer{display:none!important}' });
      await page.screenshot({ path: `screenshots/summary-${name}-${testInfo.project.name}-${theme}.png`, fullPage: true });
      await context.close();
    }
  });
}
