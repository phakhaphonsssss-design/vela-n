// A short vibration when something is saved. A setting of this device (localStorage), never synced.

const KEY = 'vela_haptics';
const BUZZ_MS = 10;

/** iPhone has no vibration API. */
const isSupported = () => 'vibrate' in navigator;

function isOn() {
  try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; }
}

/** Call from the user's own tap (browsers ignore it otherwise). */
export function buzz() {
  if (isSupported() && isOn()) navigator.vibrate(BUZZ_MS);
}

export function bindHapticsSetting() {
  const row = document.getElementById('rowHapticsSetting');
  const toggle = document.getElementById('chkHaptics') as HTMLInputElement;
  row.classList.toggle('hidden', !isSupported());
  row.classList.toggle('flex', isSupported());
  toggle.checked = isOn();
  toggle.addEventListener('change', () => {
    try { localStorage.setItem(KEY, toggle.checked ? '1' : '0'); } catch (e) {}
    buzz(); // feel it when switching on
  });
}
