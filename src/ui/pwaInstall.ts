// PWA install: capture the browser's install prompt, the install modal and the dismissible banner.
import { showToast } from './toast';

let deferredInstallPrompt = null;

function isRunningStandalonePwa() {
  return window.matchMedia?.('(display-mode: standalone)')?.matches || Boolean((window.navigator as any).standalone);
}

/** Window listeners for the install prompt. app.ts calls this once in startApp(), before init(). */
export function registerPwaInstallPrompt() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const nativeBox = document.getElementById('installNativePromptBox');
    if (nativeBox) nativeBox.classList.remove('hidden');
    let dismissed = false;
    try { dismissed = sessionStorage.getItem('vela_install_banner_dismissed') === '1'; } catch (err) {}
    if (!isRunningStandalonePwa() && !dismissed) {
      document.getElementById('pwaInstallBanner')?.classList.remove('hidden');
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById('installNativePromptBox')?.classList.add('hidden');
    document.getElementById('pwaInstallBanner')?.classList.add('hidden');
    showToast('🎉 ติดตั้งแอป VELA ลงเครื่องเรียบร้อยแล้ว!');
  });
}

export function setupPwaInstallListeners() {
  const modalInstall = document.getElementById('modalInstallApp');
  function openInstallModal() {
    if (deferredInstallPrompt) {
      document.getElementById('installNativePromptBox')?.classList.remove('hidden');
    }
    modalInstall?.classList.remove('hidden');
    modalInstall?.classList.add('flex');
  }
  function closeInstallModal() {
    modalInstall?.classList.add('hidden');
    modalInstall?.classList.remove('flex');
  }

  // Hide install triggers if already installed in standalone mode
  if (isRunningStandalonePwa()) {
    document.getElementById('btnInstallAppDesktop')?.classList.add('hidden');
    document.getElementById('pwaInstallBanner')?.classList.add('hidden');
  }

  document.getElementById('btnInstallAppDesktop')?.addEventListener('click', openInstallModal);
  document.getElementById('btnInstallAppMobile')?.addEventListener('click', openInstallModal);
  document.getElementById('btnInstallAppFromAuth')?.addEventListener('click', () => {
    document.getElementById('modalAuth')?.classList.add('hidden');
    document.getElementById('modalAuth')?.classList.remove('flex');
    openInstallModal();
  });
  document.getElementById('btnCloseInstallModal')?.addEventListener('click', closeInstallModal);
  document.getElementById('btnCloseInstallModalBottom')?.addEventListener('click', closeInstallModal);

  document.getElementById('btnDismissInstallBanner')?.addEventListener('click', () => {
    try { sessionStorage.setItem('vela_install_banner_dismissed', '1'); } catch (e) {}
    document.getElementById('pwaInstallBanner')?.classList.add('hidden');
  });

  async function triggerNativeInstall() {
    if (!deferredInstallPrompt) {
      openInstallModal();
      return;
    }
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      closeInstallModal();
      document.getElementById('pwaInstallBanner')?.classList.add('hidden');
    }
    deferredInstallPrompt = null;
  }

  document.getElementById('btnTriggerNativeInstall')?.addEventListener('click', triggerNativeInstall);
  document.getElementById('btnInstallFromBanner')?.addEventListener('click', triggerNativeInstall);
}
