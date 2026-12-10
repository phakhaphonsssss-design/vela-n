// Today journal cards: photo memories (upload, compress, drag-drop, paste), daily reflection
// and the preset tracker library grid.
import type { AppCtx } from '../appContext';
import { CURATED_PRESET_TRACKERS } from '../data/presets';
import { loadAllLocalPhotos } from '../services/localMediaDb';

let ctx: AppCtx;

export function initJournalView(appCtx: AppCtx) {
  ctx = appCtx;
}

export function compressImageFile(file, maxDim = 960, quality = 0.76) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const canvasCtx = canvas.getContext('2d');
        canvasCtx.drawImage(img, 0, 0, w, h);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedDataUrl);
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
  if (!ctx.state.photos) ctx.state.photos = {};
  if (!ctx.state.photos[dStr]) ctx.state.photos[dStr] = [];

  const captionInput = document.getElementById('inputPhotoCaptionDraft') as HTMLInputElement;
  const defaultCaption = captionInput ? captionInput.value.trim() : '';
  const nowTime = new Date().toTimeString().slice(0, 5);

  let addedCount = 0;
  const newlyAddedPhotos = [];
  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    if (!file.type.startsWith('image/')) continue;
    try {
      const dataUrl = await compressImageFile(file, 960, 0.76);
      const photoEntry = {
        id: 'pho_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        dateKey: dStr,
        dataUrl,
        caption: defaultCaption || file.name.replace(/\.[^.]+$/, ''),
        time: nowTime
      };
      ctx.state.photos[dStr].push(photoEntry);
      newlyAddedPhotos.push({ dateKey: dStr, photo: photoEntry });
      addedCount++;
    } catch (err) {
      console.warn('Image compress error:', err);
    }
  }

  if (addedCount > 0) {
    if (captionInput) captionInput.value = '';
    ctx.saveState(false, { changedPhotos: newlyAddedPhotos, photosChanged: true, syncRoot: false });
    renderDailyPhotoMemories();
    ctx.showToast(`เพิ่มรูปภาพ ${addedCount} รูปลงในวันที่ ${dStr} เรียบร้อยแล้ว!`);
  }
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
      <div id="dropzoneEmptyPhoto" class="col-span-2 sm:col-span-3 md:col-span-4 lg:col-span-5 py-8 px-4 rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/60 dark:hover:border-emerald-500/60 bg-zinc-50/50 dark:bg-zinc-800/20 text-center cursor-pointer transition flex flex-col items-center justify-center gap-1.5">
        <span class="text-2xl">📷</span>
        <p class="text-xs font-semibold text-zinc-700 dark:text-zinc-300">ยังไม่มีรูปภาพในวันที่ ${dStr} · คลิกที่นี่เพื่อเลือกรูป หรือลากรูปมาวางได้เลย</p>
        <p class="text-[11px] text-zinc-400">สามารถกด Ctrl+V เพื่อวางภาพหน้าจอหรือรูปที่คัดลอกมาได้ทันที</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = dayPhotos.map(p => `
    <div class="group relative rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800 aspect-square shadow-sm cursor-pointer" data-open-lightbox="${p.id}">
      <img src="${p.dataUrl}" alt="${p.caption || 'Memory'}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
      <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2.5 text-white">
        <p class="text-xs font-semibold truncate">${p.caption || 'ภาพความทรงจำ'}</p>
        <p class="text-[10px] font-mono opacity-75">⏰ ${p.time || ''}</p>
      </div>
      <button type="button" data-del-photo="${p.id}" class="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white text-xs opacity-0 group-hover:opacity-100 hover:bg-rose-600 transition flex items-center justify-center" title="ลบรูปนี้">✕</button>
    </div>
  `).join('') + `
    <button type="button" id="btnAddMorePhotoTile" class="rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 aspect-square flex flex-col items-center justify-center gap-1 text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition">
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
      ? 'biofactor-btn px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white border border-indigo-600 shadow-sm'
      : 'biofactor-btn px-3 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800';
  });
}

export function renderPresetLibraryModal() {
  const grid = document.getElementById('presetLibraryGrid');
  if (!grid) return;
  grid.innerHTML = CURATED_PRESET_TRACKERS.map(preset => {
    const alreadyExists = ctx.state.trackers.some(t => t.id === preset.id || t.name === preset.name);
    return `
      <div class="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/40 flex flex-col justify-between gap-3">
        <div class="flex items-start gap-3">
          <span class="w-10 h-10 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700 flex items-center justify-center text-xl shrink-0">${preset.icon}</span>
          <div>
            <h4 class="text-sm font-bold">${preset.name}</h4>
            <p class="text-[11px] font-mono text-zinc-400">เป้าหมายแนะนำ: ${preset.target} ${preset.unit}/วัน</p>
            <p class="text-xs text-zinc-500 dark:text-zinc-400 mt-1">${preset.desc}</p>
          </div>
        </div>
        <button type="button" data-add-preset="${preset.id}" ${alreadyExists ? 'disabled' : ''}
          class="w-full py-2 rounded-xl text-xs font-semibold ${alreadyExists ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed' : 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:opacity-90'}">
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

export function hydrateLocalPhotos() {
  // Hydrate local photos from IndexedDB (never bloats localStorage 5MB quota)
  loadAllLocalPhotos()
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
}
