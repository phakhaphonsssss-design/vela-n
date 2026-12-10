// Shared modal behaviour: Escape closes the dialogs that support it, and a click on a
// modal's own backdrop closes it.
import { closeSafetyConfirm } from './confirmModal';
import { closeWeeklyReviewModal } from './weeklyReview';
import { closeOnboardingModal } from './onboarding';

export function bindEscapeToClose() {
  // Close any open modal when pressing Escape
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeSafetyConfirm();
      closeWeeklyReviewModal();
      closeOnboardingModal();
    }
  });
}

export function bindBackdropClose() {
  // Backdrop click-to-close on all modals
  ['modalTrackerBuilder', 'modalTaskBuilder', 'modalAuth', 'modalPresetLibrary', 'modalPhotoLightbox', 'modalConfirmAction', 'modalInstallApp', 'modalCommandPalette'].forEach(mId => {
    const mEl = document.getElementById(mId);
    if (mEl) {
      mEl.addEventListener('click', ev => {
        if (ev.target === mEl) {
          mEl.classList.add('hidden');
          mEl.classList.remove('flex');
        }
      });
    }
  });
}
