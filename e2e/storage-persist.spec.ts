import { test, expect, type Page } from './fixtures';

// The app asks the browser not to evict its data (localStorage + IndexedDB photos) when space runs low.

type Mode = 'not-yet' | 'already' | 'broken' | 'unsupported';

async function openWith(page: Page, mode: Mode) {
  await page.addInitScript((m) => {
    (window as any).__persistCalls = 0;
    (window as any).__persistedCalls = 0;
    const fake = {
      persisted: async () => {
        (window as any).__persistedCalls++;
        return m === 'already';
      },
      persist: async () => {
        (window as any).__persistCalls++;
        if (m === 'broken') throw new Error('denied');
        return true;
      },
    };
    Object.defineProperty(navigator, 'storage', { configurable: true, value: m === 'unsupported' ? undefined : fake });
  }, mode);
  await page.goto('/');
  await expect(page.locator('#view-today')).toBeVisible();
}

function persistCalls(page: Page) {
  return page.evaluate(() => (window as any).__persistCalls);
}

test('asks the browser to keep the data on start', async ({ page }) => {
  await openWith(page, 'not-yet');
  await expect.poll(() => persistCalls(page)).toBe(1);
});

test('does not ask again once the browser has agreed', async ({ page }) => {
  await openWith(page, 'already');
  await expect.poll(() => page.evaluate(() => (window as any).__persistedCalls)).toBe(1);
  expect(await persistCalls(page)).toBe(0);
});

for (const mode of ['broken', 'unsupported'] as const) {
  test(`the app still starts when storage.persist is ${mode}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await openWith(page, mode);
    await expect.poll(() => persistCalls(page)).toBe(mode === 'broken' ? 1 : 0);
    expect(errors).toEqual([]);
  });
}
