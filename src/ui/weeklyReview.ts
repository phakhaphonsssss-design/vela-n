// Weekly review modal: 7-day summary, copy-to-clipboard share text.
import type { AppCtx } from '../appContext';
import { POSITIVE_EMO_IDS } from '../data/emotions';
import { getTodayISO } from '../utils/dates';
import { buildWeeklyReview } from '../utils/streaksAndReview';

let ctx: AppCtx;

export function initWeeklyReview(appCtx: AppCtx) {
  ctx = appCtx;
}

let modalWeeklyReview: HTMLElement | null = null;
let lastWeeklyReviewShareText = '';

export function openWeeklyReviewModal() {
  const review = buildWeeklyReview({
    trackers: ctx.state.trackers,
    logs: ctx.state.logs,
    moods: ctx.state.moods,
    reflections: ctx.state.reflections || {},
    restDays: ctx.state.restDays || [],
    referenceDate: ctx.state.selectedDate || getTodayISO(),
    positiveEmoIds: POSITIVE_EMO_IDS
  });
  lastWeeklyReviewShareText = review.shareText;
  const rangeEl = document.getElementById('weeklyReviewRangeText');
  if (rangeEl) rangeEl.textContent = `${review.weekStart} ถึง ${review.weekEnd}`;
  const bodyEl = document.getElementById('weeklyReviewModalBody');
  const deltaLabel = review.scoreDelta > 0
    ? `+${review.scoreDelta}% ดีขึ้นกว่าสัปดาห์ก่อน`
    : review.scoreDelta < 0
      ? `${review.scoreDelta}% เทียบสัปดาห์ก่อน`
      : 'เท่ากับสัปดาห์ก่อน';
  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="grid grid-cols-2 gap-3">
        <div class="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60">
          <p class="text-[11px] text-zinc-500 dark:text-zinc-400">คะแนนสมดุลเฉลี่ย 7 วัน</p>
          <p class="text-2xl font-mono font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">${review.avgScore}%</p>
          <p class="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 mt-0.5">${deltaLabel}</p>
        </div>
        <div class="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60">
          <p class="text-[11px] text-zinc-500 dark:text-zinc-400">ความสม่ำเสมอ & อารมณ์</p>
          <p class="text-2xl font-mono font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">${review.activeDays}/7 วัน</p>
          <p class="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">เชิงบวก ${review.positiveMoodRate}%${review.restDaysCount > 0 ? ` · พัก ${review.restDaysCount} วัน` : ''}</p>
        </div>
      </div>
      ${review.topHabit ? `
        <div class="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-between gap-3">
          <div>
            <p class="text-[11px] font-mono uppercase text-zinc-400">TOP HABIT · นิสัยเด่นประจำสัปดาห์</p>
            <p class="text-sm font-bold mt-0.5">${review.topHabit.icon} ${review.topHabit.name} (${review.topHabit.ratePct}%)</p>
            <p class="text-xs text-amber-600 dark:text-amber-400 mt-0.5">${review.topHabit.streakText}</p>
          </div>
          ${review.highlightDay ? `<div class="text-right shrink-0"><p class="text-[10px] text-zinc-400">วันที่ดีที่สุด</p><p class="text-xs font-mono font-bold">${review.highlightDay.date}</p><p class="text-xs font-mono text-emerald-600 dark:text-emerald-400">${review.highlightDay.scorePct}%</p></div>` : ''}
        </div>
      ` : ''}
      <div class="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/60 space-y-1">
        <p class="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-300 font-semibold">MOOD CORRELATION INSIGHT</p>
        <p class="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">💡 ${review.moodCorrelationInsight}</p>
      </div>
    `;
  }
  modalWeeklyReview?.classList.remove('hidden');
  modalWeeklyReview?.classList.add('flex');
}
export function closeWeeklyReviewModal() {
  modalWeeklyReview?.classList.add('hidden');
  modalWeeklyReview?.classList.remove('flex');
}

export function bindWeeklyReviewEvents() {
  modalWeeklyReview = document.getElementById('modalWeeklyReview');
  lastWeeklyReviewShareText = '';
  document.getElementById('btnOpenWeeklyReview')?.addEventListener('click', openWeeklyReviewModal);
  document.getElementById('btnCloseWeeklyReview')?.addEventListener('click', closeWeeklyReviewModal);
  document.getElementById('btnCloseWeeklyReviewBottom')?.addEventListener('click', closeWeeklyReviewModal);
  document.getElementById('btnCopyWeeklyReview')?.addEventListener('click', async () => {
    try {
      if (navigator.clipboard && lastWeeklyReviewShareText) {
        await navigator.clipboard.writeText(lastWeeklyReviewShareText);
      }
      ctx.showToast('📋 คัดลอกสรุปประจำสัปดาห์เรียบร้อยแล้ว พร้อมส่งต่อหรือแปะในโน้ต!', 'success');
    } catch (err) {
      ctx.showToast('คัดลอกสรุปประจำสัปดาห์แล้ว', 'info');
    }
  });
}
