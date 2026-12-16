import {
  addDaysISO,
  DAY_MS,
  formatDateISO,
  ROUTINE_HISTORY_DAYS,
  ROUTINE_TICK_TIME_DAYS,
  sanitizeLifeOsPayload,
  TOMBSTONE_TTL_MS,
  type DailyReflectionEntry,
  type DeletedTombstones,
  type LifeOsCloudPayload,
  type MoodCheckInEntry,
  type PhotoMemoryEntry,
  type TombstoneKind,
} from './lifeMetrics';
import { canonicalJson, itemContentKey } from './itemStamps';

export interface DaySlice {
  logs: Record<string, number>;
  moods: MoodCheckInEntry[];
  reflection: DailyReflectionEntry;
  clientUpdatedAt: number;
}

/**
 * Which part of the cloud data a payload carries (sync-v2 Fix-2):
 * root = trackers/routines/todos/restDays/deleted/prefs, days = /days docs, photos = /photos docs,
 * full = a complete pull of all three.
 */
export type RemoteSlice = 'root' | 'days' | 'photos' | 'full';

export interface MergeOptions {
  /** Default 'full'. */
  slice?: RemoteSlice;
  /** Clock used for skew clamping and TTL pruning. Default Date.now(). */
  now?: number;
  /** 'photos' slice: local photos never removed (added on this device and not uploaded yet). */
  protectedLocalPhotoIds?: Iterable<string>;
  /**
   * 'photos' slice: photo ids this device has already seen in the cloud. A local photo missing from
   * the snapshot is only treated as deleted elsewhere if it was seen in the cloud before.
   */
  knownRemotePhotoIds?: Iterable<string>;
  /** Photos deleted on this device whose cloud delete has not gone through yet: kept out of the result. */
  excludePhotoIds?: Iterable<string>;
  /**
   * Default true. Items with no edit stamp on either side (saved before sync-v2) keep the old
   * "cloud wins" rule: the remote copy wins, and an unstamped item only this device has is dropped
   * when the cloud list is not empty (it was deleted with an older app version). Off for JSON import.
   */
  legacyPrefersRemote?: boolean;
  /**
   * The first merge of this device with an account it has not synced with (sign-in on a new device,
   * sign-in after signing out, another account). Like before sync-v2, the cloud copy wins for items
   * both sides have; items only this device has are kept and uploaded. Nothing is deleted from the
   * account (the app drops this device's own deletion markers before such a merge).
   */
  firstSync?: boolean;
}

/**
 * Conflict-free merge for a single calendar day between local and remote devices.
 * - Newer `clientUpdatedAt` wins for scalar tracker values & reflection text fields.
 * - Mood check-ins are unioned by (id || emoId+time) so check-ins logged on phone + laptop never overwrite each other.
 * - Context tags and factors are unioned when both sides have edits.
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

// ---------------------------------------------------------------------------
// Per-item merge (sync-v2 section 4)
// ---------------------------------------------------------------------------

type Item = Record<string, unknown> & { id: string };

function isItem(v: unknown): v is Item {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v) && typeof (v as Item).id === 'string';
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
}

/** A stamp more than a day ahead of this device's clock is pulled back to now + 1 day (clock set wrong). */
export function clampStamp(ts: unknown, now: number): number {
  return Math.min(num(ts), now + DAY_MS);
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Union of two marker maps (clamped, newest per key), without markers past the TTL. */
export function mergeStampMaps(
  a: Record<string, number> | undefined,
  b: Record<string, number> | undefined,
  now: number
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const src of [a || {}, b || {}]) {
    for (const [k, raw] of Object.entries(src)) {
      const v = clampStamp(raw, now);
      if (v <= 0) continue;
      if (!(k in out) || v > out[k]) out[k] = v;
    }
  }
  for (const [k, v] of Object.entries(out)) {
    if (now - v > TOMBSTONE_TTL_MS) delete out[k];
  }
  return out;
}

