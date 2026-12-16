import { test, expect, type Page } from './fixtures';

// Real-data mode (no `?demo=1`, signed out): these are the only E2E tests that reach the
// localStorage branch of saveState(), loadLocalState(), undo, onboarding, the photo lightbox,
// JSON import, clear-all and the demo enter/exit snapshot. Each test starts with empty storage.

const STORAGE_KEY = 'vela_life_os_v1';

// 1x1 PNG
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('/');
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('#demoModeBanner')).toBeHidden();
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

async function readStored(page: Page) {
  const raw = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

async function addHubTodo(page: Page, title: string) {
  await page.locator('#inputQuickTodoTitle').fill(title);
  await page.locator('#inputQuickTodoTitle').press('Enter');
  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toBeVisible();
}

function todoTitles(stored: any): string[] {
  return (stored?.todos || []).map((t: any) => t.title);
}

test('tracker value and to-do are saved locally and survive a reload', async ({ page }) => {
  const firstCard = page.locator('#dailyTrackersList > div').first();
  const input = firstCard.locator('[data-trk-input]');
  const trackerId = await input.getAttribute('data-trk-input');
  await firstCard.locator('[data-trk-inc]').click();
  const afterInc = await input.inputValue();
  expect(Number(afterInc)).toBeGreaterThan(0);

  await addHubTodo(page, 'E2E งานที่ต้องอยู่หลังรีโหลด');

  const stored = await readStored(page);
  expect(todoTitles(stored)).toContain('E2E งานที่ต้องอยู่หลังรีโหลด');
  expect(stored.logs[stored.selectedDate][trackerId!]).toBe(Number(afterInc));

  await page.reload();
  await expect(page.locator('#hubTodoListContainer').getByText('E2E งานที่ต้องอยู่หลังรีโหลด', { exact: true })).toBeVisible();
  await expect(page.locator(`#dailyTrackersList [data-trk-input="${trackerId}"]`)).toHaveValue(afterInc);
});

test('deleting a to-do asks first, and Undo brings it back and saves it', async ({ page }) => {
  const title = 'E2E งานที่จะลบแล้วเรียกคืน';
  await addHubTodo(page, title);

  const row = page.locator('#hubTodoListContainer > div').filter({ hasText: title });
  await row.locator('[data-del-task]').click();
  await expect(page.locator('#modalConfirmAction')).toBeVisible();
  await page.locator('#btnExecuteConfirmModal').click();
  await expect(page.locator('#modalConfirmAction')).toBeHidden();
  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toHaveCount(0);
  expect(todoTitles(await readStored(page))).not.toContain(title);

  await page.locator('#toastContainer').getByRole('button', { name: 'เรียกคืน (Undo)' }).click();
  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toBeVisible();
  expect(todoTitles(await readStored(page))).toContain(title);
});

test('onboarding wizard saves the chosen trackers and targets', async ({ page }) => {
  await page.locator('#btnStartOnboarding').click();
  await expect(page.locator('#modalOnboarding')).toBeVisible();

  // Step 1: drop "sleep" from the default selection
  await page.locator('[data-onboard-toggle="sleep"]').click();
  await page.locator('#btnOnboardingNext').click();

  // Step 2: raise the exercise target
  const exerciseTarget = page.locator('[data-onboard-target="exercise"]');
  await expect(exerciseTarget).toBeVisible();
  await exerciseTarget.fill('60');
  await exerciseTarget.dispatchEvent('change');
  await page.locator('#btnOnboardingNext').click();

  await expect(page.locator('#onboardingSummaryText')).toContainText('5 หัวข้อ');
  await page.locator('#btnOnboardingFinish').click();
  await expect(page.locator('#modalOnboarding')).toBeHidden();

  const stored = await readStored(page);
  expect(stored.onboardingDone).toBe(true);
  const ids = stored.trackers.map((t: any) => t.id);
  expect(ids).not.toContain('sleep');
  expect(stored.trackers.find((t: any) => t.id === 'exercise').target).toBe(60);
  await expect(page.locator('#welcomeOnboardingBanner')).toBeHidden();
});

test('rest day toggle is saved for the selected day', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'mobile') {
    await page.locator('#btnMobileFabMain').click();
    await expect(page.locator('#btnMobileFabMain')).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#btnFabRestDay').click();
    await expect(page.locator('#btnMobileFabMain')).toHaveAttribute('aria-expanded', 'false');
  } else {
    await page.locator('#btnToggleRestDay').click();
  }
  const stored = await readStored(page);
  expect(stored.restDays).toContain(stored.selectedDate);
});

