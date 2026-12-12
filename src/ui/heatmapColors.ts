// Proportional heatmap palettes (light/dark) and intensity levels. Moved from app.ts (P1).
// P2: three ramps only, one per pile (see styles.css). Stored tracker colours are never rewritten (they sync):
// older names are mapped to a ramp here, at display time.
const RAMP_FOR_COLOR: Record<string, string> = {
  emerald: 'emerald', cyan: 'emerald',
  indigo: 'indigo', violet: 'indigo',
  amber: 'amber', orange: 'amber', rose: 'amber'
};

/** The design-system ramp (emerald | indigo | amber) a stored tracker colour is shown in. */
export function displayColor(colorName: string) {
  return RAMP_FOR_COLOR[colorName] || 'emerald';
}

export const COLOR_PALETTES = {
  emerald: ['#EEF1EF', '#D6EBE2', '#89C2AD', '#5FAE93', '#478D76', '#265A4A'],
  indigo:  ['#EEF1EF', '#DDE5F5', '#9BB4E8', '#7C9BE0', '#5879C3', '#2B4888'],
  amber:   ['#EEF1EF', '#F5E7C6', '#E7C37B', '#E0B04F', '#C98A1C', '#75500C'],
  rose:    ['#EEF1EF', '#F3DCD8', '#E8A69D', '#E08A80', '#CA695E', '#933A32'],
  cyan:    ['#EEF1EF', '#CFFAFE', '#67E8F9', '#22D3EE', '#06B6D4', '#0E7490'],
};

export const COLOR_PALETTES_DARK = {
  emerald: ['#2C3639', '#102821', '#173A30', '#1E4A3D', '#2F6E5B', '#478D76'],
  indigo:  ['#2C3639', '#131D36', '#1B2B50', '#23396B', '#3557A6', '#5879C3'],
  amber:   ['#2C3639', '#2B1D05', '#3F2B07', '#593D0A', '#8A5D0E', '#C98A1C'],
  rose:    ['#2C3639', '#361613', '#4F211D', '#702D27', '#B4463C', '#CA695E'],
  cyan:    ['#2C3639', '#083344', '#164E63', '#155E75', '#0891B2', '#06B6D4'],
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
  const shades = map[displayColor(colorName)];
  return shades[Math.min(5, Math.max(0, level))];
}
