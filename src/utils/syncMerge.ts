import {
  sanitizeLifeOsPayload,
  type DailyReflectionEntry,
  type LifeOsCloudPayload,
  type MoodCheckInEntry,
  type PhotoMemoryEntry,
} from './lifeMetrics';

export interface DaySlice {
  logs: Record<string, number>;
  moods: MoodCheckInEntry[];
  reflection: DailyReflectionEntry;
  clientUpdatedAt: number;
}

/**
 * Conflict-free merge for a single calendar day between local and remote devices.
 * - Newer `clientUpdatedAt` wins for scalar tracker values & reflection text fields.
 * - Mood check-ins are unioned by (id || emoId+time) so check-ins logged on phone + laptop never overwrite each other.
 * - Context tags are unioned when both sides have edits.
 */
export function mergeDaySlices(local: DaySlice | undefined, remote: DaySlice | undefined): DaySlice {
  if (!local && !remote) {
    return { logs: {}, moods: [], reflection: {}, clientUpdatedAt: 0 };
  }
  if (!local) return remote!;
  if (!remote) return local;

  const remoteIsNewer = (remote.clientUpdatedAt || 0) >= (local.clientUpdatedAt || 0);
  const older = remoteIsNewer ? local : remote;
  const newer = remoteIsNewer ? remote : local;

  // Logs: keep all keys from both devices, newer value wins on same tracker key
  const mergedLogs: Record<string, number> = {
    ...(older.logs || {}),
    ...(newer.logs || {}),
  };

  // Moods: union by stable key so phone + desktop check-ins coexist
  const moodMap = new Map<string, MoodCheckInEntry>();
  for (const m of [...(older.moods || []), ...(newer.moods || [])]) {
    const eid = typeof m.emotionId === 'string' && m.emotionId ? m.emotionId : m.emoId || '';
    const key = m.id ? `id:${m.id}` : `et:${eid}|${m.time || ''}`;
    moodMap.set(key, m);
  }
  const mergedMoods = Array.from(moodMap.values()).slice(0, 30);

  // Reflections: prefer non-empty newer text, union both tags and factors
  const mergedTags = Array.from(
    new Set([...(older.reflection?.tags || []), ...(newer.reflection?.tags || [])])
  ).slice(0, 20);
  const olderFactors = Array.isArray(older.reflection?.factors) ? (older.reflection.factors as string[]) : [];
  const newerFactors = Array.isArray(newer.reflection?.factors) ? (newer.reflection.factors as string[]) : [];
  const mergedFactors = Array.from(new Set([...olderFactors, ...newerFactors])).slice(0, 20);
  const mergedReflection: DailyReflectionEntry = {
    tags: mergedTags,
    factors: mergedFactors,
    win: newer.reflection?.win || older.reflection?.win || '',
    gratitude: newer.reflection?.gratitude || older.reflection?.gratitude || '',
  };

  return {
    logs: mergedLogs,
    moods: mergedMoods,
    reflection: mergedReflection,
    clientUpdatedAt: Math.max(local.clientUpdatedAt || 0, remote.clientUpdatedAt || 0),
  };
}

/**
 * Conflict-free full-state merge between local state and remote cloud payload.
 * Preserves edits made to different dates on different devices, merges same-day slices cleanly,
 * unions restDays and photos by ID, and adopts remote root config (trackers/routines/todos).
 */
export function mergeCloudPayloads(
  localRaw: Partial<LifeOsCloudPayload>,
  remoteRaw: Partial<LifeOsCloudPayload>
): LifeOsCloudPayload {
  const local = sanitizeLifeOsPayload(localRaw);
  const remote = sanitizeLifeOsPayload(remoteRaw);

  const allDates = new Set<string>([
    ...Object.keys(local.logs),
    ...Object.keys(remote.logs),
    ...Object.keys(local.moods),
    ...Object.keys(remote.moods),
    ...Object.keys(local.reflections),
    ...Object.keys(remote.reflections),
  ]);

  const mergedLogs: Record<string, Record<string, number>> = {};
  const mergedMoods: Record<string, MoodCheckInEntry[]> = {};
  const mergedReflections: Record<string, DailyReflectionEntry> = {};
  const mergedDayUpdatedAt: Record<string, number> = {};

  for (const d of allDates) {
    const hasLocal =
      Boolean(local.logs[d]) || Boolean(local.moods[d]?.length) || Boolean(local.reflections[d]);
    const hasRemote =
      Boolean(remote.logs[d]) || Boolean(remote.moods[d]?.length) || Boolean(remote.reflections[d]);

    const localSlice: DaySlice | undefined = hasLocal
      ? {
          logs: local.logs[d] || {},
          moods: local.moods[d] || [],
          reflection: local.reflections[d] || {},
          clientUpdatedAt: local.dayUpdatedAt?.[d] || 0,
        }
      : undefined;

    const remoteSlice: DaySlice | undefined = hasRemote
      ? {
          logs: remote.logs[d] || {},
          moods: remote.moods[d] || [],
          reflection: remote.reflections[d] || {},
          clientUpdatedAt: remote.dayUpdatedAt?.[d] || 0,
        }
      : undefined;

    const merged = mergeDaySlices(localSlice, remoteSlice);
    if (Object.keys(merged.logs).length > 0) mergedLogs[d] = merged.logs;
    if (merged.moods.length > 0) mergedMoods[d] = merged.moods;
    if (
      (merged.reflection.tags && merged.reflection.tags.length > 0) ||
      merged.reflection.win ||
      merged.reflection.gratitude
    ) {
      mergedReflections[d] = merged.reflection;
    }
    if (merged.clientUpdatedAt > 0) mergedDayUpdatedAt[d] = merged.clientUpdatedAt;
  }

  // Photos: union per dateKey by photo ID (remote wins on caption update)
  const mergedPhotos: Record<string, PhotoMemoryEntry[]> = {};
  const photoDates = new Set<string>([
    ...Object.keys(local.photos),
    ...Object.keys(remote.photos),
  ]);
  for (const d of photoDates) {
    const byId = new Map<string, PhotoMemoryEntry>();
    for (const p of local.photos[d] || []) byId.set(p.id, p);
    for (const p of remote.photos[d] || []) byId.set(p.id, p);
    const list = Array.from(byId.values());
    if (list.length > 0) mergedPhotos[d] = list;
  }

  const mergedRestDays = Array.from(
    new Set([...(local.restDays || []), ...(remote.restDays || [])])
  ).sort();

  return sanitizeLifeOsPayload({
    trackers: remote.trackers.length > 0 ? remote.trackers : local.trackers,
    routines: remote.routines.length > 0 ? remote.routines : local.routines,
    todos: remote.todos.length > 0 ? remote.todos : local.todos,
    logs: mergedLogs,
    moods: mergedMoods,
    reflections: mergedReflections,
    photos: mergedPhotos,
    restDays: mergedRestDays,
    sectionPrefs: { ...(local.sectionPrefs || {}), ...(remote.sectionPrefs || {}) },
    onboardingDone: Boolean(local.onboardingDone || remote.onboardingDone),
    dayUpdatedAt: mergedDayUpdatedAt,
  });
}
