// Quiet card on the today page after 20:00 when no mood is logged yet (see utils/eveningCard).
import type { AppCtx } from '../appContext';
import { getTodayISO } from '../utils/dates';
import { shouldShowEveningCard } from '../utils/eveningCard';
import { openQuickMood } from './quickMood';

let ctx: AppCtx;
const SKIP_KEY = 'vela_evening_card_skipped'; // the skipped day, e.g. 2026-12-19

export function renderEveningCard() {
  let skippedDay: string | null = null;
  try { skippedDay = localStorage.getItem(SKIP_KEY); } catch (e) {}
  const show = !ctx.isDemoMode && shouldShowEveningCard({
    now: new Date(),
    selectedDate: ctx.state.selectedDate,
    moodCountToday: (ctx.state.moods[getTodayISO()] || []).length,
    skippedDay,
  });
  const card = document.getElementById('eveningCard');
  card.classList.toggle('hidden', !show);
  card.classList.toggle('flex', show);
}

export function initEveningCard(appCtx: AppCtx) {
  ctx = appCtx;
}

export function bindEveningCardEvents() {
  document.getElementById('btnEveningMood').addEventListener('click', openQuickMood);
  document.getElementById('btnEveningSkip').addEventListener('click', () => {
    try { localStorage.setItem(SKIP_KEY, getTodayISO()); } catch (e) {}
    renderEveningCard();
  });
  // An app left open since the afternoon: look again when the user comes back to it
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') renderEveningCard();
  });
}
