// Theme: saved light/dark preference and the toggle buttons.
import type { AppCtx } from '../appContext';

let ctx: AppCtx;

export function initTheme(appCtx: AppCtx) {
  ctx = appCtx;
}

export function applySavedTheme() {
  try {
    const savedTheme = localStorage.getItem('vela_theme_mode');
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (savedTheme === 'light') {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
}

export function toggleDarkMode() {
  const isDarkNow = document.documentElement.classList.toggle('dark');
  try {
    localStorage.setItem('vela_theme_mode', isDarkNow ? 'dark' : 'light');
  } catch (e) {}
  ctx.renderAll();
}

/** Applies the saved theme, then wires the theme buttons (same order as before). */
export function bindThemeEvents() {
  applySavedTheme();
  document.getElementById('btnThemeDesktop').addEventListener('click', toggleDarkMode);
  document.getElementById('btnThemeMobile').addEventListener('click', toggleDarkMode);
}
