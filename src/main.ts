import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { startApp } from './app';

function renderRuntimeErrorBanner(message: string) {
  let banner = document.getElementById('velaRuntimeErrorBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'velaRuntimeErrorBanner';
    banner.setAttribute('role', 'alert');
    banner.className =
      'fixed top-4 right-4 z-[100] max-w-md rounded-2xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-zinc-900 p-4 shadow-2xl text-xs text-rose-700 dark:text-rose-300';
    document.body.appendChild(banner);
  }
  banner.textContent = message;
}

function setupOfflineBanner() {
  const syncBanner = () => {
    const el = document.getElementById('offlineStatusBanner');
    if (!el) return;
    if (navigator.onLine) {
      el.classList.add('hidden');
    } else {
      el.classList.remove('hidden');
    }
  };
  syncBanner();
  window.addEventListener('online', syncBanner);
  window.addEventListener('offline', syncBanner);
}

// Register Workbox PWA Service Worker cleanly outside iframe previews
if ('serviceWorker' in navigator && window.self === window.top) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      // App shell is precached and ready for offline usage
    },
  });
}

window.addEventListener('unhandledrejection', (event) => {
  const raw = event.reason instanceof Error ? event.reason.message : String(event.reason || '');
  if (raw.includes('Quota exceeded')) {
    renderRuntimeErrorBanner(
      'โควต้าการใช้งาน Firestore ประจำวันเต็มแล้ว กรุณาลองใหม่อีกครั้งในวันถัดไป'
    );
  } else if (raw.includes('operationType') && raw.includes('authInfo')) {
    renderRuntimeErrorBanner(
      'ไม่สามารถซิงค์ข้อมูลกับ Firebase Cloud ได้ในขณะนี้ (สิทธิ์การเข้าถึงถูกปฏิเสธ) ข้อมูลของคุณยังคงถูกบันทึกในเครื่องตามปกติ'
    );
  }
});

const boot = () => {
  setupOfflineBanner();
  startApp();
};

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

