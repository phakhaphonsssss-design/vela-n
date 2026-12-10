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

// Use current date (2026-11-04 or browser date)
export const TODAY_ISO = formatDateISO(new Date());
