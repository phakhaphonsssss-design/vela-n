// Rest-day toggle (keeps streaks safe) and the mobile quick-add floating button.
import type { AppCtx } from '../appContext';
import { renderTodayHubFast } from '../render';
import { applySectionCollapsePrefs } from '../views/today';
import { openTaskModal } from './taskModal';

let ctx: AppCtx;

export function initQuickActions(appCtx: AppCtx) {
  ctx = appCtx;
}

export function toggleRestDayForSelectedDate() {
  const dStr = ctx.state.selectedDate;
  if (!Array.isArray(ctx.state.restDays)) ctx.state.restDays = [];
  const exists = ctx.state.restDays.includes(dStr);
  if (exists) {
    ctx.state.restDays = ctx.state.restDays.filter((d) => d !== dStr);
    ctx.showToast(`ยกเลิกวันพักสำหรับวันที่ ${dStr} แล้ว`);
  } else {
    ctx.state.restDays = [...ctx.state.restDays, dStr].sort();
    ctx.showToast(`🛌 ตั้งวันที่ ${dStr} เป็นวันพัก (Rest Day) — สถิติ Streak ของคุณปลอดภัย!`);
  }
  ctx.saveState(false, { syncRoot: true });
  renderTodayHubFast();
}

export function bindRestDayEvents() {
  document.getElementById('btnToggleRestDay')?.addEventListener('click', toggleRestDayForSelectedDate);
}

export function bindFabEvents() {
  // Mobile Quick-Add Floating Action Button (FAB)
  const fabMenu = document.getElementById('mobileFabMenu');
  const fabMainBtn = document.getElementById('btnMobileFabMain');
  function setFabOpen(open) {
    if (!fabMenu || !fabMainBtn) return;
    fabMenu.classList.toggle('hidden', !open);
    fabMenu.classList.toggle('flex', open);
    fabMainBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    fabMainBtn.textContent = open ? '✕' : '＋';
  }
  fabMainBtn?.addEventListener('click', () => {
    const isOpen = fabMainBtn.getAttribute('aria-expanded') === 'true';
    setFabOpen(!isOpen);
  });
  document.getElementById('btnFabMood')?.addEventListener('click', () => {
    setFabOpen(false);
    ctx.switchView('mood');
  });
  document.getElementById('btnFabTask')?.addEventListener('click', () => {
    setFabOpen(false);
    openTaskModal(ctx.state.selectedDate, 'once');
  });
  document.getElementById('btnFabPhoto')?.addEventListener('click', () => {
    setFabOpen(false);
    ctx.switchView('today');
    if (ctx.state.sectionPrefs?.hubPhotosCollapsed) {
      ctx.state.sectionPrefs.hubPhotosCollapsed = false;
      applySectionCollapsePrefs();
    }
    document.getElementById('dailyPhotoSection')?.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => document.getElementById('inputPhotoUpload')?.click(), 200);
  });
  document.getElementById('btnFabRestDay')?.addEventListener('click', () => {
    setFabOpen(false);
    toggleRestDayForSelectedDate();
  });
}
