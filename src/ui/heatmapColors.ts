// Proportional heatmap palettes (light/dark) and intensity levels. Moved from app.ts (P1, no behaviour change).
export const COLOR_PALETTES = {
  emerald: ['#F4F4F5', '#D1FAE5', '#6EE7B7', '#34D399', '#10B981', '#047857'],
  indigo:  ['#F4F4F5', '#E0E7FF', '#A5B4FC', '#818CF8', '#6366F1', '#4338CA'],
  amber:   ['#F4F4F5', '#FEF3C7', '#FCD34D', '#FBBF24', '#F59E0B', '#B45309'],
  rose:    ['#F4F4F5', '#FFE4E6', '#FDA4AF', '#FB7185', '#F43F5E', '#BE123C'],
  cyan:    ['#F4F4F5', '#CFFAFE', '#67E8F9', '#22D3EE', '#06B6D4', '#0E7490'],
  violet:  ['#F4F4F5', '#EDE9FE', '#C4B5FD', '#A78BFA', '#8B5CF6', '#6D28D9'],
  orange:  ['#F4F4F5', '#FFEDD5', '#FDBA74', '#FB923C', '#F97316', '#C2410C']
};

export const COLOR_PALETTES_DARK = {
  emerald: ['#27272A', '#064E3B', '#065F46', '#047857', '#059669', '#10B981'],
  indigo:  ['#27272A', '#1E1B4B', '#312E81', '#3730A3', '#4F46E5', '#6366F1'],
  amber:   ['#27272A', '#451A03', '#78350F', '#92400E', '#D97706', '#F59E0B'],
  rose:    ['#27272A', '#4C0519', '#881337', '#9F1239', '#E11D48', '#F43F5E'],
  cyan:    ['#27272A', '#083344', '#164E63', '#155E75', '#0891B2', '#06B6D4'],
  violet:  ['#27272A', '#2E1065', '#4C1D95', '#5B21B6', '#7C3AED', '#8B5CF6'],
  orange:  ['#27272A', '#431407', '#7C2D12', '#9A3412', '#EA580C', '#F97316']
};

export function getIntensityLevel(value, target) {
  if (!value || value <= 0 || !target || target <= 0) return 0;
  const ratio = value / target;
  if (ratio < 0.35) return 1;
  if (ratio < 0.65) return 2;
  if (ratio < 0.90) return 3;
  if (ratio < 1.15) return 4;
  return 5; // Exceeded or hit 100%+
}

export function getHeatmapCellHex(colorName, level) {
  const isDark = document.documentElement.classList.contains('dark');
  const map = isDark ? COLOR_PALETTES_DARK : COLOR_PALETTES;
  const shades = map[colorName] || map.emerald;
  return shades[Math.min(5, Math.max(0, level))];
}
