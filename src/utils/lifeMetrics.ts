export interface TrackerItem {
  id: string;
  updatedAt?: number;
  name: string;
  icon: string;
  unit: string;
  target: number;
  step: number;
  color: string;
  weeklyGoal?: number; // 1-7 days per week (default 7 = daily)
  [key: string]: unknown;
}

export interface MoodCheckInEntry {
  id?: string;
  emoId?: string;
  emotionId?: string;
  time?: string;
  note?: string;
  quadrant?: string;
  [key: string]: unknown;
}

export interface DailyReflectionEntry {
  tags?: string[];
  factors?: string[];
  win?: string;
  gratitude?: string;
  [key: string]: unknown;
}

export interface PhotoMemoryEntry {
  id: string;
  dateKey?: string;
  caption: string;
  time: string;
  dataUrl: string;
}

/**
 * Deletion markers kept in the root doc (sync-v2, decision ก).
 * trackers/routines/todos: { [id]: deletedAtMs } · restDaysAt: { [YYYY-MM-DD]: lastSetOrClearedAtMs }
 */
export interface DeletedTombstones {
  trackers: Record<string, number>;
  routines: Record<string, number>;
  todos: Record<string, number>;
  restDaysAt: Record<string, number>;
}

export type TombstoneKind = 'trackers' | 'routines' | 'todos';

export const DAY_MS = 86_400_000;
/** Tombstones and rest-day toggle times older than this are dropped. */
export const TOMBSTONE_TTL_MS = 90 * DAY_MS;
/** Routine completedDates/completedAt keys older than this many days are dropped. */
export const ROUTINE_HISTORY_DAYS = 400;

export const TOMBSTONE_LIMITS = {
  trackers: 200,
  routines: 300,
  todos: 1000,
  restDaysAt: 400,
} as const;

export function emptyTombstones(): DeletedTombstones {
  return { trackers: {}, routines: {}, todos: {}, restDaysAt: {} };
}

function isValidStamp(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function cleanStampMap(
  raw: unknown,
  keyOk: (k: string) => boolean,
  limit: number,
  now: number
): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries: [string, number][] = [];
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!keyOk(k) || !isValidStamp(v)) continue;
    if (now - v > TOMBSTONE_TTL_MS) continue;
    entries.push([k, v]);
  }
  if (entries.length > limit) {
    // Keep the newest markers; ties broken by key so every device keeps the same set
    entries.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    entries.length = limit;
  }
  const out: Record<string, number> = {};
  for (const [k, v] of entries) out[k] = v;
  return out;
}

const isItemIdKey = (k: string) => k.length >= 1 && k.length <= CLOUD_LIMITS.MAX_ID_LENGTH && SAFE_ID_RE.test(k);

/** Validates a `deleted` map: known sub-maps only, valid keys, numeric stamps, drops markers past the TTL, caps each sub-map keeping the newest. */
export function normalizeTombstones(raw: unknown, now: number = Date.now()): DeletedTombstones {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    trackers: cleanStampMap(src.trackers, isItemIdKey, TOMBSTONE_LIMITS.trackers, now),
    routines: cleanStampMap(src.routines, isItemIdKey, TOMBSTONE_LIMITS.routines, now),
    todos: cleanStampMap(src.todos, isItemIdKey, TOMBSTONE_LIMITS.todos, now),
    restDaysAt: cleanStampMap(src.restDaysAt, isValidIsoDate, TOMBSTONE_LIMITS.restDaysAt, now),
  };
}

/** Days of per-day tick times (`completedAt`) kept on a routine; older ticks are settled and need no conflict data. */
export const ROUTINE_TICK_TIME_DAYS = 90;

/**
 * Bounds a routine's tick history (returns a copy):
 * - completedDates: drops days older than ROUTINE_HISTORY_DAYS, and `false` (unticked) days older than ROUTINE_TICK_TIME_DAYS
 * - completedAt: drops days older than ROUTINE_TICK_TIME_DAYS (keeps the root doc under 300 KB, spec section 6)
 */