function dayMap(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

/**
 * Per-day merge of a routine's ticks: the side with the newer completedAt[day] decides that day;
 * equal times (including legacy days with no time on either side) resolve to ticked.
 * A day unticked with a time is kept as false so an older tick elsewhere cannot bring it back.
 */
export function mergeRoutineTicks(
  local: Record<string, unknown>,
  remote: Record<string, unknown>,
  now: number
): { completedDates: Record<string, boolean>; completedAt: Record<string, number> } {
  const lDates = dayMap(local.completedDates);
  const rDates = dayMap(remote.completedDates);
  const lAt = dayMap(local.completedAt);
  const rAt = dayMap(remote.completedAt);
  const days = new Set([...Object.keys(lDates), ...Object.keys(rDates), ...Object.keys(lAt), ...Object.keys(rAt)]);
  const completedDates: Record<string, boolean> = {};
  const completedAt: Record<string, number> = {};
  for (const day of Array.from(days).sort()) {
    const la = clampStamp(lAt[day], now);
    const ra = clampStamp(rAt[day], now);
    const lv = Boolean(lDates[day]);
    const rv = Boolean(rDates[day]);
    const value = la > ra ? lv : ra > la ? rv : lv || rv;
    const at = Math.max(la, ra);
    if (value || at > 0) completedDates[day] = value;
    if (at > 0) completedAt[day] = at;
  }
  return { completedDates, completedAt };
}

/** Picks the winning copy of one item: newer (clamped) updatedAt, ties broken by content so every device agrees. */
function pickWinner(kind: TombstoneKind, l: Item, r: Item, now: number, legacyPrefersRemote: boolean): Item {
  const la = clampStamp(l.updatedAt, now);
  const ra = clampStamp(r.updatedAt, now);
  if (la !== ra) return la > ra ? l : r;
  if (la === 0 && legacyPrefersRemote) return r;
  const c = compareStrings(itemContentKey(kind, l), itemContentKey(kind, r));
  if (c !== 0) return c > 0 ? l : r;
  return l;
}

function maxStamp(list: Item[], now: number): number {
  let m = 0;
  for (const it of list) m = Math.max(m, clampStamp(it.updatedAt, now));
  return m;
}

/**
 * Merges one list (trackers, routines or todos) item by item with deletion markers:
 * one side only = kept; both sides = newer updatedAt wins the whole item (routine ticks merged per day);
 * a marker at or after the winner's updatedAt removes the item, an edit newer than the marker keeps it
 * and clears the marker (decision ฉ). Order follows the side with the newest edit, then the other side's
 * extra items. merge(L, R) and merge(R, L) give the same result.
 */
export function mergeItemLists(
  kind: TombstoneKind,
  localList: unknown[],
  remoteList: unknown[],
  localTombs: Record<string, number> | undefined,
  remoteTombs: Record<string, number> | undefined,
  now: number,
  legacyPrefersRemote: boolean = true,
  firstSync: boolean = false
): { items: Item[]; tombstones: Record<string, number> } {
  const tombstones = mergeStampMaps(localTombs, remoteTombs, now);
  const dedupe = (list: unknown[]) => {
    const map = new Map<string, Item>();
    for (const it of list) if (isItem(it) && !map.has(it.id)) map.set(it.id, it);
    return map;
  };
  const L = dedupe(localList);
  const R = dedupe(remoteList);

  const lMax = maxStamp([...L.values()], now);
  const rMax = maxStamp([...R.values()], now);
  let primaryIsLocal: boolean;
  if (lMax !== rMax) primaryIsLocal = lMax > rMax;
  else if (lMax === 0 && legacyPrefersRemote) primaryIsLocal = false;
  else primaryIsLocal = compareStrings(canonicalJson([...L.keys()]), canonicalJson([...R.keys()])) >= 0;
  const [first, second] = primaryIsLocal ? [L, R] : [R, L];
  const order = [...first.keys(), ...[...second.keys()].filter((id) => !first.has(id))];

  const items: Item[] = [];
  for (const id of order) {
    const l = L.get(id);
    const r = R.get(id);
    // Pre-sync-v2 item only on this device while the cloud has a list: deleted with an older app version
    if (l && !r && !firstSync && legacyPrefersRemote && R.size > 0 && clampStamp(l.updatedAt, now) === 0) continue;
    let winner: Item = l && r ? (firstSync ? r : pickWinner(kind, l, r, now, legacyPrefersRemote)) : (l || r)!;
    const stamp = clampStamp(winner.updatedAt, now);
    if (num(winner.updatedAt) !== stamp) winner = { ...winner, updatedAt: stamp };
    if (kind === 'routines' && l && r) {
      winner = { ...winner, ...mergeRoutineTicks(l, r, now) };
    }
    const tomb = tombstones[id];
    if (tomb !== undefined) {
      if (tomb >= stamp) continue;
      delete tombstones[id];
    }
    items.push(winner);
  }
  return { items, tombstones };
}

/**
 * Rest days (decision ข): for each day, the side that set or cleared it last (restDaysAt) decides;
 * equal times count as a rest day; days with no time on either side (before sync-v2) are unioned.
 */
export function mergeRestDays(
  localDays: string[] | undefined,
  remoteDays: string[] | undefined,
  localAt: Record<string, number> | undefined,
  remoteAt: Record<string, number> | undefined,
  now: number
): { restDays: string[]; restDaysAt: Record<string, number> } {
  const lSet = new Set(localDays || []);
  const rSet = new Set(remoteDays || []);
  const lAt = localAt || {};
  const rAt = remoteAt || {};
  const days = new Set([...lSet, ...rSet, ...Object.keys(lAt), ...Object.keys(rAt)]);
  const restDays: string[] = [];
  for (const day of days) {
    const la = clampStamp(lAt[day], now);
    const ra = clampStamp(rAt[day], now);
    const lIn = lSet.has(day);
    const rIn = rSet.has(day);
    const isRest = la > ra ? lIn : ra > la ? rIn : lIn || rIn;
    if (isRest) restDays.push(day);
  }
  return { restDays: restDays.sort(), restDaysAt: mergeStampMaps(lAt, rAt, now) };
}

// ---------------------------------------------------------------------------
// Whole-payload merge
// ---------------------------------------------------------------------------

function mergeDays(local: LifeOsCloudPayload, remote: LifeOsCloudPayload) {
  const allDates = new Set<string>([
    ...Object.keys(local.logs),
    ...Object.keys(remote.logs),
    ...Object.keys(local.moods),
    ...Object.keys(remote.moods),
    ...Object.keys(local.reflections),
    ...Object.keys(remote.reflections),
  ]);

  const logs: Record<string, Record<string, number>> = {};
  const moods: Record<string, MoodCheckInEntry[]> = {};
  const reflections: Record<string, DailyReflectionEntry> = {};
  const dayUpdatedAt: Record<string, number> = { ...(local.dayUpdatedAt || {}) };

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
    if (Object.keys(merged.logs).length > 0) logs[d] = merged.logs;
    if (merged.moods.length > 0) moods[d] = merged.moods;
    if (
      (merged.reflection.tags && merged.reflection.tags.length > 0) ||
      (merged.reflection.factors && merged.reflection.factors.length > 0) ||
      merged.reflection.win ||
      merged.reflection.gratitude
    ) {
      reflections[d] = merged.reflection;
    }
    if (merged.clientUpdatedAt > 0) dayUpdatedAt[d] = merged.clientUpdatedAt;
  }
  return { logs, moods, reflections, dayUpdatedAt };
}

