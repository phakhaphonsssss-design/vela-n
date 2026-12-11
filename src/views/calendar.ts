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
      ? 'calmode-btn px-3 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-900 shadow-sm text-zinc-900 dark:text-white'
      : 'calmode-btn px-3 py-1 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-400';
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
      `<div class="py-2.5 text-center text-[11px] font-mono uppercase tracking-wider text-zinc-400 border-b border-zinc-200/70 dark:border-zinc-800">${d}</div>`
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
          habitBadge = `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">⚡ ${hits}/${ctx.state.trackers.length}</span>`;
        }
      }

      const taskPills = tasks.slice(0, 3).map(t => {
        const isYearly = t.recurrence === 'yearly';
        const pDot = isYearly ? 'bg-rose-500' : t.priority === 1 ? 'bg-rose-500' : t.priority === 2 ? 'bg-amber-500' : 'bg-sky-500';
        const pillBg = isYearly ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold border border-rose-500/30' : 'bg-zinc-100 dark:bg-zinc-800/80';
        return `
          <div class="flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded ${pillBg} truncate ${t.completed ? 'opacity-50 line-through' : ''}">
            <span class="w-1.5 h-1.5 rounded-full ${pDot} shrink-0"></span>
            <span class="font-mono text-[10px] opacity-75">${isYearly ? '🎂' : t.time}</span>
            <span class="truncate">${t.title}</span>
          </div>
        `;
      }).join('');

      cells.push(`
        <div data-jumpdate-hub="${dStr}" class="min-h-[112px] p-2 border-b border-r border-zinc-200/60 dark:border-zinc-800/70 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition flex flex-col justify-between ${!inMonth ? 'opacity-40 bg-zinc-50/40 dark:bg-zinc-950/40' : ''} ${isSelected ? 'ring-2 ring-inset ring-indigo-500' : ''}">
          <div class="flex items-center justify-between">
            <span class="text-xs font-mono ${isToday ? 'w-6 h-6 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 flex items-center justify-center font-bold' : 'text-zinc-600 dark:text-zinc-400'}">${cellDate.getDate()}</span>
            <div class="flex items-center gap-1">
              ${showPhotos && ctx.state.photos && ctx.state.photos[dStr] && ctx.state.photos[dStr].length ? `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-600 dark:text-violet-300">📸 ${ctx.state.photos[dStr].length}</span>` : ''}
              ${habitBadge}
              ${showMood && topMood ? `<span class="text-sm" title="${topMood.th}">${topMood.emoji}</span>` : ''}
            </div>
          </div>
          ${showPhotos && ctx.state.photos && ctx.state.photos[dStr] && ctx.state.photos[dStr].length ? `
            <div class="mt-1.5 flex items-center gap-1 overflow-hidden">
              ${ctx.state.photos[dStr].slice(0, 2).map(p => `<img src="${p.dataUrl}" alt="Memory" class="h-9 w-full object-cover rounded-lg border border-zinc-200/60 dark:border-zinc-700" />`).join('')}
            </div>
          ` : ''}
          <div class="space-y-1 mt-1.5">
            ${taskPills}
            ${tasks.length > 3 ? `<div class="text-[10px] font-mono text-zinc-400 pl-1">+ อีก ${tasks.length - 3} รายการ</div>` : ''}
          </div>
        </div>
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
        <div data-jumpdate-hub="${d}" class="p-3 text-center border-b border-l border-zinc-200/70 dark:border-zinc-800 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${isSel ? 'bg-indigo-50/50 dark:bg-indigo-950/30' : ''}">
          <div class="text-xs font-bold">${formatShortDayMonth(d)}</div>
          ${showMood && topMood ? `<div class="text-[11px] mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800">${topMood.emoji} ${topMood.th}</div>` : ''}
        </div>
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
          const pColor = t.priority === 1 ? 'border-l-4 border-l-rose-500 bg-rose-500/10' : t.priority === 2 ? 'border-l-4 border-l-amber-500 bg-amber-500/10' : 'border-l-4 border-l-indigo-500 bg-indigo-500/10';
          return `
            <div class="p-1.5 rounded-lg ${pColor} text-[11px] mb-1">
              <div class="font-mono text-[10px] opacity-75">${t.time} (${t.duration}m)</div>
              <div class="font-semibold leading-tight ${t.completed ? 'line-through opacity-50' : ''}">${t.title}</div>
            </div>
          `;
        }).join('');

        return `<div data-jumpdate-hub="${d}" class="p-1.5 min-h-[68px] border-b border-l border-zinc-200/60 dark:border-zinc-800/60 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 cursor-pointer">${blocks}</div>`;
      }).join('');

      return `
        <div class="grid grid-cols-8">
          <div class="p-2 text-right text-[11px] font-mono text-zinc-400 border-b border-zinc-200/60 dark:border-zinc-800/60">${hr}</div>
          ${dayCols}
        </div>
      `;
    }).join('');

    viewport.innerHTML = `
      <div class="overflow-x-auto">
        <div class="min-w-[820px]">
          <div class="grid grid-cols-8">
            <div class="p-3 text-center text-[11px] font-mono text-zinc-400 border-b border-zinc-200/70 dark:border-zinc-800">GMT+7</div>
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
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h4 class="text-lg font-bold">${formatThaiDateReadable(d)}</h4>
            <p class="text-xs text-zinc-500">ตารางเวลาแบบ Time-Blocking รายวัน พร้อมสรุปอารมณ์และแทร็กเกอร์</p>
          </div>
          ${topMood ? `<div class="px-3.5 py-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2"><span class="text-xl">${topMood.emoji}</span><span class="text-xs font-bold">${topMood.th} (${topMood.en})</span></div>` : ''}
        </div>
        <div class="space-y-2.5">
          ${tasks.map(t => {
            const pMeta = PRIORITY_META[t.priority] || PRIORITY_META[3];
            const cMeta = CATEGORY_META[t.category] || CATEGORY_META.personal;
            return `
              <div class="flex items-center gap-4 p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800">
                <div class="w-20 font-mono text-xs font-bold text-zinc-500">${t.time}</div>
                <div class="flex-1">
                  <p class="text-sm font-bold ${t.completed ? 'line-through text-zinc-400' : ''}">${t.title}</p>
                  <p class="text-xs text-zinc-500">${cMeta.label} · ระยะเวลา ${t.duration} นาที ${t.isRoutine ? '· 🔁 กิจวัตรซ้ำ' : ''}</p>
                </div>
                <span class="text-xs font-mono font-bold px-2.5 py-1 rounded-lg border ${pMeta.badge}">${pMeta.label}</span>
              </div>
            `;
          }).join('') || '<p class="text-xs text-zinc-400 py-6 text-center">ยังไม่มีตารางเวลาในวันนี้</p>'}
        </div>
      </div>
    `;
  }
}

export function bindCalendarEvents() {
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
