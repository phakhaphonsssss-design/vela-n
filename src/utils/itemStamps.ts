// sync-v2 (docs/specs/sync-v2.md section 3.2): per-item edit stamps and deletion markers, worked out in
// one place by comparing the state being saved with the last saved state (the baseline).
// Pure: no DOM, no storage, no cloud. app.ts keeps the baseline and calls stampChanges() in saveState().
import {
  normalizeTombstones,
  type DeletedTombstones,
  type TombstoneKind,
} from './lifeMetrics';

export const ITEM_KINDS: readonly TombstoneKind[] = ['trackers', 'routines', 'todos'];

type Item = Record<string, unknown> & { id: string };

function isItem(v: unknown): v is Item {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v) && typeof (v as Item).id === 'string';
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
}

/**
 * Edit time for a change made on top of a version stamped `prev`: never earlier than prev + 1,
 * so an edit always beats the version it was made from even when this device's clock is behind.
 */
export function nextStamp(now: number, prev: number = 0): number {
  return Math.max(now, num(prev) + 1);
}

/** JSON with object keys sorted at every level (arrays keep their order). Equal data gives equal strings. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v === undefined) continue;
      out[k] = sortKeysDeep(v);
    }
    return out;
  }
  return value;
}

/** An item's content for change detection: everything except its stamps (and a routine's per-day ticks). */
export function itemContentKey(kind: TombstoneKind, item: Record<string, unknown>): string {
  const rest: Record<string, unknown> = { ...item };
  delete rest.updatedAt;
  if (kind === 'routines') {
    delete rest.completedDates;
    delete rest.completedAt;
  }
  return canonicalJson(rest);
}

interface BaselineEntry {
  content: string;
  updatedAt: number;
  /** routines only: days ticked (true) when the baseline was taken */
  ticks?: Record<string, true>;
  completedAt?: Record<string, number>;
}

export interface StampBaseline {
  trackers: Map<string, BaselineEntry>;
  routines: Map<string, BaselineEntry>;
  todos: Map<string, BaselineEntry>;
  restDays: Set<string>;
  deleted: DeletedTombstones;
}

export interface StampableState {
  trackers?: unknown[];
  routines?: unknown[];
  todos?: unknown[];
  restDays?: string[];
  deleted?: Partial<DeletedTombstones>;
}

function stampMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (num(v) > 0) out[k] = v as number;
  }
  return out;
}

function copyTombstones(raw: Partial<DeletedTombstones> | undefined): DeletedTombstones {
  return {
    trackers: stampMap(raw?.trackers),
    routines: stampMap(raw?.routines),
    todos: stampMap(raw?.todos),
    restDaysAt: stampMap(raw?.restDaysAt),
  };
}

/** Union of two marker maps, newest time per key. */
function unionStamps(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (!(k in out) || v > out[k]) out[k] = v;
  }
  return out;
}

function truthyDays(raw: unknown): Record<string, true> {
  const out: Record<string, true> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v) out[k] = true;
  }
  return out;
}

/**
 * Snapshot of what was last saved. Take it from the state loaded at startup (never from an empty
 * state), and again after every save and every merge of cloud data.
 */
export function buildBaseline(state: StampableState): StampBaseline {
  const baseline: StampBaseline = {
    trackers: new Map(),
    routines: new Map(),
    todos: new Map(),
    restDays: new Set(Array.isArray(state.restDays) ? state.restDays : []),
    deleted: copyTombstones(state.deleted),
  };
  for (const kind of ITEM_KINDS) {
    const list = Array.isArray(state[kind]) ? (state[kind] as unknown[]) : [];
    for (const item of list) {
      if (!isItem(item)) continue;
      const entry: BaselineEntry = { content: itemContentKey(kind, item), updatedAt: num(item.updatedAt) };
      if (kind === 'routines') {
        entry.ticks = truthyDays(item.completedDates);
        entry.completedAt = stampMap(item.completedAt);
      }
      baseline[kind].set(item.id, entry);
    }
  }
  return baseline;
}

export interface StampResult {
  trackers: unknown[];
  routines: unknown[];
  todos: unknown[];
  restDays: string[];
  deleted: DeletedTombstones;
  /** true when any stamp or marker was added (the lists or deleted differ from the input) */
  changed: boolean;
}