function unionPhotos(
  local: Record<string, PhotoMemoryEntry[]>,
  remote: Record<string, PhotoMemoryEntry[]>
): Record<string, PhotoMemoryEntry[]> {
  const out: Record<string, PhotoMemoryEntry[]> = {};
  for (const d of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const byId = new Map<string, PhotoMemoryEntry>();
    for (const p of local[d] || []) byId.set(p.id, p);
    for (const p of remote[d] || []) byId.set(p.id, p);
    if (byId.size > 0) out[d] = Array.from(byId.values());
  }
  return out;
}

/**
 * A photos-slice snapshot is the cloud's full photo list: photos missing from it were deleted on another
 * device, except local ones the cloud has never had (protected, or never seen in a cloud snapshot).
 */
function photosFromSnapshot(
  local: Record<string, PhotoMemoryEntry[]>,
  remote: Record<string, PhotoMemoryEntry[]>,
  protectedIds: Set<string>,
  knownRemoteIds: Set<string> | null
): Record<string, PhotoMemoryEntry[]> {
  const remoteIds = new Set<string>();
  for (const list of Object.values(remote)) for (const p of list) remoteIds.add(p.id);
  const out: Record<string, PhotoMemoryEntry[]> = {};
  for (const d of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const byId = new Map<string, PhotoMemoryEntry>();
    for (const p of local[d] || []) {
      if (remoteIds.has(p.id)) continue; // the cloud copy below wins
      const neverUploaded = knownRemoteIds ? !knownRemoteIds.has(p.id) : false;
      if (protectedIds.has(p.id) || neverUploaded) byId.set(p.id, p);
    }
    for (const p of remote[d] || []) byId.set(p.id, p);
    if (byId.size > 0) out[d] = Array.from(byId.values());
  }
  return out;
}

