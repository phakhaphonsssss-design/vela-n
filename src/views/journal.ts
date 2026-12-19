// Today journal cards: photo memories (upload, compress, drag-drop, paste), daily reflection
// and the preset tracker library grid.
import type { AppCtx } from '../appContext';
import { CURATED_PRESET_TRACKERS } from '../data/presets';
import { loadAllLocalPhotos } from '../services/localMediaDb';
import { compressToLimit, fitWithin } from '../utils/photoCompression';

let ctx: AppCtx;

export function initJournalView(appCtx: AppCtx) {
  ctx = appCtx;
}

/** Reads an image file and JPEG-encodes it small enough for the cloud (adaptive, see utils/photoCompression). */
export function compressImageFile(file): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const canvasCtx = canvas.getContext('2d');
        const dataUrl = compressToLimit((maxDim, quality) => {
          const { w, h } = fitWithin(img.width, img.height, maxDim);
          canvas.width = w;
          canvas.height = h;
          canvasCtx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', quality);
        });
        if (dataUrl) resolve(dataUrl);
        else reject(new Error('photo too large after compression'));
      };
      img.onerror = reject;
      img.src = ev.target.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function handleFilesUpload(fileList) {
  if (!fileList || !fileList.length) return;
  const dStr = ctx.state.selectedDate;

  const captionInput = document.getElementById('inputPhotoCaptionDraft') as HTMLInputElement;
  const defaultCaption = captionInput ? captionInput.value.trim() : '';

  let failedCount = 0;
  const added = [];
  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    if (!file.type.startsWith('image/')) continue;
    try {
      added.push({ dataUrl: await compressImageFile(file), caption: defaultCaption || file.name.replace(/\.[^.]+$/, '') });
    } catch (err) {
      failedCount++;
      console.warn('Image compress error:', err);
    }
  }
  if (failedCount > 0) {
    ctx.showToast(`เพิ่มรูปไม่ได้ ${failedCount} รูป ลองใช้รูปที่เล็กลงหรือถ่ายภาพหน้าจอแทน`, 'error');
  }

  if (added.length > 0) {
    if (captionInput) captionInput.value = '';
    addPhotosToDay(dStr, added);
  }
}

