// To-Do view: weekly / anniversary / routine sub-tabs with category and priority filters.
import type { AppCtx } from '../appContext';
import { EMOTION_BY_ID } from '../data/emotions';
import { CATEGORY_META, PRIORITY_META } from '../data/taskMeta';
import { getTodayISO, addDaysISO, formatShortDayMonth, formatThaiDateReadable } from '../utils/dates';

let ctx: AppCtx;

export function initTodosView(appCtx: AppCtx) {
  ctx = appCtx;
}

export function renderTodosView() {
  const subTab = ctx.state.todoSubTab || 'weekly';
  const catFilter = (document.getElementById('filterTodoCategory') as HTMLInputElement).value || 'all';
  const prioFilter = (document.getElementById('filterTodoPriority') as HTMLInputElement).value || 'all';

  document.querySelectorAll('.todotab-btn').forEach(btn => {
    const isMatch = btn.getAttribute('data-todotab') === subTab;
    btn.className = isMatch
      ? 'todotab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-900 shadow-sm text-zinc-900 dark:text-white'
      : 'todotab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-400';
  });

  const weeklyEl = document.getElementById('todoSubWeekly');
  const dailyEl = document.getElementById('todoSubDaily');
  const routinesEl = document.getElementById('todoSubRoutines');

  weeklyEl.classList.toggle('hidden', subTab !== 'weekly');
  dailyEl.classList.toggle('hidden', subTab !== 'daily');
  routinesEl.classList.toggle('hidden', subTab !== 'routines');

  function matchesFilters(item) {
    if (catFilter !== 'all' && item.category !== catFilter) return false;
    if (prioFilter !== 'all' && String(item.priority) !== String(prioFilter)) return false;
    return true;
  }

  if (subTab === 'weekly') {
    // 7-day columns starting from selectedDate
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const d = addDaysISO(ctx.state.selectedDate, i);
      const tasks = ctx.getCombinedTasksForDate(d).filter(matchesFilters);
      const dayMoods = ctx.state.moods[d] || [];
      const topMood = dayMoods.length ? EMOTION_BY_ID[dayMoods[dayMoods.length - 1].emotionId] : null;
      const isToday = d === getTodayISO();

      const itemsHtml = tasks.map(t => {
        const pMeta = PRIORITY_META[t.priority] || PRIORITY_META[3];
        return `
          <div class="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/70 space-y-1">
            <div class="flex items-start gap-2">
              <button type="button" data-toggle-task="${t.id}" data-is-routine="${t.isRoutine}" data-task-date="${d}"
                class="mt-0.5 w-4 h-4 rounded border-2 ${pMeta.ring} flex items-center justify-center text-[10px] shrink-0 ${t.completed ? 'bg-zinc-900 border-zinc-900 dark:bg-white dark:border-white text-white dark:text-zinc-900' : ''}">
                ${t.completed ? '✓' : ''}
              </button>
              <span class="text-xs font-medium leading-tight ${t.completed ? 'line-through text-zinc-400' : ''}">${t.title}</span>
            </div>
            <div class="flex items-center justify-between text-[10px] font-mono text-zinc-400 pl-6">
              <span>${t.time} ${t.isRoutine ? '🔁' : ''}</span>
              <span class="px-1.5 rounded border ${pMeta.badge}">${pMeta.label}</span>
            </div>
          </div>
        `;
      }).join('');

      cols.push(`
        <div class="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border ${isToday ? 'border-indigo-500 ring-1 ring-indigo-500/30' : 'border-zinc-200/80 dark:border-zinc-800'} flex flex-col justify-between space-y-3">
          <div>
            <div class="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <button type="button" data-jumpdate="${d}" class="text-left hover:underline">
                <p class="text-xs font-bold">${formatShortDayMonth(d)}</p>
                <p class="text-[10px] font-mono text-zinc-400">${d}</p>
              </button>
              ${topMood ? `<span title="อารมณ์: ${topMood.th}" class="text-base">${topMood.emoji}</span>` : ''}
            </div>
            <div class="space-y-2 mt-2.5">
              ${itemsHtml || '<p class="text-[11px] text-zinc-400 py-4 text-center">ไม่มีงาน</p>'}
            </div>
          </div>
          <button type="button" data-add-task-date="${d}" class="w-full py-1.5 rounded-lg text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition">
            + เพิ่มงานวันนี้
          </button>
        </div>
      `);
    }
    weeklyEl.innerHTML = cols.join('');
  } else if (subTab === 'daily') {
    const d = ctx.state.selectedDate;
    const tasks = ctx.getCombinedTasksForDate(d).filter(matchesFilters);
    dailyEl.innerHTML = `
      <div class="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
        <div>
          <h4 class="text-base font-bold">รายการสิ่งที่ต้องทำในวันที่ ${formatThaiDateReadable(d)}</h4>
          <p class="text-xs text-zinc-500">รวมงานรายวัน กิจวัตรที่ทำซ้ำ และวันสำคัญประจำปีของวันนี้</p>
        </div>
        <button type="button" data-add-task-date="${d}" class="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900">+ เพิ่มรายการ</button>
      </div>
      <div class="space-y-2">
        ${tasks.map(t => {
          const pMeta = PRIORITY_META[t.priority] || PRIORITY_META[3];
          const cMeta = CATEGORY_META[t.category] || CATEGORY_META.personal;
          return `
            <div class="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <button type="button" data-toggle-task="${t.id}" data-is-routine="${t.isRoutine}" data-task-date="${d}"
                  class="w-5 h-5 rounded-md border-2 ${pMeta.ring} flex items-center justify-center ${t.completed ? 'bg-zinc-900 border-zinc-900 dark:bg-white dark:border-white text-white dark:text-zinc-900' : ''}">
                  ${t.completed ? '✓' : ''}
                </button>
                <div>
                  <p class="text-sm font-semibold ${t.completed ? 'line-through text-zinc-400' : ''}">${t.title}</p>
                  <div class="flex items-center gap-2 mt-1 text-xs text-zinc-500">
                    <span class="font-mono">⏰ ${t.time} (${t.duration} นาที)</span>
                    <span>${cMeta.label}</span>
                    ${t.isRoutine ? '<span class="text-indigo-500 font-mono">🔁 กิจวัตรซ้ำ</span>' : ''}
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-mono font-bold px-2 py-0.5 rounded border ${pMeta.badge}">${pMeta.label} · ${pMeta.name}</span>
                <button type="button" data-del-task="${t.id}" data-is-routine="${t.isRoutine}" class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition">ลบ</button>
              </div>
            </div>
          `;
        }).join('') || '<p class="text-xs text-zinc-400 py-8 text-center">ไม่มีงานที่ตรงกับตัวกรองในวันนี้</p>'}
      </div>
    `;
  } else {
    // Recurring Routines Manager
    const recLabels = {
      daily: '🔁 ทุกวัน',
      weekdays: '🔁 จันทร์ - ศุกร์',
      weekends: '🔁 เสาร์ - อาทิตย์',
      yearly: '🎂 ทุกปี · วันสำคัญประจำปี'
    };
    routinesEl.innerHTML = `
      <div class="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
        <div>
          <h4 class="text-base font-bold">จัดการกิจวัตรที่ทำซ้ำ & วันสำคัญประจำปี</h4>
          <p class="text-xs text-zinc-500">รายการเหล่านี้จะไปปรากฏใน To-Do รายวัน, รายสัปดาห์ และ Notion Calendar โดยอัตโนมัติ</p>
        </div>
        <button type="button" id="btnAddRoutineDirect" class="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900">+ เพิ่มกิจวัตรซ้ำ</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        ${ctx.state.routines.filter(matchesFilters).map(rt => {
          const pMeta = PRIORITY_META[rt.priority] || PRIORITY_META[3];
          const cMeta = CATEGORY_META[rt.category] || CATEGORY_META.personal;
          const totalDone = rt.completedDates ? Object.values(rt.completedDates).filter(Boolean).length : 0;
          return `
            <div class="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 flex items-start justify-between gap-3">
              <div class="space-y-1">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-mono font-bold px-2 py-0.5 rounded border ${pMeta.badge}">${pMeta.label}</span>
                  <span class="text-xs font-medium ${rt.recurrence === 'yearly' ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-indigo-600 dark:text-indigo-400'}">${rt.recurrence === 'yearly' ? `🎂 ทุกปีวันที่ ${rt.monthDay || ''}` : (recLabels[rt.recurrence] || rt.recurrence)}</span>
                </div>
                <h5 class="text-sm font-bold pt-0.5">${rt.title}</h5>
                <p class="text-xs text-zinc-500 font-mono">⏰ เวลา ${rt.time} (${rt.duration} นาที) · ${cMeta.label} · เช็คอินแล้ว ${totalDone} ครั้ง</p>
              </div>
              <button type="button" data-del-task="${rt.id}" data-is-routine="true" class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition">ลบ</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }
}

export function bindTodosEvents() {
  // Todo view sub-tabs & filters
  document.querySelectorAll('.todotab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      ctx.state.todoSubTab = btn.getAttribute('data-todotab');
      renderTodosView();
    });
  });
  document.getElementById('filterTodoCategory').addEventListener('change', renderTodosView);
  document.getElementById('filterTodoPriority').addEventListener('change', renderTodosView);
}