test('mobile quick-add opens the task builder for the selected day', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'the floating quick-add button is mobile only');
  await page.locator('#btnMobileFabMain').click();
  await page.locator('#btnFabTask').click();
  await expect(page.locator('#modalTaskBuilder')).toBeVisible();
  await expect(page.locator('#mobileFabMenu')).toBeHidden();
});

test('photo: upload, edit caption in the lightbox, survive reload, then delete', async ({ page }) => {
  await page.locator('#inputPhotoUpload').setInputFiles({ name: 'e2e-photo.png', mimeType: 'image/png', buffer: PNG_1PX });
  const tile = page.locator('#dailyPhotoGrid [data-open-lightbox]');
  await expect(tile).toHaveCount(1);

  await tile.click();
  const lightbox = page.locator('#modalPhotoLightbox');
  await expect(lightbox).toBeVisible();
  await page.locator('#inputLightboxCaption').fill('คำบรรยาย E2E');
  await page.locator('#btnSaveLightboxCaption').click();
  await expect(lightbox).toBeHidden();

  // Photos live in IndexedDB, not localStorage
  expect(await readStored(page).then((s) => s.photos)).toEqual({});
  // Reload only once the IndexedDB write has landed
  await expect.poll(async () => (await readDeviceData(page)).photos.join()).toContain('คำบรรยาย E2E');
  await page.reload();
  await expect(tile).toHaveCount(1);
  await tile.click();
  await expect(page.locator('#inputLightboxCaption')).toHaveValue('คำบรรยาย E2E');

  await page.locator('#btnDeleteLightboxPhoto').click();
  await expect(page.locator('#modalConfirmAction')).toBeVisible();
  await page.locator('#btnExecuteConfirmModal').click();
  await expect(lightbox).toBeHidden();
  await expect(tile).toHaveCount(0);
});

test('importing a JSON backup merges it into the data and saves it', async ({ page }) => {
  const backup = {
    trackers: [{ id: 'imported', name: 'หัวข้อจากไฟล์สำรอง', icon: '📦', unit: 'ครั้ง', target: 3, step: 1, color: 'emerald', weeklyGoal: 5 }],
    logs: {},
    moods: {},
    routines: [],
    todos: [],
  };
  await page.locator('#inputImportJsonBackup').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.locator('#dailyTrackersList')).toContainText('หัวข้อจากไฟล์สำรอง');
  const stored = await readStored(page);
  // Decision ง: the backup is merged in, the trackers already here stay
  expect(stored.trackers.map((t: any) => t.id)).toContain('imported');
  expect(stored.trackers.map((t: any) => t.id)).toContain('sleep');

  await page.locator('#inputImportJsonBackup').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ not json'),
  });
  await expect(page.locator('#toastContainer')).toContainText('ไม่สามารถอ่านไฟล์ JSON นี้ได้');
  expect((await readStored(page)).trackers.map((t: any) => t.id)).toContain('imported');
});

test('sync-v2: a deleted to-do leaves a marker that survives reload, and stays deleted', async ({ page }) => {
  const title = 'E2E งานที่ลบแล้วต้องไม่กลับมา';
  await addHubTodo(page, title);
  const id = (await readStored(page)).todos.find((t: any) => t.title === title).id;
  expect((await readStored(page)).todos.find((t: any) => t.id === id).updatedAt).toBeGreaterThan(0);

  const row = page.locator('#hubTodoListContainer > div').filter({ hasText: title });
  await row.locator('[data-del-task]').click();
  await page.locator('#btnExecuteConfirmModal').click();
  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toHaveCount(0);

  const stored = await readStored(page);
  expect(stored.deleted.todos[id]).toBeGreaterThan(0);

  await page.reload();
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toHaveCount(0);
  const after = await readStored(page);
  expect(after.deleted.todos[id]).toBe(stored.deleted.todos[id]);
  expect(todoTitles(after)).not.toContain(title);
});

