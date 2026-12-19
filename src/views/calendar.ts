// Calendar view: month / week / day grid and its controls.
import type { AppCtx } from '../appContext';
import { EMOTION_BY_ID } from '../data/emotions';
import { PRIORITY_META, CATEGORY_META } from '../data/taskMeta';
import { formatDateISO, parseDateISO, addDaysISO, formatThaiDateReadable, formatShortDayMonth, getTodayISO } from '../utils/dates';

let ctx: AppCtx;

export function initCalendarView(appCtx: AppCtx) {
  ctx = appCtx;
}

export function renderCalendarView() {
  const mode = ctx.state.calendarMode || 'month';
  const focusStr = ctx.state.calendarFocusDate || ctx.state.selectedDate;
  const focusDt = parseDateISO(focusStr);
  const showMood = (document.getElementById('chkCalLayerMood') as HTMLInputElement).checked;
  const showTodos = (document.getElementById('chkCalLayerTodos') as HTMLInputElement).checked;
  const showRoutines = (document.getElementById('chkCalLayerRoutines') as HTMLInputElement).checked;
  const showHabits = (document.getElementById('chkCalLayerHabits') as HTMLInputElement).checked;
  const showPhotos = document.getElementById('chkCalLayerPhotos') ? (document.getElementById('chkCalLayerPhotos') as HTMLInputElement).checked : true;

  document.querySelectorAll('.calmode-btn').forEach(btn => {
    const isMatch = btn.getAttribute('data-calmode') === mode;
    btn.className = isMatch
      ? 'calmode-btn flex-1 sm:flex-none px-3 min-h-11 lg:min-h-9 rounded-lg text-[13px] font-semibold bg-focus/10 text-focus'
      : 'calmode-btn flex-1 sm:flex-none px-3 min-h-11 lg:min-h-9 rounded-lg text-[13px] font-medium text-ink-2';
  });

  const titleEl = document.getElementById('calHeaderTitle');
  titleEl.textContent = focusDt.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });

  const viewport = document.getElementById('calendarViewport');

  if (mode === 'month') {
    const year = focusDt.getFullYear();
    const month = focusDt.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday start
    const gridStart = new Date(year, month, 1 - startOffset);

    const dayHeaders = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'].map(d =>
      `<div class="py-2.5 text-center text-xs tabular-nums text-ink-2 border-b border-line">${d}</div>`
    ).join('');

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + i);
      const dStr = formatDateISO(cellDate);
      const inMonth = cellDate.getMonth() === month;
      const isToday = dStr === getTodayISO();
      const isSelected = dStr === ctx.state.selectedDate;

      const dayMoods = ctx.state.moods[dStr] || [];
      const topMood = dayMoods.length ? EMOTION_BY_ID[dayMoods[dayMoods.length - 1].emotionId] : null;
      const tasks = ctx.getCombinedTasksForDate(dStr).filter(t => (t.isRoutine && showRoutines) || (!t.isRoutine && showTodos));

      // Compute habit score pill
      let habitBadge = '';
      if (showHabits && ctx.state.logs[dStr]) {
        let hits = 0;
        ctx.state.trackers.forEach(tr => {
          if ((ctx.state.logs[dStr][tr.id] || 0) >= tr.target * 0.8) hits++;
        });
        if (hits > 0) {
          habitBadge = `<span class="text-xs tabular-nums hidden sm:inline px-1.5 py-0.5 rounded bg-core/10 text-core">${hits}/${ctx.state.trackers.length}</span>`;
        }
      }

      const taskPills = tasks.slice(0, 3).map(t => {
        const isYearly = t.recurrence === 'yearly';
        const pDot = isYearly ? 'bg-recharge' : t.priority === 1 ? 'bg-focus' : t.priority === 2 ? 'bg-recharge' : 'bg-zinc-400';
        const pillBg = isYearly ? 'bg-recharge/15 text-recharge-ink' : 'bg-paper text-ink';
        return `
          <div class="flex items-center gap-1 text-xs px-1.5 py-0.5 rounded ${pillBg} truncate ${t.completed ? 'line-through text-ink-2' : ''}">
            <span class="w-1.5 h-1.5 rounded-full ${pDot} shrink-0"></span>
            <span class="tabular-nums text-xs">${isYearly ? 'ทุกปี' : t.time}</span>
            <span class="truncate">${t.title}</span>
          </div>
        `;
      }).join('');

      // Narrow screens: one dot per task instead of unreadable one-word pills
      const taskDots = tasks.slice(0, 4).map(t =>
        `<span class="w-1.5 h-1.5 rounded-full ${t.completed ? 'bg-line' : t.priority === 1 ? 'bg-focus' : t.priority === 2 ? 'bg-recharge' : 'bg-zinc-400'}"></span>`
      ).join('');

      cells.push(`
        <button type="button" data-jumpdate-hub="${dStr}" tabindex="-1" ${isToday ? 'aria-current="date"' : ''} class="cal-day relative min-w-0 text-left min-h-16 sm:min-h-[112px] p-1.5 sm:p-2 border-b border-r border-line cursor-pointer hover:bg-paper transition flex flex-col justify-between ${!inMonth ? 'bg-paper text-ink-2' : ''} ${isSelected ? 'ring-2 ring-inset ring-focus' : ''}">
          ${dayLabel(dStr, [topMood && showMood ? topMood.th : '', tasks.length ? `${tasks.length} งาน` : ''])}
          <div class="flex items-center justify-between">
            <span aria-hidden="true" class="text-xs tabular-nums ${isToday ? 'w-6 h-6 rounded-full bg-focus text-white dark:text-zinc-950 flex items-center justify-center font-semibold' : 'text-ink-2'}">${cellDate.getDate()}</span>
            <div class="flex items-center gap-1">
              ${showPhotos && ctx.state.photos && ctx.state.photos[dStr] && ctx.state.photos[dStr].length ? `<span class="hidden sm:inline text-xs tabular-nums px-1.5 py-0.5 rounded bg-paper text-ink-2">${ctx.state.photos[dStr].length} รูป</span>` : ''}
              ${habitBadge}
              ${showMood && topMood ? `<span aria-hidden="true" class="text-sm" title="${topMood.th}">${topMood.emoji}</span>` : ''}
            </div>
          </div>
          ${showPhotos && ctx.state.photos && ctx.state.photos[dStr] && ctx.state.photos[dStr].length ? `
            <div class="mt-1.5 flex items-center gap-1 overflow-hidden">
              ${ctx.state.photos[dStr].slice(0, 2).map(p => `<img src="${p.dataUrl}" alt="Memory" class="h-6 sm:h-9 w-full object-cover rounded-lg border border-line" />`).join('')}
            </div>
          ` : ''}
          ${taskDots ? `<div class="sm:hidden flex gap-1 pt-1">${taskDots}</div>` : ''}
          <div class="hidden sm:block space-y-1 mt-1.5">
            ${taskPills}
            ${tasks.length > 3 ? `<div class="text-xs tabular-nums text-ink-2 pl-1">+ อีก ${tasks.length - 3} รายการ</div>` : ''}
          </div>
        </button>
      `);
    }

    viewport.innerHTML = `
      <div class="grid grid-cols-7">${dayHeaders}</div>
      <div class="grid grid-cols-7">${cells.join('')}</div>
    `;
  } else if (mode === 'week') {
    // Notion Calendar 7-Day Time-Blocking Grid (06:00 to 22:00)
    const startOfWeek = new Date(focusDt);
    const dayOffset = (startOfWeek.getDay() + 6) % 7;
    startOfWeek.setDate(focusDt.getDate() - dayOffset);

    const weekDates = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      weekDates.push(formatDateISO(d));
    }

    const hours = ['07:00', '09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'];

    const headerCols = weekDates.map(d => {
      const topMood = (ctx.state.moods[d] && ctx.state.moods[d].length) ? EMOTION_BY_ID[ctx.state.moods[d][ctx.state.moods[d].length - 1].emotionId] : null;
      const isSel = d === ctx.state.selectedDate;
      return `
        <button type="button" data-jumpdate-hub="${d}" tabindex="-1" ${d === getTodayISO() ? 'aria-current="date"' : ''} class="cal-day relative p-3 text-center border-b border-l border-line cursor-pointer hover:bg-paper ${isSel ? 'bg-focus/10' : ''}">
          ${dayLabel(d)}
          <div aria-hidden="true" class="text-xs font-bold">${formatShortDayMonth(d)}</div>
          ${showMood && topMood ? `<div class="text-xs mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-paper">${topMood.emoji} ${topMood.th}</div>` : ''}
        </button>
      `;
    }).join('');

    const rowsHtml = hours.map(hr => {
      const hrPrefix = Number(hr.slice(0, 2));
      const dayCols = weekDates.map(d => {
        const tasks = ctx.getCombinedTasksForDate(d).filter(t => {
          if (t.isRoutine && !showRoutines) return false;
          if (!t.isRoutine && !showTodos) return false;
          const tHour = Number((t.time || '09:00').slice(0, 2));
          return tHour >= hrPrefix && tHour < hrPrefix + 2;
        });

        const blocks = tasks.map(t => {
          const pColor = t.priority === 1 ? 'border-l-4 border-l-focus bg-focus/10' : t.priority === 2 ? 'border-l-4 border-l-recharge bg-recharge/15' : 'border-l-4 border-l-zinc-400 bg-paper';
          return `
            <div class="p-1.5 rounded-lg ${pColor} text-xs mb-1">
              <div class="tabular-nums text-xs">${t.time} (${t.duration}m)</div>
              <div class="font-semibold leading-tight ${t.completed ? 'line-through text-ink-2' : ''}">${t.title}</div>
            </div>
          `;
        }).join('');

        return `<div data-jumpdate-hub="${d}" class="p-1.5 min-h-[68px] border-b border-l border-line hover:bg-paper cursor-pointer">${blocks}</div>`;
      }).join('');

      return `
        <div class="grid grid-cols-8">
          <div class="p-2 text-right text-xs tabular-nums text-ink-2 border-b border-line">${hr}</div>
          ${dayCols}
        </div>
      `;
    }).join('');

    viewport.innerHTML = `
      <div class="overflow-x-auto" tabindex="0" role="region" aria-label="ตารางรายสัปดาห์ เลื่อนซ้ายขวาได้">
        <div class="min-w-[820px]">
          <div class="grid grid-cols-8">
            <div class="p-3 text-center text-xs tabular-nums text-ink-2 border-b border-line">GMT+7</div>
            ${headerCols}
          </div>
          ${rowsHtml}
        </div>
      </div>
    `;
  } else {
    // Single Day Minimal Schedule View
    const d = ctx.state.selectedDate;
    const tasks = ctx.getCombinedTasksForDate(d);
    const dayMoods = ctx.state.moods[d] || [];
    const topMood = dayMoods.length ? EMOTION_BY_ID[dayMoods[dayMoods.length - 1].emotionId] : null;

    viewport.innerHTML = `
      <div class="p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line">
          <div>
            <h4 class="text-[17px] leading-[1.45] font-medium text-ink">${formatThaiDateReadable(d)}</h4>
            <p class="text-xs text-ink-2">ตารางเวลาของวันนี้</p>
          </div>
          ${topMood ? `<div class="px-3.5 py-2 rounded-2xl bg-paper border border-line flex items-center gap-2"><span class="text-xl">${topMood.emoji}</span><span class="text-xs font-bold">${topMood.th} (${topMood.en})</span></div>` : ''}
        </div>
        <div class="space-y-2.5">
          ${tasks.map(t => {
            const pMeta = PRIORITY_META[t.priority] || PRIORITY_META[3];
            const cMeta = CATEGORY_META[t.category] || CATEGORY_META.personal;
            return `
              <div class="flex items-center gap-4 p-3.5 rounded-2xl border border-line">
                <div class="w-20 tabular-nums text-xs font-bold text-ink-2">${t.time}</div>
                <div class="flex-1">
                  <p class="text-sm font-bold ${t.completed ? 'line-through text-ink-2' : ''}">${t.title}</p>
                  <p class="text-xs text-ink-2">${cMeta.label} · ระยะเวลา ${t.duration} นาที ${t.isRoutine ? '· กิจวัตรซ้ำ' : ''}</p>
                </div>
                <span class="text-xs tabular-nums font-bold px-2.5 py-1 rounded-lg border ${pMeta.badge}">${pMeta.label}</span>
              </div>
            `;
          }).join('') || '<p class="text-xs text-ink-2 py-6 text-center">ยังไม่มีตารางเวลาในวันนี้</p>'}
        </div>
      </div>
    `;
  }
  // One day is in the Tab order; arrow keys move between days (bindCalendarEvents)
  const days = dayButtons();
  (days.find(b => b.dataset.jumpdateHub === ctx.state.selectedDate) || days.find(b => b.dataset.jumpdateHub === focusStr) || days[0])
    ?.setAttribute('tabindex', '0');
}

