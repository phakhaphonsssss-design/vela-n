// Local-time ISO date helpers. Moved from app.ts (P1, no behaviour change).
export function formatDateISO(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateISO(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysISO(dateStr, delta) {
  const dt = parseDateISO(dateStr);
  dt.setDate(dt.getDate() + delta);
  return formatDateISO(dt);
}

export function formatThaiDateReadable(dateStr) {
  const dt = parseDateISO(dateStr);
  return dt.toLocaleDateString('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

export function formatShortDayMonth(dateStr) {
  const dt = parseDateISO(dateStr);
  return dt.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** The current local day. Call it each time: the app can stay open past midnight, so never keep the result in a module constant. */
export function getTodayISO() {
  return formatDateISO(new Date());
}