test('sync-v2: importing an older backup keeps work and photos made after it, across a reload', async ({ page }) => {
  const newer = 'E2E งานที่สร้างหลังวันสำรอง';
  await addHubTodo(page, newer);
  await page.locator('#inputPhotoUpload').setInputFiles({ name: 'after-backup.png', mimeType: 'image/png', buffer: PNG_1PX });
  await expect(page.locator('#dailyPhotoGrid [data-open-lightbox]')).toHaveCount(1);
  const today = (await readStored(page)).selectedDate;

  const backup = {
    trackers: [{ id: 'water', name: 'น้ำจากไฟล์สำรอง', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'cyan', weeklyGoal: 7 }],
    logs: {},
    moods: {},
    routines: [],
    todos: [{ id: 'todo_from_backup', title: 'E2E งานจากไฟล์สำรอง', priority: 2, category: 'focus', time: '', duration: 30, date: today, completed: false }],
    photos: { [today]: [{ id: 'pho_from_backup', dateKey: today, caption: 'รูปจากไฟล์สำรอง', time: '08:00', dataUrl: `data:image/png;base64,${PNG_1PX.toString('base64')}` }] },
  };
  await page.locator('#inputImportJsonBackup').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.locator('#hubTodoListContainer').getByText('E2E งานจากไฟล์สำรอง', { exact: true })).toBeVisible();
  await expect(page.locator('#hubTodoListContainer').getByText(newer, { exact: true })).toBeVisible();
  await expect(page.locator('#dailyPhotoGrid [data-open-lightbox]')).toHaveCount(2);
  await expect(page.locator('#dailyTrackersList')).toContainText('น้ำจากไฟล์สำรอง'); // same id: the backup wins

  // Both photos reach IndexedDB before reloading
  await expect.poll(async () => (await readDeviceData(page)).photos.length).toBe(2);
  await page.reload();
  await expect(page.locator('#hubTodoListContainer').getByText('E2E งานจากไฟล์สำรอง', { exact: true })).toBeVisible();
  await expect(page.locator('#hubTodoListContainer').getByText(newer, { exact: true })).toBeVisible();
  await expect(page.locator('#dailyPhotoGrid [data-open-lightbox]')).toHaveCount(2);
});

test('the account modal has backup export and import on every screen size', async ({ page }) => {
  await page.locator('#btnOpenAuthModal, #btnOpenAuthMobile').filter({ visible: true }).first().click();
  await expect(page.locator('#modalAuth')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btnExportJsonBackupAuth').click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/^vela-backup-.*\.json$/);

  const chooserPromise = page.waitForEvent('filechooser');
  await page.locator('#btnImportJsonBackupAuth').click();
  await chooserPromise;
});

test('clear all data needs the checkbox, resets storage, and Undo restores it', async ({ page }) => {
  const title = 'E2E งานก่อนล้างข้อมูล';
  await addHubTodo(page, title);

  await page.locator('#btnOpenAuthModal, #btnOpenAuthMobile').filter({ visible: true }).first().click();
  await expect(page.locator('#modalAuth')).toBeVisible();
  // Signed out: the guest panel shows
  await expect(page.locator('#authGuestContainer')).toBeVisible();
  await page.locator('#btnClearAllData').click();
  await expect(page.locator('#modalAuth')).toBeHidden();
  await expect(page.locator('#btnExecuteConfirmModal')).toBeDisabled();
  await page.locator('#chkConfirmWipeUnderstand').check();
  await page.locator('#btnExecuteConfirmModal').click();

  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toHaveCount(0);
  expect(todoTitles(await readStored(page))).toEqual([]);

  await page.locator('#toastContainer').getByRole('button', { name: 'เรียกคืน (Undo)' }).click();
  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toBeVisible();
  expect(todoTitles(await readStored(page))).toContain(title);
});

test('demo from the welcome banner never writes real data, and exit brings it back', async ({ page }) => {
  const title = 'E2E งานจริงก่อนดูตัวอย่าง';
  await addHubTodo(page, title);
  const before = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);

  await page.locator('#btnTryDemoMode').click();
  await expect(page.locator('#demoModeBanner')).toBeVisible();
  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toHaveCount(0);
  await page.locator('#dailyTrackersList [data-trk-inc]').first().click();
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(before);

  await page.locator('#btnExitDemoMode').filter({ visible: true }).click();
  await expect(page.locator('#demoModeBanner')).toBeHidden();
  await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(before);
});

// --- Demo Mode must never touch real data (localStorage + IndexedDB photos) ---

/** Everything the app keeps on this device, read straight from storage (the UI can hide a wipe). */
async function readDeviceData(page: Page) {
  const photos = await page.evaluate(() => new Promise<string[]>((resolve, reject) => {
    const open = indexedDB.open('vela_media_cache_v1');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = open.result.transaction('photos', 'readonly').objectStore('photos').getAll();
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        open.result.close();
        resolve(req.result.map((p) => JSON.stringify(p)));
      };
    };
  }));
  return { state: await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY), photos };
}

async function seedRealData(page: Page, title: string) {
  await addHubTodo(page, title);
  await page.locator('#inputPhotoUpload').setInputFiles({ name: 'real.png', mimeType: 'image/png', buffer: PNG_1PX });
  await expect(page.locator('#dailyPhotoGrid [data-open-lightbox]')).toHaveCount(1);
  await expect.poll(async () => (await readDeviceData(page)).photos.length).toBe(1);
  return readDeviceData(page);
}

