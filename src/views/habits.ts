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
      const isSel = d === ctx.state.selectedDate ? 'ring-2 ring-ink' : '';
      return `<button type="button" data-jumpdate="${d}" style="background-color:${hex}" aria-label="${d}: ${v}/${tr.target} ${tr.unit}" class="w-4 h-4 rounded-[4px] heatmap-cell ${isSel}" title="${d}: ${v}/${tr.target} ${tr.unit} (คลิกเพื่อเลือกวันนี้)"></button>`;
    }).join('');

    // 5-level legend
    let legendHtml = [0, 1, 2, 3, 4, 5].map(l => {
      return `<span class="w-3.5 h-3.5 rounded-[3px] inline-block" style="background-color:${getHeatmapCellHex(tr.color, l)}"></span>`;
    }).join('');

    return `
      <div class="p-5 rounded-2xl bg-surface border border-line space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl" style="background-color:${getHeatmapCellHex(tr.color, 2)}">${tr.icon}</span>
            <div>
              <div class="flex flex-wrap items-center gap-x-2">
                <h4 class="text-[17px] leading-[1.45] font-medium text-ink">${tr.name}</h4>
                <span class="text-xs tabular-nums text-ink-2">เป้า ${tr.target} ${tr.unit}/วัน</span>
              </div>
              <p class="text-xs text-ink-2 mt-0.5">
                เฉลี่ย ${avgVal} ${tr.unit}/วัน · ทำถึงเป้า ${hitDays} วัน · ทำต่อเนื่อง ${currentStreak} วัน
              </p>
            </div>
          </div>

          <!-- Quick log for selected date + Edit/Delete Tracker -->
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1.5 bg-paper p-1.5 rounded-xl">
              <span class="text-xs tabular-nums text-ink-2 pl-1.5">${ctx.state.selectedDate}:</span>
              <button type="button" data-trk-dec="${tr.id}" aria-label="ลดค่า ${tr.name}" class="w-11 h-11 lg:w-8 lg:h-8 rounded-lg bg-surface border border-line text-base font-medium">−</button>
              <span class="tabular-nums text-xs font-bold px-1.5">${curDayVal} ${tr.unit}</span>
              <button type="button" data-trk-inc="${tr.id}" aria-label="เพิ่มค่า ${tr.name}" class="w-11 h-11 lg:w-8 lg:h-8 rounded-lg bg-focus text-white dark:text-zinc-950 text-base font-medium">＋</button>
              <button type="button" data-trk-hit="${tr.id}" class="px-3 h-11 lg:h-8 rounded-lg text-xs font-medium ${curDayVal >= tr.target ? 'bg-core text-white dark:text-zinc-950' : 'bg-surface border border-line text-ink'}">ครบเป้า</button>
            </div>
            <button type="button" data-edit-tracker="${tr.id}" class="px-3 min-h-11 lg:min-h-9 rounded-lg text-xs font-medium border border-line hover:bg-paper">แก้ไข</button>
            <button type="button" data-del-tracker="${tr.id}" class="px-3 min-h-11 lg:min-h-9 rounded-lg text-xs font-medium text-ink-2 hover:text-danger hover:bg-danger/10">ลบ</button>
          </div>
        </div>

        <!-- Proportional Heatmap Grid -->
        <div class="overflow-x-auto pb-1">
          <div class="grid grid-rows-7 grid-flow-col gap-1.5 w-max">
            ${cellsHtml}
          </div>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-ink-2 tabular-nums pt-3 border-t border-line">
          <span>แตะช่องเพื่อไปแก้ข้อมูลของวันนั้น</span>
          <div class="flex items-center gap-1.5">
            <span>น้อย</span>
            ${legendHtml}
            <span>ถึงเป้า</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Start at today, not at the oldest day
  container.querySelectorAll('.overflow-x-auto').forEach(el => { el.scrollLeft = el.scrollWidth; });
}

export function bindHabitsEvents() {
  // Heatmap range change
  document.getElementById('selectHeatmapRange').addEventListener('change', renderFullHabitHeatmaps);
}
