// Custom tracker builder modal (create & edit, colour picker).
import type { AppCtx } from '../appContext';
import { clampWeeklyGoal } from '../utils/lifeMetrics';
import { displayColor } from './heatmapColors';

let ctx: AppCtx;

export function initTrackerModal(appCtx: AppCtx) {
  ctx = appCtx;
}

let modalTracker: HTMLElement | null = null;

function markSelectedColor() {
  const shown = displayColor(ctx.state.selectedColorModal);
  document.querySelectorAll('#trackerColorPicker .color-choice').forEach(btn => {
    const isSelected = btn.getAttribute('data-color') === shown;
    btn.classList.toggle('ring-2', isSelected);
    btn.classList.toggle('ring-ink', isSelected);
    btn.setAttribute('aria-pressed', String(isSelected));
  });
}

export function openTrackerModal(editTrackerId = '') {
  const editInput = document.getElementById('inputTrackerEditId') as HTMLInputElement;
  const titleEl = document.getElementById('modalTrackerTitle');
  const weeklySelect = document.getElementById('selectTrackerWeeklyGoal') as HTMLInputElement;
  if (editTrackerId) {
    const tr = ctx.state.trackers.find(t => t.id === editTrackerId);
    if (tr) {
      editInput.value = tr.id;
      titleEl.textContent = `แก้ไขหัวข้อ: ${tr.name}`;
      (document.getElementById('inputTrackerName') as HTMLInputElement).value = tr.name;
      (document.getElementById('inputTrackerIcon') as HTMLInputElement).value = tr.icon;
      (document.getElementById('inputTrackerUnit') as HTMLInputElement).value = tr.unit;
      (document.getElementById('inputTrackerTarget') as HTMLInputElement).value = tr.target;
      (document.getElementById('inputTrackerStep') as HTMLInputElement).value = tr.step || 1;
      if (weeklySelect) weeklySelect.value = String(clampWeeklyGoal(tr.weeklyGoal ?? 7));
      ctx.state.selectedColorModal = tr.color || 'emerald';
    }
  } else {
    editInput.value = '';
    titleEl.textContent = 'สร้างหัวข้อแทร็กชีวิตใหม่';
    (document.getElementById('formCustomTracker') as HTMLFormElement).reset();
    if (weeklySelect) weeklySelect.value = '7';
    ctx.state.selectedColorModal = 'emerald';
  }
  markSelectedColor();
  modalTracker.classList.remove('hidden');
  modalTracker.classList.add('flex');
}

export function closeTrackerModal() {
  modalTracker.classList.add('hidden');
  modalTracker.classList.remove('flex');
}

export function bindTrackerModalEvents() {
  modalTracker = document.getElementById('modalTrackerBuilder');
  document.getElementById('btnQuickNewTracker')?.addEventListener('click', () => openTrackerModal(''));
  document.getElementById('btnAddTrackerFromHub')?.addEventListener('click', () => openTrackerModal(''));
  document.getElementById('btnCreateTrackerModalOpen')?.addEventListener('click', () => openTrackerModal(''));
  document.getElementById('btnCloseTrackerModal')?.addEventListener('click', closeTrackerModal);
  document.getElementById('btnCancelTrackerModal')?.addEventListener('click', closeTrackerModal);

  // Color picker inside Tracker Modal
  document.querySelectorAll('#trackerColorPicker .color-choice').forEach(btn => {
    btn.addEventListener('click', () => {
      ctx.state.selectedColorModal = btn.getAttribute('data-color');
      markSelectedColor();
    });
  });

  document.getElementById('formCustomTracker').addEventListener('submit', e => {
    e.preventDefault();
    const editId = (document.getElementById('inputTrackerEditId') as HTMLInputElement).value;
    const name = (document.getElementById('inputTrackerName') as HTMLInputElement).value.trim();
    const icon = (document.getElementById('inputTrackerIcon') as HTMLInputElement).value.trim() || '🌱';
    const unit = (document.getElementById('inputTrackerUnit') as HTMLInputElement).value.trim() || 'ครั้ง';
    const target = Number((document.getElementById('inputTrackerTarget') as HTMLInputElement).value) || 1;
    const step = Number((document.getElementById('inputTrackerStep') as HTMLInputElement).value) || 1;
    const weeklyGoal = clampWeeklyGoal((document.getElementById('selectTrackerWeeklyGoal') as HTMLInputElement)?.value ?? 7);
    const color = ctx.state.selectedColorModal || 'emerald';

    if (editId) {
      const tr = ctx.state.trackers.find(t => t.id === editId);
      if (tr) {
        tr.name = name;
        tr.icon = icon;
        tr.unit = unit;
        tr.target = target;
        tr.step = step;
        tr.weeklyGoal = weeklyGoal;
        tr.color = color;
      }
      ctx.showToast(`อัปเดตหัวข้อ "${name}" เรียบร้อยแล้ว`);
    } else {
      const newId = 'trk_' + Date.now();
      ctx.state.trackers.push({ id: newId, name, icon, unit, target, step, weeklyGoal, color });
      ctx.showToast(`เพิ่มหัวข้อ "${name}" พร้อมสร้างตาราง Heatmap แล้ว`);
    }
    ctx.saveState(false, { syncRoot: true });
    closeTrackerModal();
    ctx.renderAll();
  });
}
