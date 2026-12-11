// Habits view: full-size heatmap per tracker.
import type { AppCtx } from '../appContext';
import { getHeatmapCellHex, getIntensityLevel } from '../ui/heatmapColors';
import { getTodayISO, addDaysISO } from '../utils/dates';

let ctx: AppCtx;

export function initHabitsView(appCtx: AppCtx) {
  ctx = appCtx;
}

export function renderFullHabitHeatmaps() {
  const rangeDays = Number((document.getElementById('selectHeatmapRange') as HTMLSelectElement).value || 180);
  const container = document.getElementById('fullHabitHeatmapsContainer');

  const today = getTodayISO();
  const daysList = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    daysList.push(addDaysISO(today, -i));
  }

  container.innerHTML = ctx.state.trackers.map(tr => {
    // Compute stats over range
    let hitDays = 0;
    let sumVal = 0;
    let currentStreak = 0;
    let streakActive = true;

    for (let i = 0; i < daysList.length; i++) {
      const d = addDaysISO(today, -i);
      const v = ctx.state.logs[d] ? Number(ctx.state.logs[d][tr.id] || 0) : 0;
      sumVal += v;
      if (v >= tr.target * 0.8) {
        hitDays++;
        if (streakActive) currentStreak++;
      } else if (i > 0) {
        streakActive = false;
      }
    }

    const avgVal = (sumVal / rangeDays).toFixed(1);
    const curDayVal = ctx.state.logs[ctx.state.selectedDate] ? Number(ctx.state.logs[ctx.state.selectedDate][tr.id] || 0) : 0;

    // Build 7-row weekly columns grid (GitHub / Forte style)
    const cellsHtml = daysList.map(d => {
      const v = ctx.state.logs[d] ? Number(ctx.state.logs[d][tr.id] || 0) : 0;
      const lvl = getIntensityLevel(v, tr.target);
      const hex = getHeatmapCellHex(tr.color, lvl);
      const isSel = d === ctx.state.selectedDate ? 'ring-2 ring-zinc-900 dark:ring-white' : '';
      return `<button type="button" data-jumpdate="${d}" style="background-color:${hex}" class="w-4 h-4 rounded-[4px] heatmap-cell ${isSel}" title="${d}: ${v}/${tr.target} ${tr.unit} (คลิกเพื่อเลือกวันนี้)"></button>`;
    }).join('');

    // 5-level legend
    let legendHtml = [0, 1, 2, 3, 4, 5].map(l => {
      return `<span class="w-3.5 h-3.5 rounded-[3px] inline-block" style="background-color:${getHeatmapCellHex(tr.color, l)}"></span>`;
    }).join('');

    return `
      <div class="p-5 rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 space-y-4 shadow-sm">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl" style="background-color:${getHeatmapCellHex(tr.color, 2)}">${tr.icon}</span>
            <div>
              <div class="flex items-center gap-2">
                <h4 class="text-base font-bold">${tr.name}</h4>
                <span class="text-xs font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800">เป้าหมาย: ${tr.target} ${tr.unit}/วัน</span>
              </div>
              <p class="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                เฉลี่ย ${avgVal} ${tr.unit}/วัน · ทำถึงเป้า ${hitDays} วัน · Streak ต่อเนื่อง ${currentStreak} วัน
              </p>
            </div>
          </div>

          <!-- Quick log for selected date + Edit/Delete Tracker -->
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800 p-1.5 rounded-xl">
              <span class="text-[11px] font-mono text-zinc-500 pl-1.5">${ctx.state.selectedDate}:</span>
              <button type="button" data-trk-dec="${tr.id}" class="w-7 h-7 rounded-lg bg-white dark:bg-zinc-700 font-mono text-xs font-bold shadow-sm">−</button>
              <span class="font-mono text-xs font-bold px-1.5">${curDayVal} ${tr.unit}</span>
              <button type="button" data-trk-inc="${tr.id}" class="w-7 h-7 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 font-mono text-xs font-bold shadow-sm">＋</button>
              <button type="button" data-trk-hit="${tr.id}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold ${curDayVal >= tr.target ? 'bg-emerald-500 text-white' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}">ครบเป้า</button>
            </div>
            <button type="button" data-edit-tracker="${tr.id}" class="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800">ตั้งค่าเป้า/สี</button>
            <button type="button" data-del-tracker="${tr.id}" class="px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40">ลบ</button>
          </div>
        </div>

        <!-- Proportional Heatmap Grid -->
        <div class="overflow-x-auto pb-1">
          <div class="grid grid-rows-7 grid-flow-col gap-1.5 w-max">
            ${cellsHtml}
          </div>
        </div>

        <div class="flex items-center justify-between text-[11px] text-zinc-400 font-mono pt-1 border-t border-zinc-100 dark:border-zinc-800">
          <span>คลิกที่ช่องวันใดก็ได้เพื่อสลับไปแก้ไขข้อมูลของวันนั้น</span>
          <div class="flex items-center gap-1.5">
            <span>น้อย (0%)</span>
            ${legendHtml}
            <span>ถึงเป้า (100%+)</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

export function bindHabitsEvents() {
  // Heatmap range change
  document.getElementById('selectHeatmapRange').addEventListener('change', renderFullHabitHeatmaps);
}
