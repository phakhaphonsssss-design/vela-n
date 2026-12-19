// Opens what the app was launched for (`/?action=...`, see utils/launchAction): home-screen shortcuts and shared photos.
import type { AppCtx } from '../appContext';
import { readLaunchAction } from '../utils/launchAction';
import { openQuickMood } from './quickMood';
import { openSharedPhotos, showShareFailed } from './sharedPhotos';
import { openTaskModal } from './taskModal';

/** Call once after the saved state is loaded and rendered. */
export function runLaunchAction(ctx: AppCtx) {
  if (!new URLSearchParams(window.location.search).has('action')) return;
  const { action, cleanUrl } = readLaunchAction(window.location.href);
  // Cleaned first, so a reload does not open it again
  window.history.replaceState(window.history.state, '', cleanUrl);
  if (!action) return;

  ctx.switchView('today');
  if (action === 'mood') openQuickMood();
  if (action === 'task') {
    openTaskModal(ctx.state.selectedDate, 'once');
    document.getElementById('inputModalTaskTitle')?.focus();
  }
  if (action === 'habit') document.getElementById('dailyTrackersSection')?.scrollIntoView({ block: 'start' });
  if (action === 'photo') openSharedPhotos();
  if (action === 'share-failed') showShareFailed();
}