function withoutPhotos(photos: Record<string, PhotoMemoryEntry[]>, exclude: Set<string>) {
  if (exclude.size === 0) return photos;
  const out: Record<string, PhotoMemoryEntry[]> = {};
  for (const [d, list] of Object.entries(photos)) {
    const kept = list.filter((p) => !exclude.has(p.id));
    if (kept.length > 0) out[d] = kept;
  }
  return out;
}

/**
 * Merges this device's state with a cloud payload (sync-v2).
 * - 'root' / 'full': trackers, routines and todos item by item with deletion markers; rest days by toggle time
 * - 'days' / 'root' / 'full': day records with mergeDaySlices
 * - photos: 'full'/'root' union by id; 'photos' follows the cloud snapshot (see photosFromSnapshot); 'days' keeps local
 * Parts outside the slice are kept exactly as they are on this device.
 */
export function mergeCloudPayloads(
  localRaw: Partial<LifeOsCloudPayload>,
  remoteRaw: Partial<LifeOsCloudPayload>,
  options: MergeOptions = {}
): LifeOsCloudPayload {
  const slice = options.slice ?? 'full';
  const now = options.now ?? Date.now();
  const local = sanitizeLifeOsPayload(localRaw, now);
  const remote = sanitizeLifeOsPayload(remoteRaw, now);
  const exclude = new Set(options.excludePhotoIds || []);

  const mergeRoot = slice === 'root' || slice === 'full';
  const days =
    slice === 'photos'
      ? { logs: local.logs, moods: local.moods, reflections: local.reflections, dayUpdatedAt: local.dayUpdatedAt }
      : mergeDays(local, remote);

  let photos: Record<string, PhotoMemoryEntry[]>;
  if (slice === 'photos') {
    const known = options.knownRemotePhotoIds ? new Set(options.knownRemotePhotoIds) : null;
    photos = photosFromSnapshot(local.photos, remote.photos, new Set(options.protectedLocalPhotoIds || []), known);
  } else if (slice === 'days') {
    photos = local.photos;
  } else {
    photos = unionPhotos(local.photos, remote.photos);
  }
  photos = withoutPhotos(photos, exclude);

  let root: Pick<LifeOsCloudPayload, 'trackers' | 'routines' | 'todos' | 'restDays' | 'deleted' | 'sectionPrefs' | 'onboardingDone'>;
  if (mergeRoot) {
    const lDel = local.deleted!;
    const rDel = remote.deleted!;
    const legacy = options.legacyPrefersRemote ?? true;
    const first = Boolean(options.firstSync);
    // First sync: this device's markers never delete anything in the account
    const lTombs = first ? { trackers: {}, routines: {}, todos: {}, restDaysAt: {} } : lDel;
    const trackers = mergeItemLists('trackers', local.trackers, remote.trackers, lTombs.trackers, rDel.trackers, now, legacy, first);
    const routines = mergeItemLists('routines', local.routines, remote.routines, lTombs.routines, rDel.routines, now, legacy, first);
    const todos = mergeItemLists('todos', local.todos, remote.todos, lTombs.todos, rDel.todos, now, legacy, first);
    const rest = mergeRestDays(local.restDays, remote.restDays, lTombs.restDaysAt, rDel.restDaysAt, now);
    const deleted: DeletedTombstones = {
      trackers: trackers.tombstones,
      routines: routines.tombstones,
      todos: todos.tombstones,
      restDaysAt: rest.restDaysAt,
    };
    root = {
      trackers: trackers.items as unknown as LifeOsCloudPayload['trackers'],
      routines: routines.items,
      todos: todos.items,
      restDays: rest.restDays,
      deleted,
      sectionPrefs: { ...(local.sectionPrefs || {}), ...(remote.sectionPrefs || {}) },
      onboardingDone: Boolean(local.onboardingDone || remote.onboardingDone),
    };
  } else {
    root = {
      trackers: local.trackers,
      routines: local.routines,
      todos: local.todos,
      restDays: local.restDays,
      deleted: local.deleted,
      sectionPrefs: local.sectionPrefs,
      onboardingDone: local.onboardingDone,
    };
  }

  return sanitizeLifeOsPayload({ ...root, ...days, photos }, now);
}

