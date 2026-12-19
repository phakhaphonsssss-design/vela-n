import { test, expect, openControlled, type Page } from './pwaSite';

// What Android does when a photo is shared to the installed app: a multipart POST navigation to /share-target,
// answered by the real service worker.

async function share(page: Page, files: { name: string; type: string; px: number }[]) {
  await page.evaluate(async (list) => {
    const data = new DataTransfer();
    for (const f of list) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = f.px;
      const g = canvas.getContext('2d')!;
      // Noise: the worst case for JPEG, so the photo really has to be compressed
      const img = g.createImageData(f.px, f.px);
      for (let i = 0; i < img.data.length; i += 4) {
        for (const c of [0, 1, 2]) img.data[i + c] = Math.random() * 255;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), 'image/png'));
      data.items.add(new File([blob], f.name, { type: f.type }));
    }
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = '/share-target';
    form.enctype = 'multipart/form-data';
    const input = document.createElement('input');
    input.type = 'file';
    input.name = 'photos';
    input.multiple = true;
    input.files = data.files;
    form.append(input);
    document.body.append(form);
    form.submit();
  }, files);
}

const inboxExists = (page: Page) => page.evaluate(() => caches.has('vela-shared-photos'));

test('shared photos wait for a confirmation, then are saved small enough to sync', async ({ page, site }) => {
  await openControlled(page, site.url);
  await share(page, [{ name: 'รูปทะเล.png', type: 'image/png', px: 1200 }, { name: 'b.png', type: 'image/png', px: 300 }]);

  const dialog = page.locator('#modalSharedPhotos');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('img')).toHaveCount(2);
  expect(page.url()).toBe(site.url);
  await expect(page.locator('#badgeDayPhotoCount')).toHaveText('0 รูป');
  expect(await inboxExists(page)).toBe(false);

  await page.locator('#inputSharedPhotosCaption').fill('ไปทะเล');
  await page.locator('#btnSaveSharedPhotos').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#badgeDayPhotoCount')).toHaveText('2 รูป');

  const stored = () => page.evaluate(() => new Promise<{ caption: string; size: number }[]>((resolve) => {
    const open = indexedDB.open('vela_media_cache_v1');
    open.onsuccess = () => {
      const all = open.result.transaction('photos').objectStore('photos').getAll();
      all.onsuccess = () => resolve(all.result.map((p: any) => ({ caption: p.caption, size: p.dataUrl.length })));
    };
  }));
  await expect.poll(async () => (await stored()).length).toBe(2);
  for (const p of await stored()) {
    expect(p.caption).toBe('ไปทะเล');
    expect(p.size).toBeLessThanOrEqual(245_000);
  }
  await page.reload();
  await expect(page.locator('#badgeDayPhotoCount')).toHaveText('2 รูป');
  await expect(dialog).toBeHidden();
});

test('"do not save" keeps nothing, and sharing works offline too', async ({ page, site }) => {
  await openControlled(page, site.url);
  await site.stop();
  await share(page, [{ name: 'a.png', type: 'image/png', px: 50 }]);
  await expect(page.locator('#modalSharedPhotos')).toBeVisible();
  await page.locator('#btnCancelSharedPhotos').click();
  await expect(page.locator('#modalSharedPhotos')).toBeHidden();
  await expect(page.locator('#badgeDayPhotoCount')).toHaveText('0 รูป');
  expect(await inboxExists(page)).toBe(false);
});

test('a share without a photo says it failed instead of a broken page', async ({ page, site }) => {
  await openControlled(page, site.url);
  await share(page, [{ name: 'a.pdf', type: 'application/pdf', px: 10 }]);
  await expect(page.locator('#toastContainer')).toContainText('รับรูปที่แชร์มาไม่ได้');
  await expect(page.locator('#view-today')).toBeVisible();
  expect(page.url()).toBe(site.url);
});
