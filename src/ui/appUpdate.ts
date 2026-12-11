// New app version: registers the service worker (prompt mode) and, when a new version is waiting, shows a bar.
// The page only ever reloads after the user presses Reload in this tab, so half-typed text is never lost.
import { registerSW } from 'virtual:pwa-register';

const BAR_ID = 'appUpdateBar';
// The browser looks for a new version on navigation; an installed app left open rarely navigates
const CHECK_EVERY_MS = 60 * 60 * 1000;
const RELOAD_FALLBACK_MS = 3000;

let registration: ServiceWorkerRegistration | undefined;
let updateServiceWorker: (() => Promise<void>) | undefined;
let reloadRequested = false;

function applyUpdate() {
  if (reloadRequested) return;
  reloadRequested = true;
  // Nothing waiting: another tab already switched to the new version, a plain reload picks it up
  if (!registration?.waiting) {
    window.location.reload();
    return;
  }
  // Let the new version take over, then onNeedReload reloads; the timer covers a page it was not controlling
  updateServiceWorker?.();
  setTimeout(() => window.location.reload(), RELOAD_FALLBACK_MS);
}

function makeButton(label: string, className: string, onClick: () => void) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.className = `min-h-11 px-4 rounded-lg text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3557A6] dark:focus-visible:outline-[#7C9BE0] disabled:opacity-60 ${className}`;
  btn.addEventListener('click', onClick);
  return btn;
}

function showUpdateBar() {
  if (document.getElementById(BAR_ID)) return;
  const bar = document.createElement('div');
  bar.id = BAR_ID;
  bar.setAttribute('role', 'status');
  // Below the mobile header / beside the desktop sidebar: clear of the menu, quick-add button and toasts, under dialogs (z-50)
  bar.className = 'fixed z-40 top-16 inset-x-4 lg:top-auto lg:right-auto lg:bottom-6 lg:left-72 xl:left-80 lg:w-[26rem] p-4 space-y-3 rounded-2xl border shadow-lg bg-white border-[#DCE1DE] text-[#1E2B2F] dark:bg-[#1D2529] dark:border-[#2C3639] dark:text-[#E7ECEA]';

  const text = document.createElement('div');
  const title = document.createElement('p');
  title.className = 'text-[15px] leading-relaxed font-semibold';
  title.textContent = 'มีเวอร์ชันใหม่';
  const hint = document.createElement('p');
  hint.className = 'text-[13px] leading-normal text-[#5B686C] dark:text-[#9AA6A9]';
  hint.textContent = 'ถ้าพิมพ์อะไรค้างไว้ บันทึกก่อนแล้วค่อยกดรีโหลด';
  text.append(title, hint);

  const actions = document.createElement('div');
  actions.className = 'flex justify-end gap-2';
  const later = makeButton('ไว้ทีหลัง', 'text-[#5B686C] hover:bg-[#F6F7F5] dark:text-[#9AA6A9] dark:hover:bg-[#151B1E]', () => bar.remove());
  const reload = makeButton('รีโหลด', 'bg-[#3557A6] text-white dark:bg-[#7C9BE0] dark:text-[#151B1E]', () => {
    reload.disabled = true;
    later.disabled = true;
    applyUpdate();
  });
  actions.append(later, reload);

  bar.append(text, actions);
  document.body.appendChild(bar);
}

function checkForUpdateOnReturn() {
  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastCheck < CHECK_EVERY_MS) return;
    lastCheck = Date.now();
    // Offline or server trouble: try again next time
    registration?.update().catch(() => {});
  });
}

export function setupAppUpdates() {
  updateServiceWorker = registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      registration = reg;
    },
    onNeedRefresh: showUpdateBar,
    onNeedReload() {
      // Fires in every open tab once the new version takes over: reload only the tab where it was asked for
      if (reloadRequested) window.location.reload();
    },
  });
  checkForUpdateOnReturn();
}
