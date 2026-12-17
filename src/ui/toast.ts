// Toasts, with an optional Undo button that restores the snapshot taken by saveUndoSnapshot().
import type { AppCtx } from '../appContext';

let ctx: AppCtx;

export function initToast(appCtx: AppCtx) {
  ctx = appCtx;
}

let lastUndoSnapshot: string | null = null;
let lastUndoFullSync = false;

/**
 * Remember the current state for the Undo button.
 * fullSyncOnRestore: undoing re-sends every day and photo to the cloud (the action being undone
 * removed them there, e.g. clear all data).
 */
export function saveUndoSnapshot(opts: { fullSyncOnRestore?: boolean } = {}) {
  try {
    lastUndoSnapshot = JSON.stringify(ctx.state);
    lastUndoFullSync = Boolean(opts.fullSyncOnRestore);
  } catch (e) {}
}

/** Forget the snapshot (and any Undo button still on screen) when entering/leaving Demo Mode: it belongs to the other data set. */
export function clearUndoSnapshot() {
  lastUndoSnapshot = null;
  document.querySelectorAll('#toastContainer [data-undo]').forEach((btn) => btn.remove());
}

export function restoreUndoSnapshot() {
  if (!lastUndoSnapshot) return;
  try {
    ctx.replaceState(JSON.parse(lastUndoSnapshot));
    lastUndoSnapshot = null;
    // photosChanged: put restored photos back in IndexedDB (and back in the cloud if their delete went through)
    ctx.saveState(false, lastUndoFullSync ? { fullSync: true, photosChanged: true } : { photosChanged: true });
    lastUndoFullSync = false;
    ctx.renderAll();
    showToast('กู้คืนข้อมูลกลับมาเรียบร้อยแล้ว!', 'success');
  } catch (e) {}
}

export function showToast(message: string, type = 'success', allowUndo = false) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  const colorClasses = type === 'error'
    ? 'bg-danger text-white dark:text-zinc-950'
    : type === 'info'
    ? 'bg-ink text-paper'
    : 'bg-core text-white dark:text-zinc-950';
  el.className = `pointer-events-auto px-4 py-2.5 rounded-lg text-[13px] font-medium shadow-lg flex items-center gap-3 transition-all duration-200 ${colorClasses}`;

  const span = document.createElement('span');
  span.textContent = message;
  el.appendChild(span);

  if (allowUndo && lastUndoSnapshot) {
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.setAttribute('data-undo', '');
    undoBtn.className = 'px-2.5 py-1 min-h-9 rounded-lg border border-current text-xs font-semibold shrink-0';
    undoBtn.textContent = 'เรียกคืน (Undo)';
    undoBtn.addEventListener('click', () => {
      restoreUndoSnapshot();
      el.remove();
    });
    el.appendChild(undoBtn);
  }

  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 250);
  }, allowUndo ? 5500 : 2800);
}