async function clearAllData(page: Page) {
  await page.locator('#btnOpenAuthModal, #btnOpenAuthMobile').filter({ visible: true }).first().click();
  await page.locator('#btnClearAllData').click();
  await page.locator('#chkConfirmWipeUnderstand').check();
  await page.locator('#btnExecuteConfirmModal').click();
  await expect(page.locator('#hubTodoListContainer [data-del-task]')).toHaveCount(0);
  // Give an (unwanted) async IndexedDB wipe time to land before we look
  await page.waitForTimeout(300);
}

for (const entry of ['banner', '?demo=1'] as const) {
  test(`clear all inside demo (${entry}) only clears the sample data`, async ({ page }) => {
    const title = 'E2E งานจริงที่ต้องไม่หาย';
    const before = await seedRealData(page, title);

    if (entry === 'banner') await page.locator('#btnTryDemoMode').click();
    else await page.goto('/?demo=1');
    await expect(page.locator('#demoModeBanner')).toBeVisible();

    await clearAllData(page);
    expect(await readDeviceData(page)).toEqual(before);
    await expect(page.locator('#demoModeBanner')).toBeVisible();

    // Undo inside demo brings the sample back, still without touching storage
    await page.locator('#toastContainer').getByRole('button', { name: 'เรียกคืน (Undo)' }).click();
    await expect(page.locator('#hubTodoListContainer [data-del-task]').first()).toBeVisible();
    expect(await readDeviceData(page)).toEqual(before);

    await page.locator('#btnExitDemoMode').filter({ visible: true }).click();
    await expect(page.locator('#demoModeBanner')).toBeHidden();
    await page.reload();
    await expect(page.locator('#hubTodoListContainer').getByText(title, { exact: true })).toBeVisible();
    await expect(page.locator('#dailyPhotoGrid [data-open-lightbox]')).toHaveCount(1);
  });
}

test('an Undo left over from demo cannot overwrite real data after leaving demo', async ({ page }) => {
  const before = await seedRealData(page, 'E2E งานจริงก่อน Undo ข้ามโหมด');
  await page.locator('#btnTryDemoMode').click();
  await page.locator('#hubTodoListContainer [data-del-task]').first().click();
  await page.locator('#btnExecuteConfirmModal').click();
  const undo = page.locator('#toastContainer').getByRole('button', { name: 'เรียกคืน (Undo)' });
  await expect(undo).toBeVisible();

  await page.locator('#btnExitDemoMode').filter({ visible: true }).click();
  await expect(page.locator('#demoModeBanner')).toBeHidden();
  // Click it the way a fast user would, if it is still on screen
  await undo.evaluateAll((buttons) => buttons.forEach((b) => (b as HTMLElement).click()));
  expect(await readDeviceData(page)).toEqual(before);
  await expect(undo).toHaveCount(0);
});

test('entering demo before photos load from IndexedDB does not wipe them after leaving', async ({ page }) => {
  await seedRealData(page, 'E2E งานจริงก่อนรูปโหลดช้า');

  // Next load: hold back the first IndexedDB getAll (the startup photo hydrate) for 1.5 s,
  // so the user can open demo before their photos are back in memory.
  await page.addInitScript(() => {
    const original = IDBObjectStore.prototype.getAll;
    let delayed = false;
    IDBObjectStore.prototype.getAll = function (this: IDBObjectStore, ...args: any[]) {
      const req = (original as any).apply(this, args) as IDBRequest;
      if (delayed) return req;
      delayed = true;
      let handler: ((ev: Event) => void) | null = null;
      Object.defineProperty(req, 'onsuccess', {
        configurable: true,
        get: () => handler,
        set: (fn) => {
          handler = fn;
          req.addEventListener(
            'success',
            (ev) => setTimeout(() => {
              fn?.call(req, ev);
              (window as any).__e2eHydrateDone = true;
            }, 1500),
            { once: true },
          );
        },
      });
      return req;
    } as typeof original;
  });
  await page.reload();
  await page.locator('#btnTryDemoMode').click();
  await expect(page.locator('#demoModeBanner')).toBeVisible();
  // Stay in demo until the held-back hydrate has finished (it lands while demo is on screen)
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__e2eHydrateDone)), { timeout: 5000 }).toBe(true);
  await page.locator('#btnExitDemoMode').filter({ visible: true }).click();
  await expect(page.locator('#demoModeBanner')).toBeHidden();

  // The old photo must come back, and adding a new one must keep it
  await expect(page.locator('#dailyPhotoGrid [data-open-lightbox]')).toHaveCount(1);
  await page.locator('#inputPhotoUpload').setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: PNG_1PX });
  await expect(page.locator('#dailyPhotoGrid [data-open-lightbox]')).toHaveCount(2);
  await expect.poll(async () => (await readDeviceData(page)).photos.length).toBe(2);
  await page.reload();
  await expect(page.locator('#dailyPhotoGrid [data-open-lightbox]')).toHaveCount(2);
});
