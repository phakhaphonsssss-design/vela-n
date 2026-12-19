// Keyboard focus for every dialog ([aria-modal]): moves into it on open, stays inside on Tab, and goes back to
// where the user was on close. Dialogs are opened by many modules that only toggle `hidden`, so this watches the class.

interface OpenDialog { el: HTMLElement; opener: HTMLElement | null }
const openDialogs: OpenDialog[] = []; // the last one is on top

// The last two elements used (focused or clicked; Safari does not focus a clicked button)
let latest: HTMLElement | null = null;
let previous: HTMLElement | null = null;

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
const isVisible = (el: HTMLElement) => el.isConnected && el.getClientRects().length > 0;

function focusables(dialog: HTMLElement) {
  return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)]
    .filter((el) => isVisible(el) && !el.matches(':disabled') && el.tabIndex >= 0);
}

function remember(target: EventTarget | null) {
  const el = target instanceof Element ? target.closest<HTMLElement>(FOCUSABLE) : null;
  if (!el || el === latest) return;
  previous = latest;
  latest = el;
}

/** The same control after its list was drawn again: same id, or same data attributes. */
function findAgain(el: HTMLElement): HTMLElement | null {
  if (isVisible(el)) return el;
  if (el.isConnected) return null;
  if (el.id) return document.getElementById(el.id);
  const data = [...el.attributes].filter((a) => a.name.startsWith('data-'));
  if (!data.length) return null;
  const selector = data.map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  return [...document.querySelectorAll<HTMLElement>(el.tagName + selector)].find(isVisible) ?? null;
}

function onOpen(el: HTMLElement) {
  const opener = latest && el.contains(latest) ? previous : latest;
  openDialogs.push({ el, opener });
  if (el.contains(document.activeElement)) return; // the dialog chose its own first field
  const panel = el.firstElementChild as HTMLElement;
  panel.tabIndex = -1;
  panel.focus({ preventScroll: true });
}

function onClose(el: HTMLElement) {
  const [closed] = openDialogs.splice(openDialogs.findIndex((d) => d.el === el), 1);
  const active = document.activeElement as HTMLElement | null;
  // The closing action already put the focus somewhere useful
  if (active && active !== document.body && !el.contains(active) && isVisible(active)) return;
  const top = openDialogs[openDialogs.length - 1]?.el;
  let target = closed.opener && findAgain(closed.opener);
  if (top && !(target && top.contains(target))) target = top.firstElementChild as HTMLElement;
  // The opener is gone (a deleted row) or hidden (a closed menu): the page title is the start of the page
  (target ?? document.getElementById('mainViewTitle'))?.focus({ preventScroll: true });
}

function keepTabInside(e: KeyboardEvent) {
  const top = openDialogs[openDialogs.length - 1]?.el;
  if (e.key !== 'Tab' || !top) return;
  const items = focusables(top);
  if (!items.length) { e.preventDefault(); return; }
  const at = items.indexOf(document.activeElement as HTMLElement);
  const leaving = at === -1
    ? !top.contains(document.activeElement) || e.shiftKey
    : at === (e.shiftKey ? 0 : items.length - 1);
  if (!leaving) return;
  e.preventDefault();
  items[e.shiftKey ? items.length - 1 : 0].focus();
}

export function bindModalFocus() {
  document.addEventListener('focusin', (e) => remember(e.target));
  document.addEventListener('click', (e) => remember(e.target), true);
  document.addEventListener('keydown', keepTabInside);
  const observer = new MutationObserver((changes) => {
    for (const el of new Set(changes.map((c) => c.target as HTMLElement))) {
      const isOpen = !el.classList.contains('hidden');
      const wasOpen = openDialogs.some((d) => d.el === el);
      if (isOpen && !wasOpen) onOpen(el);
      else if (!isOpen && wasOpen) onClose(el);
    }
  });
  document.querySelectorAll<HTMLElement>('[aria-modal="true"]').forEach((el) => {
    observer.observe(el, { attributes: true, attributeFilter: ['class'] });
  });
}
