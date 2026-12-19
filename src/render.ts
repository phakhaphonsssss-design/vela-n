// Render orchestrators: renderAll() redraws the today hub plus the active view,
// renderTodayHubFast() only the parts a tracker tap changes.
import type { AppCtx } from './appContext';
import { renderFullHabitHeatmaps } from './views/habits';
import { renderMoodAtlasView } from './views/mood';
import { renderTodosView } from './views/todos';
import { renderCalendarView } from './views/calendar';
import { renderAnalyticsCharts } from './views/analytics';
import {
  renderHeaderAndSidebarBadges, renderDailyEmotionHero, renderDailyTrackersHub,
  renderWelcomeAndDemoBanners, applySectionCollapsePrefs, renderHubTodos,
} from './views/today';
import { renderEveningCard } from './ui/eveningCard';
import { renderDailyPhotoMemories, renderDailyReflectionCard, renderPresetLibraryModal } from './views/journal';

let ctx: AppCtx;

export function initRender(appCtx: AppCtx) {
  ctx = appCtx;
}

export function renderTodayHubFast() {
  renderHeaderAndSidebarBadges();
  renderWelcomeAndDemoBanners();
  applySectionCollapsePrefs();
  renderDailyTrackersHub();
}

export function renderAll() {
  renderHeaderAndSidebarBadges();
  renderWelcomeAndDemoBanners();
  applySectionCollapsePrefs();
  renderEveningCard();
  renderDailyEmotionHero();
  renderDailyTrackersHub();
  renderHubTodos();
  renderDailyPhotoMemories();
  renderDailyReflectionCard();
  renderPresetLibraryModal();
  if (ctx.state.activeView === 'habits') renderFullHabitHeatmaps();
  if (ctx.state.activeView === 'mood') renderMoodAtlasView();
  if (ctx.state.activeView === 'todos') renderTodosView();
  if (ctx.state.activeView === 'calendar') renderCalendarView();
  if (ctx.state.activeView === 'analytics') renderAnalyticsCharts();
}