/**
 * Compares `state` with `baseline` and returns the lists with fresh stamps where something changed:
 * - new or edited item: updatedAt = nextStamp(now, previous stamp)
 * - item gone from its list: deletion marker deleted.<kind>[id]
 * - item back in its list while marked deleted (undo): stamped newer than the marker, marker removed
 * - routine day ticked or unticked: completedAt[day] stamped; an untick is kept as completedDates[day] = false
 * - rest day set or cleared: deleted.restDaysAt[day] stamped
 * Markers start from baseline.deleted plus state.deleted, so replacing the whole state (clear all, undo,
 * import) never drops a marker made earlier. Unchanged items keep their object identity. Inputs are not mutated.
 */
export function stampChanges(state: StampableState, baseline: StampBaseline, now: number): StampResult {
  const current = copyTombstones(state.deleted);
  const deleted: DeletedTombstones = {
    trackers: unionStamps(baseline.deleted.trackers, current.trackers),
    routines: unionStamps(baseline.deleted.routines, current.routines),
    todos: unionStamps(baseline.deleted.todos, current.todos),
    restDaysAt: unionStamps(baseline.deleted.restDaysAt, current.restDaysAt),
  };
  let changed = false;
  const lists: Record<TombstoneKind, unknown[]> = { trackers: [], routines: [], todos: [] };

  for (const kind of ITEM_KINDS) {
    const list = Array.isArray(state[kind]) ? (state[kind] as unknown[]) : [];
    const seen = new Set<string>();
    const marks = deleted[kind];
    lists[kind] = list.map((item) => {
      if (!isItem(item)) return item;
      seen.add(item.id);
      const entry = baseline[kind].get(item.id);
      const tomb = marks[item.id];
      let out: Item = item;

      if (!entry || entry.content !== itemContentKey(kind, item) || tomb !== undefined) {
        const prev = Math.max(entry?.updatedAt ?? 0, num(item.updatedAt), tomb ?? 0);
        out = { ...out, updatedAt: nextStamp(now, prev) };
        delete marks[item.id];
      } else if (num(item.updatedAt) < entry.updatedAt) {
        // Unchanged, but an edit path rebuilt the item without its stamp: keep the saved one
        out = { ...out, updatedAt: entry.updatedAt };
      }

      if (kind === 'routines') {
        const before = entry?.ticks ?? {};
        const dates =
          item.completedDates && typeof item.completedDates === 'object' && !Array.isArray(item.completedDates)
            ? (item.completedDates as Record<string, unknown>)
            : {};
        const itemAt = stampMap(item.completedAt);
        let newDates: Record<string, unknown> | null = null;
        let newAt: Record<string, number> | null = null;
        // Tick times the item lost without its tick changing (rebuilt by an edit path) come back from the baseline
        for (const [day, at] of Object.entries(entry?.completedAt ?? {})) {
          if (Boolean(before[day]) !== Boolean(dates[day])) continue;
          if ((itemAt[day] ?? 0) >= at) continue;
          newAt ??= { ...itemAt };
          newAt[day] = at;
        }
        for (const day of new Set([...Object.keys(before), ...Object.keys(dates)])) {
          const was = Boolean(before[day]);
          const is = Boolean(dates[day]);
          if (was === is) continue;
          newDates ??= { ...dates };
          newAt ??= { ...itemAt };
          newAt[day] = nextStamp(now, Math.max(entry?.completedAt?.[day] ?? 0, itemAt[day] ?? 0));
          if (!is) newDates[day] = false;
        }
        if (newDates || newAt) {
          out = { ...out, completedDates: newDates ?? dates, completedAt: newAt ?? itemAt };
        }
      }

      if (out !== item) changed = true;
      return out;
    });

    for (const [id, entry] of baseline[kind]) {
      if (seen.has(id)) continue;
      marks[id] = nextStamp(now, Math.max(entry.updatedAt, marks[id] ?? 0));
      changed = true;
    }
  }

  const restDays = Array.isArray(state.restDays) ? state.restDays : [];
  const nowSet = new Set(restDays);
  for (const day of new Set([...baseline.restDays, ...nowSet])) {
    if (baseline.restDays.has(day) === nowSet.has(day)) continue;
    deleted.restDaysAt[day] = nextStamp(now, deleted.restDaysAt[day] ?? 0);
    changed = true;
  }

  const normalized = normalizeTombstones(deleted, now);
  if (canonicalJson(normalized) !== canonicalJson(normalizeTombstones(current, now))) changed = true;

  return { ...lists, restDays, deleted: normalized, changed };
}