export function pruneRoutineHistory<T>(routine: T, todayKey: string): T {
  if (!routine || typeof routine !== 'object' || Array.isArray(routine)) return routine;
  const r = routine as Record<string, unknown>;
  const historyCutoff = addDaysISO(todayKey, -ROUTINE_HISTORY_DAYS);
  const tickTimeCutoff = addDaysISO(todayKey, -ROUTINE_TICK_TIME_DAYS);
  const out: Record<string, unknown> = { ...r };
  const dates = r.completedDates;
  if (dates && typeof dates === 'object' && !Array.isArray(dates)) {
    const kept: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(dates as Record<string, unknown>)) {
      if (isValidIsoDate(k) && (k < historyCutoff || (!v && k < tickTimeCutoff))) continue;
      kept[k] = v;
    }
    out.completedDates = kept;
  }
  const at = r.completedAt;
  if (at && typeof at === 'object' && !Array.isArray(at)) {
    const kept: Record<string, number> = {};
    for (const [k, v] of Object.entries(at as Record<string, unknown>)) {
      if (!isValidIsoDate(k) || k < tickTimeCutoff || !isValidStamp(v)) continue;
      kept[k] = v;
    }
    out.completedAt = kept;
  }
  return out as T;
}

export interface LifeOsCloudPayload {
  trackers: TrackerItem[];
  logs: Record<string, Record<string, number>>;
  moods: Record<string, MoodCheckInEntry[]>;
  routines: unknown[];
  todos: unknown[];
  reflections: Record<string, DailyReflectionEntry>;
  photos: Record<string, PhotoMemoryEntry[]>;
  restDays?: string[];
  sectionPrefs?: Record<string, boolean>;
  onboardingDone?: boolean;
  dayUpdatedAt?: Record<string, number>;
  deleted?: DeletedTombstones;
}

export interface LifeOsDayDoc {
  userId: string;
  dateKey: string;
  logs: Record<string, number>;
  moods: MoodCheckInEntry[];
  reflection: DailyReflectionEntry;
  clientUpdatedAt: number;
}

export interface LifeOsPhotoDoc {
  userId: string;
  photoId: string;
  dateKey: string;
  caption: string;
  time: string;
  dataUrl: string;
}

export const CLOUD_LIMITS = {
  MAX_TRACKERS: 60,
  MAX_ROUTINES: 120,
  MAX_TODOS: 500,
  MAX_REST_DAYS: 400,
  MAX_LOG_DAYS: 1500,
  MAX_MOOD_DAYS: 1500,
  MAX_REFLECTION_DAYS: 1500,
  MAX_PHOTO_DAYS: 365,
  MAX_PHOTOS_PER_DAY: 6,
  MAX_PHOTO_DATA_URL_LENGTH: 250000,
  MAX_TEXT_LENGTH: 2000,
  MAX_ID_LENGTH: 128,
} as const;

const ISO_DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;

export function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE_RE.test(value);
}

export function sanitizeId(value: unknown, fallback: string): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, CLOUD_LIMITS.MAX_ID_LENGTH);
  if (cleaned.length > 0 && SAFE_ID_RE.test(cleaned)) return cleaned;
  return fallback.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, CLOUD_LIMITS.MAX_ID_LENGTH) || 'id';
}

export function getIntensityLevel(value: number, target: number): number {
  if (!value || value <= 0 || !target || target <= 0) return 0;
  const ratio = value / target;
  if (ratio < 0.35) return 1;
  if (ratio < 0.65) return 2;
  if (ratio < 0.9) return 3;
  if (ratio < 1.15) return 4;
  return 5;
}

