// View switching (nav buttons + title) and selecting a day to inspect.
import type { AppCtx } from '../appContext';
import { renderFullHabitHeatmaps } from '../views/habits';
import { renderMoodAtlasView } from '../views/mood';
import { renderTodosView } from '../views/todos';
import { renderCalendarView } from '../views/calendar';
import { renderAnalyticsCharts } from '../views/analytics';
import { addDaysISO, getTodayISO } from '../utils/dates';

let ctx: AppCtx;

export function initNavigation(appCtx: AppCtx) {
  ctx = appCtx;
}

const VIEW_TITLES: Record<string, string> = {
  today: 'ภาพรวมชีวิตประจำวัน',
  habits: 'นิสัย',
  mood: 'อารมณ์',
  todos: 'งาน',
  calendar: 'ปฏิทิน',
  analytics: 'สรุป'
};

function markCurrent(btn: Element, isCurrent: boolean) {
  if (isCurrent) btn.setAttribute('aria-current', 'page');
  else btn.removeAttribute('aria-current');
}

export function switchView(viewName) {
  ctx.state.activeView = viewName;
  document.querySelectorAll('.view-section').forEach(sec => sec.classList.add('hidden'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.remove('hidden');

  // Highlight active nav buttons
  document.querySelectorAll('.nav-btn').forEach(btn => {
    const isMatch = btn.getAttribute('data-nav') === viewName;
    markCurrent(btn, isMatch);
    btn.className = isMatch
      ? 'nav-btn w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-semibold bg-focus/10 text-focus transition-colors'
      : 'nav-btn w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium text-ink-2 hover:bg-paper transition-colors';
  });

  document.querySelectorAll('.nav-btn-mobile').forEach(btn => {
    // The calendar is a tab of the tasks page on mobile
    const isMatch = btn.getAttribute('data-nav') === (viewName === 'calendar' ? 'todos' : viewName);
    markCurrent(btn, isMatch);
    btn.className = isMatch
      ? 'nav-btn-mobile min-h-12 flex flex-col items-center justify-center py-1 rounded-lg text-xs font-semibold text-focus bg-focus/10'
      : 'nav-btn-mobile min-h-12 flex flex-col items-center justify-center py-1 rounded-lg text-xs font-medium text-ink-2';
  });

  document.getElementById('taskViewTabs')?.classList.toggle('hidden', viewName !== 'todos' && viewName !== 'calendar');
  document.querySelectorAll('.task-view-tab').forEach(btn => {
    const isMatch = btn.getAttribute('data-nav') === viewName;
    markCurrent(btn, isMatch);
    btn.className = isMatch
      ? 'task-view-tab min-h-11 rounded-lg text-[13px] font-semibold bg-focus/10 text-focus'
      : 'task-view-tab min-h-11 rounded-lg text-[13px] font-medium text-ink-2';
  });

  document.getElementById('mainViewTitle').textContent = VIEW_TITLES[viewName] || 'VELA';

  // Scoped tab rendering so hidden tabs don't slow down Today Hub clicks
  if (viewName === 'habits') {
    renderFullHabitHeatmaps();
  } else if (viewName === 'mood') {
    renderMoodAtlasView();
  } else if (viewName === 'todos') {
    renderTodosView();
  } else if (viewName === 'calendar') {
    renderCalendarView();
  } else if (viewName === 'analytics') {
    setTimeout(renderAnalyticsCharts, 40);
  }
}

export function selectDateAndInspect(dateStr, switchToHub = false) {
  ctx.state.selectedDate = dateStr;
  ctx.state.calendarFocusDate = dateStr;
  ctx.saveState(true);
  if (switchToHub) {
    switchView('today');
  }
  ctx.renderAll();
}

export function bindNavEvents() {
  // Navigation clicks
  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchView(btn.getAttribute('data-nav'));
    });
  });
}

export function bindDateAndShortcutEvents() {
  // Date selectors
  document.getElementById('inputGlobalDate').addEventListener('change', (e: Event & { target: HTMLInputElement }) => {
    if (e.target.value) selectDateAndInspect(e.target.value, false);
  });
  document.getElementById('inputMobileDate').addEventListener('change', (e: Event & { target: HTMLInputElement }) => {
    if (e.target.value) selectDateAndInspect(e.target.value, false);
  });
  document.getElementById('btnPrevDaySidebar').addEventListener('click', () => {
    selectDateAndInspect(addDaysISO(ctx.state.selectedDate, -1), false);
  });
  document.getElementById('btnNextDaySidebar').addEventListener('click', () => {
    selectDateAndInspect(addDaysISO(ctx.state.selectedDate, 1), false);
  });
  document.getElementById('btnJumpTodaySidebar').addEventListener('click', () => {
    selectDateAndInspect(getTodayISO(), false);
    ctx.showToast('กลับมาที่ข้อมูลของวันนี้แล้ว');
  });

  // Quick Action Header Buttons (optional chaining keeps removed clutter buttons safe)
  document.getElementById('btnQuickCheckinMood')?.addEventListener('click', () => switchView('mood'));
  document.getElementById('btnSidebarLogMood')?.addEventListener('click', () => switchView('mood'));
  document.getElementById('btnHeroChangeMood')?.addEventListener('click', () => switchView('mood'));
  document.getElementById('btnHeroViewMoodHeatmap')?.addEventListener('click', () => {
    switchView('mood');
    document.getElementById('moodYearHeatmapContainer')?.scrollIntoView({ behavior: 'smooth' });
  });
  document.getElementById('btnGoFullHeatmaps')?.addEventListener('click', () => switchView('habits'));
}
