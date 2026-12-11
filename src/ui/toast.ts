// Toasts, with an optional Undo button that restores the snapshot taken by saveUndoSnapshot().
import type { AppCtx } from '../appContext';

let ctx: AppCtx;

export function initToast(appCtx: AppCtx) {
  ctx = appCtx;
}

let lastUndoSnapshot: string | null = null;

export function saveUndoSnapshot() {
  try {
    lastUndoSnapshot = JSON.stringify(ctx.state);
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
    ctx.saveState();
    ctx.renderAll();
    showToast('กู้คืนข้อมูลกลับมาเรียบร้อยแล้ว!', 'success');
  } catch (e) {}
}

export function showToast(message: string, type = 'success', allowUndo = false) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  const colorClasses = type === 'error'
    ? 'bg-rose-600 text-white'
    : type === 'info'
    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
    : 'bg-emerald-600 text-white';
  el.className = `pointer-events-auto px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-xl flex items-center gap-3 transition-all duration-200 ${colorClasses}`;

  const span = document.createElement('span');
  span.textContent = message;
  el.appendChild(span);

  if (allowUndo && lastUndoSnapshot) {
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.setAttribute('data-undo', '');
    undoBtn.className = 'px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-bold underline shrink-0';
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
