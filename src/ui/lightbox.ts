// Photo lightbox: open a day photo, edit its caption, or delete it.
import type { AppCtx } from '../appContext';
import { renderDailyPhotoMemories } from '../views/journal';
import { saveUndoSnapshot } from './toast';
import { openSafetyConfirm } from './confirmModal';

let ctx: AppCtx;

export function initLightbox(appCtx: AppCtx) {
  ctx = appCtx;
}

let activeLightboxPhotoId: string | null = null;
let lightboxModal: HTMLElement | null = null;

function closePhotoLightbox() {
  lightboxModal.classList.add('hidden');
  lightboxModal.classList.remove('flex');
  activeLightboxPhotoId = null;
}

export function bindLightboxEvents() {
  // Lightbox Modal Controls
  lightboxModal = document.getElementById('modalPhotoLightbox');
  document.getElementById('btnClosePhotoLightbox').addEventListener('click', closePhotoLightbox);

  document.getElementById('btnSaveLightboxCaption').addEventListener('click', () => {
    const dStr = ctx.state.selectedDate;
    const list = (ctx.state.photos && ctx.state.photos[dStr]) || [];
    const found = list.find(p => p.id === activeLightboxPhotoId);
    if (found) {
      found.caption = (document.getElementById('inputLightboxCaption') as HTMLInputElement).value.trim();
      ctx.saveState(false, { changedPhotos: [{ dateKey: dStr, photo: found }], photosChanged: true, syncRoot: false });
      renderDailyPhotoMemories();
      closePhotoLightbox();
      ctx.showToast('บันทึกคำบรรยายภาพเรียบร้อยแล้ว');
    }
  });
  document.getElementById('btnDeleteLightboxPhoto').addEventListener('click', () => {
    const dStr = ctx.state.selectedDate;
    if (ctx.state.photos && ctx.state.photos[dStr] && activeLightboxPhotoId) {
      const targetId = activeLightboxPhotoId;
      openSafetyConfirm({
        title: 'ยืนยันการลบรูปภาพนี้?',
        message: `รูปภาพนี้จะถูกลบออกจากอัลบั้มของวันที่ ${dStr}`,
        confirmText: 'ลบรูปภาพ',
        requireCheckbox: false,
        onConfirm: () => {
          saveUndoSnapshot();
          ctx.state.photos[dStr] = ctx.state.photos[dStr].filter(p => p.id !== targetId);
          ctx.saveState(false, { deletedPhotoId: targetId, photosChanged: true, syncRoot: false });
          renderDailyPhotoMemories();
          closePhotoLightbox();
          ctx.showToast('ลบรูปภาพเรียบร้อยแล้ว', 'info', true);
        }
      });
    }
  });
}

/** Delegated click on a photo tile. Returns true when it handled the click. */
export function handleOpenLightboxClick(target: Element): boolean {
  const openLbBtn = target.closest('[data-open-lightbox]');
  if (openLbBtn) {
    const pId = openLbBtn.getAttribute('data-open-lightbox');
    const dStr = ctx.state.selectedDate;
    const list = (ctx.state.photos && ctx.state.photos[dStr]) || [];
    const found = list.find(p => p.id === pId);
    if (found) {
      activeLightboxPhotoId = found.id;
      document.getElementById('lightboxDateBadge').textContent = `${dStr} · เวลา ${found.time || ''}`;
      document.getElementById('lightboxTitle').textContent = found.caption || 'ภาพความทรงจำประจำวัน';
      (document.getElementById('lightboxImageEl') as HTMLImageElement).src = found.dataUrl;
      (document.getElementById('inputLightboxCaption') as HTMLInputElement).value = found.caption || '';
      const lb = document.getElementById('modalPhotoLightbox');
      lb.classList.remove('hidden');
      lb.classList.add('flex');
    }
    return true;
  }
  return false;
}