// ---------------------------------------------------------------------------
// Push-back decisions (sync-v2 section 5)
// ---------------------------------------------------------------------------

/** Markers and tick times this close to expiry are left out of comparisons, so devices whose clocks
 * differ a little do not keep re-sending a marker one of them has already dropped. */
const COMPARE_MARGIN_MS = 2 * DAY_MS;

function freshStamps(map: Record<string, number> | undefined, now: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(map || {})) {
    if (now - v <= TOMBSTONE_TTL_MS - COMPARE_MARGIN_MS) out[k] = v;
  }
  return out;
}

function comparableItems(list: unknown[], todayKey: string): unknown[] {
  const ticksFrom = addDaysISO(todayKey, -(ROUTINE_HISTORY_DAYS - 2));
  const timesFrom = addDaysISO(todayKey, -(ROUTINE_TICK_TIME_DAYS - 2));
  return list
    .filter(isItem)
    .map((it) => {
      if (!('completedDates' in it) && !('completedAt' in it)) return it;
      const cd: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(dayMap(it.completedDates))) if (k >= ticksFrom && (v || k >= timesFrom)) cd[k] = v;
      const ca: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(dayMap(it.completedAt))) if (k >= timesFrom) ca[k] = v;
      return { ...it, completedDates: cd, completedAt: ca };
    })
    .sort((a, b) => compareStrings(a.id, b.id));
}

/**
 * Canonical form of the root data (lists sorted by id, keys sorted at every level, entries about to
 * expire left out). Two payloads with the same fingerprint need no root write between them.
 */
export function rootFingerprint(payload: Partial<LifeOsCloudPayload>, now: number = Date.now()): string {
  const p = sanitizeLifeOsPayload(payload, now);
  const todayKey = formatDateISO(new Date(now));
  const del = p.deleted!;
  return canonicalJson({
    trackers: comparableItems(p.trackers, todayKey),
    routines: comparableItems(p.routines, todayKey),
    todos: comparableItems(p.todos, todayKey),
    restDays: [...(p.restDays || [])].sort(),
    deleted: {
      trackers: freshStamps(del.trackers, now),
      routines: freshStamps(del.routines, now),
      todos: freshStamps(del.todos, now),
      restDaysAt: freshStamps(del.restDaysAt, now),
    },
    sectionPrefs: p.sectionPrefs || {},
    onboardingDone: Boolean(p.onboardingDone),
  });
}

/**
 * What the merged result has that the cloud payload does not: root changes, day records that differ,
 * and photos the cloud lacks or holds differently. Used after a full pull to send only what is needed.
 */
