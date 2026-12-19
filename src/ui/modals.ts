// Shared modal behaviour: Escape closes the open dialog (a confirmation on top first), and a click on a
// modal's own backdrop closes it.
import { closeSafetyConfirm } from './confirmModal';
import { closeWeeklyReviewModal } from './weeklyReview';
import { closeOnboardingModal } from './onboarding';

// The confirmation, weekly review and onboarding dialogs have their own close functions
const SIMPLE_MODALS = ['modalTrackerBuilder', 'modalTaskBuilder', 'modalQuickMood', 'modalSharedPhotos', 'modalAuth', 'modalPresetLibrary', 'modalPhotoLightbox', 'modalInstallApp', 'modalCommandPalette'];

function hideModal(el: HTMLElement) {
  el.classList.add('hidden');
  el.classList.remove('flex');
}

export function bindEscapeToClose() {
  // Close any open modal when pressing Escape
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const confirmModal = document.getElementById('modalConfirmAction');
      const confirmWasOpen = confirmModal && !confirmModal.classList.contains('hidden');
      closeSafetyConfirm();
      if (confirmWasOpen) return;
      closeWeeklyReviewModal();
      closeOnboardingModal();
      SIMPLE_MODALS.forEach(id => {
        const el = document.getElementById(id);
        if (el) hideModal(el);
      });
    }
  });
}

export function bindBackdropClose() {
  // Backdrop click-to-close on all modals
  [...SIMPLE_MODALS, 'modalConfirmAction'].forEach(mId => {
    const mEl = document.getElementById(mId);
    if (mEl) {
      mEl.addEventListener('click', ev => {
        if (ev.target === mEl) {
          hideModal(mEl);
        }
      });
    }
  });
}
