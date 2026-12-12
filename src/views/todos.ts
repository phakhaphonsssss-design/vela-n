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
      ? 'todotab-btn flex-1 sm:flex-none px-3 min-h-11 lg:min-h-9 rounded-lg text-[13px] font-semibold bg-focus/10 text-focus'
      : 'todotab-btn flex-1 sm:flex-none px-3 min-h-11 lg:min-h-9 rounded-lg text-[13px] font-medium text-ink-2';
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
          <div class="p-2.5 rounded-xl bg-paper border border-line space-y-1">
            <div class="flex items-start gap-2">
              <button type="button" data-toggle-task="${t.id}" data-is-routine="${t.isRoutine}" data-task-date="${d}" aria-label="${t.completed ? 'ยกเลิกว่าเสร็จ' : 'ทำเสร็จ'}: ${t.title.replace(/"/g, '&quot;')}" aria-pressed="${!!t.completed}"
                class="tap-target mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center text-xs shrink-0 ${t.completed ? 'bg-core border-core text-white dark:text-zinc-950' : pMeta.ring}">
                ${t.completed ? '✓' : ''}
              </button>
              <span class="text-xs font-medium leading-tight ${t.completed ? 'line-through text-ink-2' : ''}">${t.title}</span>
            </div>
            <div class="flex items-center justify-between text-xs tabular-nums text-ink-2 pl-6">
              <span>${t.time}${t.isRoutine ? ' · ซ้ำ' : ''}</span>
              <span class="px-1.5 rounded border ${pMeta.badge}">${pMeta.label}</span>
            </div>
          </div>
        `;
      }).join('');

      cols.push(`
        <div class="p-3.5 rounded-2xl bg-surface border ${isToday ? 'border-focus' : 'border-line'} flex flex-col justify-between space-y-3">
          <div>
            <div class="flex items-center justify-between pb-2 border-b border-line">
              <button type="button" data-jumpdate="${d}" class="text-left hover:underline">
                <p class="text-xs font-bold">${formatShortDayMonth(d)}</p>
                <p class="text-xs tabular-nums text-ink-2">${d}</p>
              </button>
              ${topMood ? `<span title="อารมณ์: ${topMood.th}" class="text-base">${topMood.emoji}</span>` : ''}
            </div>
            <div class="space-y-2 mt-2.5">
              ${itemsHtml || '<p class="text-xs text-ink-2 py-4 text-center">ยังไม่มีงาน</p>'}
            </div>
          </div>
          <button type="button" data-add-task-date="${d}" class="w-full min-h-11 lg:min-h-9 rounded-lg text-xs font-medium text-ink-2 hover:text-ink hover:bg-paper transition">
            + เพิ่มงาน
          </button>
        </div>
      `);
    }
    weeklyEl.innerHTML = cols.join('');
  } else if (subTab === 'daily') {
    const d = ctx.state.selectedDate;
    const tasks = ctx.getCombinedTasksForDate(d).filter(matchesFilters);
    dailyEl.innerHTML = `
      <div class="flex items-center justify-between pb-3 border-b border-line">
        <div>
          <h3 class="text-[17px] leading-[1.45] font-medium text-ink">งานของ${formatThaiDateReadable(d)}</h3>
          <p class="text-xs text-ink-2">รวมงาน กิจวัตร และวันสำคัญของวันนี้</p>
        </div>
        <button type="button" data-add-task-date="${d}" class="shrink-0 min-h-11 lg:min-h-9 px-4 rounded-lg text-xs font-semibold bg-focus text-white dark:text-zinc-950">+ เพิ่มรายการ</button>
      </div>
      <div class="space-y-2">
        ${tasks.map(t => {
          const pMeta = PRIORITY_META[t.priority] || PRIORITY_META[3];
          const cMeta = CATEGORY_META[t.category] || CATEGORY_META.personal;
          return `
            <div class="p-3.5 rounded-xl border border-line flex items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <button type="button" data-toggle-task="${t.id}" data-is-routine="${t.isRoutine}" data-task-date="${d}" aria-label="${t.completed ? 'ยกเลิกว่าเสร็จ' : 'ทำเสร็จ'}: ${t.title.replace(/"/g, '&quot;')}" aria-pressed="${!!t.completed}"
                  class="tap-target w-6 h-6 shrink-0 rounded-lg border-2 flex items-center justify-center ${t.completed ? 'bg-core border-core text-white dark:text-zinc-950' : pMeta.ring}">
                  ${t.completed ? '✓' : ''}
                </button>
                <div>
                  <p class="text-sm font-semibold ${t.completed ? 'line-through text-ink-2' : ''}">${t.title}</p>
                  <div class="flex items-center gap-2 mt-1 text-xs text-ink-2">
                    <span class="tabular-nums">${t.time} (${t.duration} นาที)</span>
                    <span>${cMeta.label}</span>
                    ${t.isRoutine ? '<span class="text-focus">กิจวัตรซ้ำ</span>' : ''}
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <span class="text-xs tabular-nums font-bold px-2 py-0.5 rounded border ${pMeta.badge}">${pMeta.label} · ${pMeta.name}</span>
                <button type="button" data-del-task="${t.id}" data-is-routine="${t.isRoutine}" class="min-h-11 lg:min-h-9 px-3 rounded-lg text-xs font-medium text-ink-2 hover:text-danger hover:bg-danger/10 transition">ลบ</button>
              </div>
            </div>
          `;
        }).join('') || '<p class="text-xs text-ink-2 py-8 text-center">ไม่มีงานที่ตรงกับตัวกรองในวันนี้</p>'}
      </div>
    `;
  } else {
    // Recurring Routines Manager
    const recLabels = {
      daily: 'ทุกวัน',
      weekdays: 'จันทร์ - ศุกร์',
      weekends: 'เสาร์ - อาทิตย์',
      yearly: 'ทุกปี · วันสำคัญประจำปี'
    };
    routinesEl.innerHTML = `
      <div class="flex items-center justify-between pb-3 border-b border-line">
        <div>
          <h3 class="text-[17px] leading-[1.45] font-medium text-ink">กิจวัตรและวันสำคัญ</h3>
          <p class="text-xs text-ink-2">รายการเหล่านี้จะขึ้นในหน้างานและปฏิทินให้เอง</p>
        </div>
        <button type="button" id="btnAddRoutineDirect" class="shrink-0 min-h-11 lg:min-h-9 px-4 rounded-lg text-xs font-semibold bg-focus text-white dark:text-zinc-950">+ เพิ่มกิจวัตรซ้ำ</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        ${ctx.state.routines.filter(matchesFilters).map(rt => {
          const pMeta = PRIORITY_META[rt.priority] || PRIORITY_META[3];
          const cMeta = CATEGORY_META[rt.category] || CATEGORY_META.personal;
          const totalDone = rt.completedDates ? Object.values(rt.completedDates).filter(Boolean).length : 0;
          return `
            <div class="p-4 rounded-2xl border border-line bg-paper flex items-start justify-between gap-3">
              <div class="space-y-1">
                <div class="flex items-center gap-2">
                  <span class="text-xs tabular-nums font-bold px-2 py-0.5 rounded border ${pMeta.badge}">${pMeta.label}</span>
                  <span class="text-xs font-medium ${rt.recurrence === 'yearly' ? 'text-recharge-ink' : 'text-focus'}">${rt.recurrence === 'yearly' ? `ทุกปีวันที่ ${rt.monthDay || ''}` : (recLabels[rt.recurrence] || rt.recurrence)}</span>
                </div>
                <h5 class="text-sm font-bold pt-0.5">${rt.title}</h5>
                <p class="text-xs text-ink-2 tabular-nums">เวลา ${rt.time} (${rt.duration} นาที) · ${cMeta.label} · เช็คอินแล้ว ${totalDone} ครั้ง</p>
              </div>
              <button type="button" data-del-task="${rt.id}" data-is-routine="true" class="min-h-11 lg:min-h-9 px-3 rounded-lg text-xs font-medium text-ink-2 hover:text-danger hover:bg-danger/10 transition">ลบ</button>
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
