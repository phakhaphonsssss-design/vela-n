// Quick mood sheet: a few common emotions and one Save button, for logging in seconds from a shortcut.
// The mood page still has the full list.
import type { AppCtx } from '../appContext';
import { EMOTION_BY_ID, EMOTION_QUADRANTS } from '../data/emotions';
import { addMoodCheckIn } from '../views/mood';

let ctx: AppCtx;
let picked: string | null = null;

// Three per quadrant, one quadrant per row
const QUICK_EMOTION_IDS = [
  'joyful', 'energized', 'focused',
  'calm', 'relaxed', 'grateful',
  'stressed', 'anxious', 'frustrated',
  'tired', 'sleepy', 'sad',
];

export function initQuickMood(appCtx: AppCtx) {
  ctx = appCtx;
}

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function renderOptions() {
  byId('quickMoodOptions').innerHTML = QUICK_EMOTION_IDS.map((id) => {
    const emo = EMOTION_BY_ID[id];
    const isPicked = picked === id;
    return `
      <button type="button" data-quick-emotion="${id}" aria-pressed="${isPicked}"
        class="min-h-14 px-1 py-2 rounded-lg border flex flex-col items-center justify-center gap-0.5 text-center ${EMOTION_QUADRANTS[emo.quadrant].pillClass} ${isPicked ? 'ring-2 ring-ink' : ''}">
        <span class="text-base" aria-hidden="true">${emo.emoji}</span>
        <span class="text-[13px] leading-snug font-medium">${emo.th}</span>
      </button>`;
  }).join('');
  byId<HTMLButtonElement>('btnSaveQuickMood').disabled = !picked;
}

export function openQuickMood() {
  picked = null;
  byId<HTMLInputElement>('inputQuickMoodNote').value = '';
  renderOptions();
  const modal = byId('modalQuickMood');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  byId('quickMoodTitle').focus();
}

function closeQuickMood() {
  const modal = byId('modalQuickMood');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

export function bindQuickMoodEvents() {
  byId('quickMoodOptions').addEventListener('click', (e) => {
    const btn = (e.target as Element).closest('[data-quick-emotion]');
    if (!btn) return;
    picked = btn.getAttribute('data-quick-emotion');
    renderOptions();
    // Redrawn: keep keyboard focus on the same emotion
    document.querySelector<HTMLElement>(`[data-quick-emotion="${picked}"]`)?.focus();
  });
  byId('formQuickMood').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!picked) return;
    addMoodCheckIn(picked, byId<HTMLInputElement>('inputQuickMoodNote').value.trim());
    closeQuickMood();
  });
  byId('btnCloseQuickMood').addEventListener('click', closeQuickMood);
  byId('btnQuickMoodAll').addEventListener('click', () => {
    if (picked) ctx.state.selectedEmotionDraft = picked;
    closeQuickMood();
    ctx.switchView('mood');
  });
}