/** Save already compressed photos (see compressImageFile) to a day. */
export function addPhotosToDay(dStr: string, photos: { dataUrl: string; caption: string }[]) {
  if (!ctx.state.photos) ctx.state.photos = {};
  if (!ctx.state.photos[dStr]) ctx.state.photos[dStr] = [];
  const time = new Date().toTimeString().slice(0, 5);
  const changedPhotos = photos.map(({ dataUrl, caption }) => ({
    dateKey: dStr,
    photo: { id: 'pho_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), dateKey: dStr, dataUrl, caption, time }
  }));
  ctx.state.photos[dStr].push(...changedPhotos.map((c) => c.photo));
  ctx.saveState(false, { changedPhotos, photosChanged: true, syncRoot: false });
  renderDailyPhotoMemories();
  ctx.showToast(`เพิ่มรูปภาพ ${photos.length} รูปลงในวันที่ ${dStr} เรียบร้อยแล้ว!`);
}

export function renderDailyPhotoMemories() {
  const dStr = ctx.state.selectedDate;
  if (!ctx.state.photos) ctx.state.photos = {};
  const dayPhotos = ctx.state.photos[dStr] || [];

  const countBadge = document.getElementById('badgeDayPhotoCount');
  if (countBadge) countBadge.textContent = `${dayPhotos.length} รูป`;

  const grid = document.getElementById('dailyPhotoGrid');
  if (!grid) return;

  if (dayPhotos.length === 0) {
    grid.innerHTML = `
      <div id="dropzoneEmptyPhoto" class="col-span-2 sm:col-span-3 md:col-span-4 lg:col-span-5 py-8 px-4 rounded-2xl border-2 border-dashed border-line hover:border-focus bg-paper text-center cursor-pointer transition flex flex-col items-center justify-center gap-1.5">
        <p class="text-xs font-semibold text-ink">ยังไม่มีรูปภาพในวันที่ ${dStr} · คลิกที่นี่เพื่อเลือกรูป หรือลากรูปมาวางได้เลย</p>
        <p class="text-xs text-ink-2">สามารถกด Ctrl+V เพื่อวางภาพหน้าจอหรือรูปที่คัดลอกมาได้ทันที</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = dayPhotos.map(p => `
    <div class="group relative rounded-2xl overflow-hidden border border-line bg-paper aspect-square">
      <button type="button" data-open-lightbox="${p.id}" aria-label="เปิดรูป ${p.caption || p.time || ''}" class="absolute inset-0 w-full h-full text-left">
      <img src="${p.dataUrl}" alt="${p.caption || 'Memory'}" class="w-full h-full object-cover " />
      <div class="absolute inset-x-0 bottom-0 bg-black/60 p-2.5 text-white">
        <p class="text-xs font-semibold truncate">${p.caption || 'ภาพความทรงจำ'}</p>
        <p class="text-xs tabular-nums">${p.time || ''}</p>
      </div>
      </button>
      <button type="button" data-del-photo="${p.id}" aria-label="ลบรูปนี้" class="tap-target absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white text-xs lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-danger transition flex items-center justify-center" title="ลบรูปนี้">✕</button>
    </div>
  `).join('') + `
    <button type="button" id="btnAddMorePhotoTile" class="rounded-2xl border-2 border-dashed border-line hover:border-focus aspect-square flex flex-col items-center justify-center gap-1 text-ink-2 hover:text-focus transition">
      <span class="text-2xl">＋</span>
      <span class="text-xs font-semibold">เพิ่มรูปอีก</span>
    </button>
  `;
}

export function renderDailyReflectionCard() {
  const dStr = ctx.state.selectedDate;
  if (!ctx.state.reflections) ctx.state.reflections = {};
  const ref = ctx.state.reflections[dStr] || { win: '', gratitude: '', factors: [] };

  const winInput = document.getElementById('inputDailyWin') as HTMLInputElement;
  const gratInput = document.getElementById('inputDailyGratitude') as HTMLInputElement;
  if (winInput) winInput.value = ref.win || '';
  if (gratInput) gratInput.value = ref.gratitude || '';

  document.querySelectorAll('.biofactor-btn').forEach(btn => {
    const factor = btn.getAttribute('data-biofactor');
    const isActive = Array.isArray(ref.factors) && ref.factors.includes(factor);
    btn.className = isActive
      ? 'biofactor-btn px-3 min-h-11 lg:min-h-9 rounded-full text-xs font-semibold bg-indigo-600 text-white border border-indigo-600'
      : 'biofactor-btn px-3 min-h-11 lg:min-h-9 rounded-full text-xs font-medium border border-line text-ink bg-surface hover:bg-paper';
  });
}

export function renderPresetLibraryModal() {
  const grid = document.getElementById('presetLibraryGrid');
  if (!grid) return;
  grid.innerHTML = CURATED_PRESET_TRACKERS.map(preset => {
    const alreadyExists = ctx.state.trackers.some(t => t.id === preset.id || t.name === preset.name);
    return `
      <div class="p-4 rounded-2xl border border-line bg-paper flex flex-col justify-between gap-3">
        <div class="flex items-start gap-3">
          <span class="w-10 h-10 rounded-xl bg-surface border border-line flex items-center justify-center text-xl shrink-0">${preset.icon}</span>
          <div>
            <h4 class="text-sm font-bold">${preset.name}</h4>
            <p class="text-xs tabular-nums text-ink-2">เป้าหมายแนะนำ: ${preset.target} ${preset.unit}/วัน</p>
            <p class="text-xs text-ink-2 mt-1">${preset.desc}</p>
          </div>
        </div>
        <button type="button" data-add-preset="${preset.id}" ${alreadyExists ? 'disabled' : ''}
          class="w-full py-2 rounded-xl text-xs font-semibold ${alreadyExists ? 'bg-zinc-200 dark:bg-zinc-800 text-ink-2 cursor-not-allowed' : 'bg-focus text-white dark:text-zinc-950 hover:opacity-90'}">
          ${alreadyExists ? '✓ มีในตารางของคุณแล้ว' : '+ เพิ่มหัวข้อนี้เข้าตาราง'}
        </button>
      </div>
    `;
  }).join('');
}

export function bindReflectionEvents() {
  // Daily Reflection & Bio-Factors Save
  document.querySelectorAll('.biofactor-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const factor = btn.getAttribute('data-biofactor');
      const dStr = ctx.state.selectedDate;
      if (!ctx.state.reflections) ctx.state.reflections = {};
      if (!ctx.state.reflections[dStr]) ctx.state.reflections[dStr] = { win: '', gratitude: '', factors: [] };
      const list = ctx.state.reflections[dStr].factors || [];
      if (list.includes(factor)) {
        ctx.state.reflections[dStr].factors = list.filter(f => f !== factor);
      } else {
        ctx.state.reflections[dStr].factors = [...list, factor];
      }
      ctx.saveState(false, { dirtyDate: dStr, syncRoot: false });
      renderDailyReflectionCard();
    });
  });

  document.getElementById('btnSaveDailyReflection').addEventListener('click', () => {
    const dStr = ctx.state.selectedDate;
    if (!ctx.state.reflections) ctx.state.reflections = {};
    const existingFactors = (ctx.state.reflections[dStr] && ctx.state.reflections[dStr].factors) ? ctx.state.reflections[dStr].factors : [];
    ctx.state.reflections[dStr] = {
      win: (document.getElementById('inputDailyWin') as HTMLInputElement).value.trim(),
      gratitude: (document.getElementById('inputDailyGratitude') as HTMLInputElement).value.trim(),
      factors: existingFactors,
      tags: existingFactors
    };
    ctx.saveState(false, { dirtyDate: dStr, syncRoot: false });
    ctx.showToast(`บันทึกปัจจัยแวดล้อม & บันทึกของวันที่ ${dStr} เรียบร้อยแล้ว`);
  });
}

export function bindPhotoEvents() {
  // Photo Memories Upload, Paste, Drag-and-Drop & Lightbox
  const photoInput = document.getElementById('inputPhotoUpload');
  document.getElementById('btnTriggerPhotoUpload')?.addEventListener('click', () => photoInput.click());
  document.getElementById('btnQuickAddPhoto')?.addEventListener('click', () => {
    ctx.switchView('today');
    document.getElementById('dailyPhotoSection')?.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => photoInput.click(), 250);
  });

  photoInput.addEventListener('change', e => {
    if ((e.target as HTMLInputElement).files && (e.target as HTMLInputElement).files.length) {
      handleFilesUpload((e.target as HTMLInputElement).files);
      (e.target as HTMLInputElement).value = '';
    }
  });

  // Drag and drop on dailyPhotoSection
  const photoSection = document.getElementById('dailyPhotoSection');
  photoSection.addEventListener('dragover', e => {
    e.preventDefault();
    photoSection.classList.add('ring-2', 'ring-emerald-500');
  });
  photoSection.addEventListener('dragleave', () => {
    photoSection.classList.remove('ring-2', 'ring-emerald-500');
  });
  photoSection.addEventListener('drop', e => {
    e.preventDefault();
    photoSection.classList.remove('ring-2', 'ring-emerald-500');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      handleFilesUpload(e.dataTransfer.files);
    }
  });

  // Clipboard Paste Image (Ctrl+V anywhere when not typing text)
  window.addEventListener('paste', e => {
    if (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length > 0) {
      handleFilesUpload(e.clipboardData.files);
    }
  });
}

let localPhotosReady: Promise<void> = Promise.resolve();

/**
 * Resolves once the latest IndexedDB photo hydrate has merged into state.
 * Writing photos back before then would replace the store with an incomplete set.
 */
export function whenLocalPhotosReady(): Promise<void> {
  return localPhotosReady;
}

export function hydrateLocalPhotos(): Promise<void> {
  // Hydrate local photos from IndexedDB (never bloats localStorage 5MB quota)
  localPhotosReady = loadAllLocalPhotos()
    .then((idbPhotos) => {
      if (!ctx.isDemoMode && idbPhotos && Object.keys(idbPhotos).length > 0) {
        const mergedPhotos = { ...(ctx.state.photos || {}) };
        for (const [dateKey, list] of Object.entries(idbPhotos)) {
          const byId = new Map();
          for (const p of mergedPhotos[dateKey] || []) byId.set(p.id, p);
          for (const p of (list as any[]) || []) byId.set(p.id, p);
          mergedPhotos[dateKey] = Array.from(byId.values());
        }
        ctx.state.photos = mergedPhotos;
        renderDailyPhotoMemories();
      }
    })
    .catch(() => {});
  return localPhotosReady;
}
