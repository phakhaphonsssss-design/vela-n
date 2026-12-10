// Default (empty) app state and the localStorage read on startup.
// Pure: no DOM, no cloud. saveState() in app.ts writes with STORAGE_KEY.
import { addDaysISO, TODAY_ISO } from '../utils/dates';

export function buildDefaultState() {
  // 6 Core Wheel-of-Life dimensions (All logs start at 0 — NO FAKE/MAKEUP DATA)
  const trackers = [
    { id: 'sleep', name: 'การนอนหลับ', icon: '😴', unit: 'ชม.', target: 8, step: 0.5, color: 'indigo', weeklyGoal: 7 },
    { id: 'exercise', name: 'การออกกำลังกาย', icon: '🏋️', unit: 'นาที', target: 45, step: 15, color: 'emerald', weeklyGoal: 4 },
    { id: 'reading', name: 'การอ่านหนังสือ', icon: '📚', unit: 'นาที', target: 30, step: 10, color: 'violet', weeklyGoal: 5 },
    { id: 'water', name: 'การดื่มน้ำ', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'cyan', weeklyGoal: 7 },
    { id: 'mindfulness', name: 'โฟกัสและสมาธิ', icon: '🧘', unit: 'นาที', target: 60, step: 15, color: 'amber', weeklyGoal: 5 },
    { id: 'energy', name: 'ระดับพลังงาน', icon: '⚡', unit: 'คะแนน', target: 10, step: 1, color: 'rose', weeklyGoal: 7 }
  ];

  return {
    selectedDate: TODAY_ISO,
    activeView: 'today',
    todoSubTab: 'weekly',
    calendarMode: 'month',
    calendarFocusDate: TODAY_ISO,
    analyticsStartDate: addDaysISO(TODAY_ISO, -13),
    analyticsEndDate: TODAY_ISO,
    analyticsPreset: '14',
    selectedColorModal: 'emerald',
    selectedEmotionDraft: 'inspired',
    selectedMoodContexts: [],
    moodQuadrantFilter: 'all',
    dayTodoFilter: 'all',
    trackers,
    logs: {},         // Clean empty logs
    moods: {},        // Clean empty moods
    routines: [],     // Clean empty routines
    todos: [],        // Clean empty todos
    reflections: {},  // reflections[dateStr] = { win: '', gratitude: '', factors: [] }
    photos: {},       // Stored locally in IndexedDB + individual docs in Firestore /photos
    restDays: [],     // Flexible streak Rest Days (YYYY-MM-DD)
    sectionPrefs: {
      hubMatrixCollapsed: false,
      hubPhotosCollapsed: false,
      hubReflectionCollapsed: false
    },
    onboardingDone: false,
    dayUpdatedAt: {}
  };
}

export const STORAGE_KEY = 'vela_life_os_v1';
export const LEGACY_STORAGE_KEY = 'kronos_life_os_clean_v2';

export function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.trackers) && parsed.logs && parsed.moods) {
        const def = buildDefaultState();
        return {
          ...def,
          ...parsed,
          restDays: Array.isArray(parsed.restDays) ? parsed.restDays : [],
          sectionPrefs: { ...def.sectionPrefs, ...(parsed.sectionPrefs || {}) },
          dayUpdatedAt: parsed.dayUpdatedAt || {},
          selectedDate: parsed.selectedDate || TODAY_ISO
        };
      }
    }
  } catch (e) {
    console.warn('LocalStorage read fallback:', e);
  }
  return buildDefaultState();
}