export function formatDateISO(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateISO(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysISO(dateStr: string, delta: number): string {
  const dt = parseDateISO(dateStr);
  dt.setDate(dt.getDate() + delta);
  return formatDateISO(dt);
}

export function clampString(value: unknown, maxLength: number = CLOUD_LIMITS.MAX_TEXT_LENGTH): string {
  if (typeof value !== 'string') return '';
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

export function clampWeeklyGoal(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 7;
  return Math.max(1, Math.min(7, Math.round(n)));
}

export function sanitizeDayRecord(
  userId: string,
  dateKey: string,
  logsInput: Record<string, number> | undefined,
  moodsInput: MoodCheckInEntry[] | undefined,
  reflectionInput: DailyReflectionEntry | undefined,
  clientUpdatedAt?: number
): LifeOsDayDoc {
  const cleanLogs: Record<string, number> = {};
  if (logsInput && typeof logsInput === 'object' && !Array.isArray(logsInput)) {
    const entries = Object.entries(logsInput).slice(0, 80);
    for (const [k, v] of entries) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        cleanLogs[clampString(k, CLOUD_LIMITS.MAX_ID_LENGTH)] = v;
      }
    }
  }

  const cleanMoods: MoodCheckInEntry[] = Array.isArray(moodsInput)
    ? moodsInput.slice(0, 30).map((m) => {
        const eid = clampString(typeof m?.emotionId === 'string' && m.emotionId ? m.emotionId : m?.emoId || '', 64);
        return {
          ...m,
          emoId: eid,
          emotionId: eid,
          time: clampString(m?.time || '', 32),
          note: clampString(m?.note || '', 500),
        };
      })
    : [];

  const cleanReflection: DailyReflectionEntry = {};
  if (reflectionInput && typeof reflectionInput === 'object' && !Array.isArray(reflectionInput)) {
    if (Array.isArray(reflectionInput.tags)) {
      cleanReflection.tags = reflectionInput.tags
        .filter((t): t is string => typeof t === 'string')
        .slice(0, 20)
        .map((t) => clampString(t, 64));
    }
    if (Array.isArray(reflectionInput.factors)) {
      cleanReflection.factors = reflectionInput.factors
        .filter((f): f is string => typeof f === 'string')
        .slice(0, 20)
        .map((f) => clampString(f, 80));
    }
    if (typeof reflectionInput.win === 'string') {
      cleanReflection.win = clampString(reflectionInput.win, 1000);
    }
    if (typeof reflectionInput.gratitude === 'string') {
      cleanReflection.gratitude = clampString(reflectionInput.gratitude, 1000);
    }
  }

  return {
    userId: sanitizeId(userId, 'user'),
    dateKey: isValidIsoDate(dateKey) ? dateKey : formatDateISO(new Date()),
    logs: cleanLogs,
    moods: cleanMoods,
    reflection: cleanReflection,
    clientUpdatedAt:
      typeof clientUpdatedAt === 'number' && Number.isFinite(clientUpdatedAt) && clientUpdatedAt >= 0
        ? clientUpdatedAt
        : Date.now(),
  };
}

export function sanitizePhotoRecord(
  userId: string,
  dateKey: string,
  item: Partial<PhotoMemoryEntry>,
  index: number = 0
): LifeOsPhotoDoc | null {
  const dataUrl = typeof item?.dataUrl === 'string' ? item.dataUrl : '';
  if (!dataUrl || dataUrl.length > CLOUD_LIMITS.MAX_PHOTO_DATA_URL_LENGTH) return null;
  const safeDate = isValidIsoDate(dateKey) ? dateKey : formatDateISO(new Date());
  const photoId = sanitizeId(item?.id, `photo_${safeDate.replace(/-/g, '')}_${index}`);
  return {
    userId: sanitizeId(userId, 'user'),
    photoId,
    dateKey: safeDate,
    caption: clampString(item?.caption || '', 300),
    time: clampString(item?.time || '', 32),
    dataUrl,
  };
}

/**
 * Sanitizes and bounds the Life OS state payload before persisting locally or syncing to Firestore.
 */
export function sanitizeLifeOsPayload(input: Partial<LifeOsCloudPayload>, now: number = Date.now()): LifeOsCloudPayload {
  const todayKey = formatDateISO(new Date(now));
  // Copy each item whole first (keeps updatedAt and fields a newer app version adds), then bound known fields
  const trackers: TrackerItem[] = Array.isArray(input.trackers)
    ? input.trackers.slice(0, CLOUD_LIMITS.MAX_TRACKERS).map((t, idx) => ({
        ...keepStamp(t && typeof t === 'object' && !Array.isArray(t) ? t : {}),
        id: clampString(t?.id || `tracker_${idx}`, CLOUD_LIMITS.MAX_ID_LENGTH),
        name: clampString(t?.name || 'Tracker', 100),
        icon: clampString(t?.icon || '✨', 16),
        unit: clampString(t?.unit || 'ครั้ง', 32),
        target: typeof t?.target === 'number' && Number.isFinite(t.target) && t.target > 0 ? t.target : 1,
        step: typeof t?.step === 'number' && Number.isFinite(t.step) && t.step > 0 ? t.step : 1,
        color: clampString(t?.color || 'emerald', 24),
        weeklyGoal: clampWeeklyGoal(t?.weeklyGoal ?? 7),
      }))
    : [];

  const logs: Record<string, Record<string, number>> = {};
  if (input.logs && typeof input.logs === 'object' && !Array.isArray(input.logs)) {
    const keys = Object.keys(input.logs).filter(isValidIsoDate).sort().slice(-CLOUD_LIMITS.MAX_LOG_DAYS);
    for (const dateKey of keys) {
      const dayLog = input.logs[dateKey];
      if (dayLog && typeof dayLog === 'object' && !Array.isArray(dayLog)) {
        const cleanDay: Record<string, number> = {};
        for (const [k, v] of Object.entries(dayLog)) {
          if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            cleanDay[clampString(k, CLOUD_LIMITS.MAX_ID_LENGTH)] = v;
          }
        }
        logs[dateKey] = cleanDay;
      }
    }
  }

  const moods: Record<string, MoodCheckInEntry[]> = {};
  if (input.moods && typeof input.moods === 'object' && !Array.isArray(input.moods)) {
    const keys = Object.keys(input.moods).filter(isValidIsoDate).sort().slice(-CLOUD_LIMITS.MAX_MOOD_DAYS);
    for (const dateKey of keys) {
      const list = input.moods[dateKey];
      if (Array.isArray(list)) {
        moods[dateKey] = list.slice(0, 30);
      }
    }
  }

  const routines = Array.isArray(input.routines)
    ? input.routines
        .slice(0, CLOUD_LIMITS.MAX_ROUTINES)
        .map((r) => (r && typeof r === 'object' && !Array.isArray(r) ? pruneRoutineHistory(keepStamp(r), todayKey) : r))
    : [];
  // Deleted todos live in `deleted.todos`, never in this list, so the cap only ever counts live items
  const todos = Array.isArray(input.todos)
    ? input.todos
        .slice(0, CLOUD_LIMITS.MAX_TODOS)
        .map((t) => (t && typeof t === 'object' && !Array.isArray(t) ? keepStamp(t) : t))
    : [];

  const reflections: Record<string, DailyReflectionEntry> = {};
  if (input.reflections && typeof input.reflections === 'object' && !Array.isArray(input.reflections)) {
    const keys = Object.keys(input.reflections)
      .filter(isValidIsoDate)
      .sort()
      .slice(-CLOUD_LIMITS.MAX_REFLECTION_DAYS);
    for (const dateKey of keys) {
      const entry = input.reflections[dateKey];
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        reflections[dateKey] = entry;
      }
    }
  }

  const photos: Record<string, PhotoMemoryEntry[]> = {};
  if (input.photos && typeof input.photos === 'object' && !Array.isArray(input.photos)) {
    const keys = Object.keys(input.photos).filter(isValidIsoDate).sort().slice(-CLOUD_LIMITS.MAX_PHOTO_DAYS);
    for (const dateKey of keys) {
      const dayPhotos = input.photos[dateKey];
      if (!Array.isArray(dayPhotos)) continue;
      const kept: PhotoMemoryEntry[] = [];
      for (let i = 0; i < Math.min(dayPhotos.length, CLOUD_LIMITS.MAX_PHOTOS_PER_DAY); i++) {
        const item = dayPhotos[i];
        const dataUrl = typeof item?.dataUrl === 'string' ? item.dataUrl : '';
        if (!dataUrl || dataUrl.length > CLOUD_LIMITS.MAX_PHOTO_DATA_URL_LENGTH) continue;
        kept.push({
          id: sanitizeId(item?.id, `photo_${dateKey.replace(/-/g, '')}_${i}`),
          dateKey,
          caption: clampString(item?.caption || '', 300),
          time: clampString(item?.time || '', 32),
          dataUrl,
        });
      }
      if (kept.length > 0) {
        photos[dateKey] = kept;
      }
    }
  }

  const restDays = Array.isArray(input.restDays)
    ? Array.from(new Set(input.restDays.filter(isValidIsoDate))).sort().slice(-CLOUD_LIMITS.MAX_REST_DAYS)
    : [];

  const sectionPrefs: Record<string, boolean> = {};
  if (input.sectionPrefs && typeof input.sectionPrefs === 'object' && !Array.isArray(input.sectionPrefs)) {
    for (const [k, v] of Object.entries(input.sectionPrefs).slice(0, 20)) {
      if (typeof v === 'boolean') {
        sectionPrefs[clampString(k, 48)] = v;
      }
    }
  }

  const dayUpdatedAt: Record<string, number> = {};
  if (input.dayUpdatedAt && typeof input.dayUpdatedAt === 'object' && !Array.isArray(input.dayUpdatedAt)) {
    for (const [k, v] of Object.entries(input.dayUpdatedAt)) {
      if (isValidIsoDate(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        dayUpdatedAt[k] = v;
      }
    }
  }

  return {
    trackers,
    logs,
    moods,
    routines,
    todos,
    reflections,
    photos,
    restDays,
    sectionPrefs,
    onboardingDone: Boolean(input.onboardingDone),
    dayUpdatedAt,
    deleted: normalizeTombstones(input.deleted, now),
  };
}

/** Shallow copy that drops an `updatedAt` that is not a valid ms stamp. */
function keepStamp<T extends object>(item: T): T {
  const copy = { ...item } as Record<string, unknown>;
  if ('updatedAt' in copy && !isValidStamp(copy.updatedAt)) delete copy.updatedAt;
  return copy as T;
}