export function diffAgainstRemote(
  merged: Partial<LifeOsCloudPayload>,
  remote: Partial<LifeOsCloudPayload>,
  now: number = Date.now()
): { rootChanged: boolean; dirtyDates: string[]; changedPhotos: { dateKey: string; photo: PhotoMemoryEntry }[] } {
  const m = sanitizeLifeOsPayload(merged, now);
  const r = sanitizeLifeOsPayload(remote, now);
  const rootChanged = rootFingerprint(m, now) !== rootFingerprint(r, now);

  const dirtyDates: string[] = [];
  const dates = new Set([...Object.keys(m.logs), ...Object.keys(m.moods), ...Object.keys(m.reflections)]);
  for (const d of Array.from(dates).sort()) {
    const mine = canonicalJson({ l: m.logs[d] || {}, m: m.moods[d] || [], r: m.reflections[d] || {} });
    const theirs = canonicalJson({ l: r.logs[d] || {}, m: r.moods[d] || [], r: r.reflections[d] || {} });
    if (mine !== theirs) dirtyDates.push(d);
  }

  const remoteById = new Map<string, string>();
  for (const list of Object.values(r.photos)) for (const p of list) remoteById.set(p.id, canonicalJson(p));
  const changedPhotos: { dateKey: string; photo: PhotoMemoryEntry }[] = [];
  for (const [dateKey, list] of Object.entries(m.photos)) {
    for (const photo of list) {
      if (remoteById.get(photo.id) !== canonicalJson(photo)) changedPhotos.push({ dateKey, photo });
    }
  }
  return { rootChanged, dirtyDates, changedPhotos };
}

// ---------------------------------------------------------------------------
// JSON backup import (decision ง: merge, never wipe)
// ---------------------------------------------------------------------------

function maxStampIn(payload: LifeOsCloudPayload): number {
  let m = 0;
  const see = (v: unknown) => {
    m = Math.max(m, num(v));
  };
  for (const list of [payload.trackers, payload.routines, payload.todos] as unknown[][]) {
    for (const it of list) {
      if (!isItem(it)) continue;
      see(it.updatedAt);
      for (const v of Object.values(dayMap(it.completedAt))) see(v);
    }
  }
  const del = payload.deleted!;
  for (const map of [del.trackers, del.routines, del.todos, del.restDaysAt]) for (const v of Object.values(map)) see(v);
  for (const v of Object.values(payload.dayUpdatedAt || {})) see(v);
  return m;
}

/**
 * Merges a JSON backup into the current data (decision ง, Fix-3). Everything in the backup is stamped
 * newer than anything on this device, so it wins on the same id and over older deletion markers, while
 * items, days and photos created after the backup are kept. Nothing missing from the backup is deleted.
 */
export function mergeBackupIntoState(
  current: Partial<LifeOsCloudPayload>,
  backup: Partial<LifeOsCloudPayload>,
  now: number = Date.now()
): LifeOsCloudPayload {
  const cur = sanitizeLifeOsPayload(current, now);
  const raw = sanitizeLifeOsPayload(backup, now);
  // Keep the stamp within the clamp window so merge does not pull it back below the markers it must beat
  const importTs = Math.min(Math.max(now, maxStampIn(cur) + 1), now + DAY_MS);

  const stampList = (list: unknown[], routines: boolean) =>
    list.filter(isItem).map((it) => {
      const out: Item = { ...it, updatedAt: importTs };
      if (routines) {
        const completedAt: Record<string, number> = {};
        // Every day the backup has an answer for (ticked or unticked) is decided by the backup
        for (const day of Object.keys(dayMap(it.completedDates))) completedAt[day] = importTs;
        out.completedAt = completedAt;
      }
      return out;
    });
  const restDaysAt: Record<string, number> = {};
  for (const day of raw.restDays || []) restDaysAt[day] = importTs;
  const dayUpdatedAt: Record<string, number> = {};
  for (const d of new Set([...Object.keys(raw.logs), ...Object.keys(raw.moods), ...Object.keys(raw.reflections)])) {
    dayUpdatedAt[d] = importTs;
  }

  const stamped: Partial<LifeOsCloudPayload> = {
    ...raw,
    trackers: stampList(raw.trackers, false) as unknown as LifeOsCloudPayload['trackers'],
    routines: stampList(raw.routines, true),
    todos: stampList(raw.todos, false),
    dayUpdatedAt,
    // The backup's own markers are ignored: importing never deletes anything
    deleted: { trackers: {}, routines: {}, todos: {}, restDaysAt },
  };
  return mergeCloudPayloads(cur, stamped, { slice: 'full', now, legacyPrefersRemote: false });
}