/** What a screen reader says for a day; the short date on screen is hidden from it. */
const dayLabel = (dStr: string, details: string[] = []) =>
  `<span class="sr-only">${[formatThaiDateReadable(dStr), dStr === ctx.state.selectedDate ? 'กำลังดูอยู่' : '', ...details].filter(Boolean).join(', ')}</span>`;

const dayButtons = () => [...document.querySelectorAll<HTMLElement>('#calendarViewport .cal-day')];

/** Moves the focus to a day, turning the page when that day is not on it. Nothing is selected or saved. */
function focusDay(dStr: string) {
  const find = () => dayButtons().find(b => b.dataset.jumpdateHub === dStr);
  if (!find()) {
    ctx.state.calendarFocusDate = dStr;
    renderCalendarView();
  }
  dayButtons().forEach(b => b.setAttribute('tabindex', '-1'));
  const day = find();
  day.setAttribute('tabindex', '0');
  day.focus();
}

const DAY_KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

export function bindCalendarEvents() {
  document.getElementById('calendarViewport').addEventListener('keydown', (e: KeyboardEvent) => {
    const day = (e.target as HTMLElement).closest<HTMLElement>('.cal-day');
    const step = DAY_KEYS[e.key];
    if (!day || !step || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    focusDay(addDaysISO(day.dataset.jumpdateHub, step));
  });
  // Calendar mode & navigation
  document.querySelectorAll('.calmode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      ctx.state.calendarMode = btn.getAttribute('data-calmode');
      renderCalendarView();
    });
  });
  ['chkCalLayerMood', 'chkCalLayerTodos', 'chkCalLayerRoutines', 'chkCalLayerHabits', 'chkCalLayerPhotos'].forEach(id => {
    document.getElementById(id).addEventListener('change', renderCalendarView);
  });
  document.getElementById('btnCalPrev').addEventListener('click', () => {
    const step = ctx.state.calendarMode === 'month' ? -30 : ctx.state.calendarMode === 'week' ? -7 : -1;
    ctx.state.calendarFocusDate = addDaysISO(ctx.state.calendarFocusDate || ctx.state.selectedDate, step);
    if (ctx.state.calendarMode === 'day') ctx.state.selectedDate = ctx.state.calendarFocusDate;
    ctx.renderAll();
  });
  document.getElementById('btnCalNext').addEventListener('click', () => {
    const step = ctx.state.calendarMode === 'month' ? 30 : ctx.state.calendarMode === 'week' ? 7 : 1;
    ctx.state.calendarFocusDate = addDaysISO(ctx.state.calendarFocusDate || ctx.state.selectedDate, step);
    if (ctx.state.calendarMode === 'day') ctx.state.selectedDate = ctx.state.calendarFocusDate;
    ctx.renderAll();
  });
  document.getElementById('btnCalToday').addEventListener('click', () => {
    ctx.state.calendarFocusDate = getTodayISO();
    ctx.state.selectedDate = getTodayISO();
    ctx.renderAll();
  });
}
