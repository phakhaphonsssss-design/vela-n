// Preset tracker library modal: open (re-rendering the list) and close.
// Adding a preset is handled by the delegated click on [data-add-preset].
import { renderPresetLibraryModal } from '../views/journal';

export function bindPresetLibraryEvents() {
  // Preset Tracker Library Modal
  const modalPreset = document.getElementById('modalPresetLibrary');
  function openPresetModal() {
    renderPresetLibraryModal();
    modalPreset.classList.remove('hidden');
    modalPreset.classList.add('flex');
  }
  function closePresetModal() {
    modalPreset.classList.add('hidden');
    modalPreset.classList.remove('flex');
  }
  document.getElementById('btnOpenPresetLibrary')?.addEventListener('click', openPresetModal);
  document.getElementById('btnClosePresetLibrary')?.addEventListener('click', closePresetModal);
  document.getElementById('btnClosePresetLibraryBottom')?.addEventListener('click', closePresetModal);
}
