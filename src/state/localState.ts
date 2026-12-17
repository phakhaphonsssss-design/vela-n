// Default (empty) app state and the localStorage read on startup.
// Pure: no DOM, no cloud. saveState() in app.ts writes with STORAGE_KEY.
import { addDaysISO, getTodayISO } from '../utils/dates';
import { emptyTombstones, normalizeTombstones } from '../utils/lifeMetrics';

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
    selectedDate: getTodayISO(),
    activeView: 'today',
    todoSubTab: 'weekly',
    calendarMode: 'month',
    calendarFocusDate: getTodayISO(),
    analyticsStartDate: addDaysISO(getTodayISO(), -13),
    analyticsEndDate: getTodayISO(),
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
    dayUpdatedAt: {},
    deleted: emptyTombstones() // sync-v2 deletion markers (see docs/specs/sync-v2.md)
  };
}

/** Point the screen (selected day, calendar, preset chart ranges) at `day`. Changes view fields only, not user data. */
export function moveStateToDay(state, day: string) {
  state.selectedDate = day;
  state.calendarFocusDate = day;
  // A custom chart range is the user's own choice: keep it
  if (state.analyticsPreset === 'custom') return;
  state.analyticsEndDate = day;
  state.analyticsStartDate = state.analyticsPreset === 'this_month'
    ? `${day.slice(0, 8)}01`
    : addDaysISO(day, -((Number(state.analyticsPreset) || 14) - 1));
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
        const loaded = {
          ...def,
          ...parsed,
          restDays: Array.isArray(parsed.restDays) ? parsed.restDays : [],
          sectionPrefs: { ...def.sectionPrefs, ...(parsed.sectionPrefs || {}) },
          dayUpdatedAt: parsed.dayUpdatedAt || {},
          // Deletions made offline must survive a reload, or the item comes back from the cloud
          deleted: normalizeTombstones(parsed.deleted)
        };
        // The saved selectedDate is whatever day was open last time; the app always starts on today
        moveStateToDay(loaded, getTodayISO());
        return loaded;
      }
    }
  } catch (e) {
    console.warn('LocalStorage read fallback:', e);
  }
  return buildDefaultState();
}
