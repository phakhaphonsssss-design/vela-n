// Photos shared to VELA from another app: shows them and saves to today only after the user confirms.
import type { AppCtx } from '../appContext';
import { addPhotosToDay, compressImageFile } from '../views/journal';
import { takeSharedPhotos } from '../utils/shareInbox';
import { getTodayISO } from '../utils/dates';

let ctx: AppCtx;
let dateKey = '';
let dataUrls: string[] = [];

export function initSharedPhotos(appCtx: AppCtx) {
  ctx = appCtx;
}

export function showShareFailed() {
  ctx.showToast('รับรูปที่แชร์มาไม่ได้ ลองแชร์อีกครั้ง หรือกด "เลือกรูป" ในหน้าวันนี้', 'error');
}

export async function openSharedPhotos() {
  let files: Blob[] = [];
  try {
    files = await takeSharedPhotos(window.caches);
  } catch (err) {
    console.warn('Shared photo read notice:', err);
  }
  if (!files.length) return showShareFailed();

  ctx.showToast('กำลังเตรียมรูป...', 'info');
  dateKey = getTodayISO();
  dataUrls = [];
  for (const file of files) {
    try {
      dataUrls.push(await compressImageFile(file));
    } catch (err) {
      console.warn('Image compress error:', err);
    }
  }
  const failed = files.length - dataUrls.length;
  if (failed) ctx.showToast(`เปิดรูปไม่ได้ ${failed} รูป ลองแชร์เป็นไฟล์ JPG หรือภาพหน้าจอแทน`, 'error');
  if (!dataUrls.length) return;

  document.getElementById('sharedPhotosPreview').replaceChildren(...dataUrls.map((src, i) => {
    const img = document.createElement('img');
    img.src = src;
    img.alt = `รูปที่แชร์มา ${i + 1}`;
    img.className = 'w-full aspect-square object-cover rounded-lg border border-line';
    return img;
  }));
  document.getElementById('btnSaveSharedPhotos').textContent = `บันทึก ${dataUrls.length} รูป`;
  (document.getElementById('inputSharedPhotosCaption') as HTMLInputElement).value = '';
  const modal = document.getElementById('modalSharedPhotos');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.getElementById('sharedPhotosTitle').focus();
}

function closeSharedPhotos() {
  const modal = document.getElementById('modalSharedPhotos');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  dataUrls = [];
}

export function bindSharedPhotosEvents() {
  document.getElementById('btnCancelSharedPhotos').addEventListener('click', closeSharedPhotos);
  document.getElementById('formSharedPhotos').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!dataUrls.length) return;
    const caption = (document.getElementById('inputSharedPhotosCaption') as HTMLInputElement).value.trim();
    addPhotosToDay(dateKey, dataUrls.map((dataUrl) => ({ dataUrl, caption })));
    closeSharedPhotos();
    document.getElementById('dailyPhotoSection')?.scrollIntoView({ block: 'start' });
  });
}
