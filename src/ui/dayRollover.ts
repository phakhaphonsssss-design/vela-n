// Keeps "today" right while the app stays open past midnight: when the calendar day changes, a screen that was
// showing the old today moves to the new one and everything is redrawn. Never saves or syncs by itself.
import type { AppCtx } from '../appContext';
import { getTodayISO } from '../utils/dates';
import { moveStateToDay } from '../state/localState';

let ctx: AppCtx;
let knownToday = getTodayISO();

const CHECK_EVERY_MS = 30_000;
const DRAFT_INPUT_IDS = ['inputMoodNote', 'inputQuickTodoTitle', 'inputPhotoCaptionDraft'];

function inputValue(id: string) {
  const el = document.getElementById(id) as HTMLInputElement | null;
  return el ? el.value.trim() : '';
}

/** Something half-written belongs to the day on screen: moving now would lose it or file it under the wrong day. */
function hasUnfinishedInput() {
  if (document.querySelector('[id^="modal"].fixed:not(.hidden)')) return true;
  if (document.activeElement?.matches('[data-trk-input]')) return true;
  if (DRAFT_INPUT_IDS.some((id) => inputValue(id))) return true;
  const saved = ctx.state.reflections?.[ctx.state.selectedDate] || {};
  return inputValue('inputDailyWin') !== (saved.win || '').trim()
    || inputValue('inputDailyGratitude') !== (saved.gratitude || '').trim();
}

function checkDayChange() {
  const today = getTodayISO();
  if (today === knownToday || hasUnfinishedInput()) return;
  const wasOnToday = ctx.state.selectedDate === knownToday;
  knownToday = today;
  if (wasOnToday) moveStateToDay(ctx.state, today);
  ctx.renderAll();
  if (wasOnToday) ctx.showToast('ขึ้นวันใหม่แล้ว เปลี่ยนมาเป็นวันนี้ให้', 'info');
}

export function bindDayRollover(appCtx: AppCtx) {
  ctx = appCtx;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkDayChange();
  });
  window.addEventListener('focus', checkDayChange);
  setInterval(checkDayChange, CHECK_EVERY_MS);
}
