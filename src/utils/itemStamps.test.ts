import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBaseline, canonicalJson, nextStamp, stampChanges, type StampableState } from './itemStamps';

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;

function stateWith(partial: Partial<StampableState>): StampableState {
  return {
    trackers: [],
    routines: [],
    todos: [],
    restDays: [],
    deleted: { trackers: {}, routines: {}, todos: {}, restDaysAt: {} },
    ...partial,
  };
}

/** What app.ts saveState() does: stamp, adopt, then take a new baseline. */
function save(state: StampableState, baseline: ReturnType<typeof buildBaseline>, now: number) {
  const r = stampChanges(state, baseline, now);
  const next = { ...state, trackers: r.trackers, routines: r.routines, todos: r.todos, restDays: r.restDays, deleted: r.deleted };
  return { state: next, baseline: buildBaseline(next), result: r };
}

test('nextStamp never goes back and always beats the version it edits', () => {
  assert.equal(nextStamp(100, 5), 100);
  assert.equal(nextStamp(100, 500), 501);
  assert.equal(nextStamp(100), 100);
});

test('canonicalJson ignores key order', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: [3, { f: 1, e: 2 }] } }), canonicalJson({ a: { c: [3, { e: 2, f: 1 }], d: 2 }, b: 1 }));
});

test('row 22: first save after a reload stamps nothing', () => {
  const loaded = stateWith({
    trackers: [{ id: 'water', name: 'น้ำ', updatedAt: 10 }, { id: 'old', name: 'ไม่มีเวลา' }],
    routines: [{ id: 'r1', title: 'วิ่ง', completedDates: { '2026-12-01': true } }],
    todos: [{ id: 't1', title: 'อ่าน', updatedAt: 20 }],
    restDays: ['2026-12-02'],
  });
  const r = stampChanges(loaded, buildBaseline(loaded), NOW);
  assert.equal(r.changed, false);
  assert.equal(r.trackers[0], loaded.trackers![0]); // same object
  assert.equal((r.trackers[1] as { updatedAt?: number }).updatedAt, undefined);
  assert.deepEqual(r.deleted.restDaysAt, {});
});

test('row 21: data received from the cloud is not re-stamped on the next save', () => {
  const merged = stateWith({ todos: [{ id: 'fromR', title: 'จากอีกเครื่อง', updatedAt: 50 }] });
  const baseline = buildBaseline(merged); // app rebuilds the baseline after applying remote data
  const r = stampChanges(merged, baseline, NOW);
  assert.equal(r.changed, false);
  assert.equal((r.todos[0] as { updatedAt: number }).updatedAt, 50);
});

test('new and edited items get a stamp; untouched items keep theirs', () => {
  const s0 = stateWith({ todos: [{ id: 'a', title: 'A', updatedAt: 10 }, { id: 'b', title: 'B', updatedAt: 10 }] });
  const b0 = buildBaseline(s0);
  const s1 = stateWith({ todos: [{ id: 'a', title: 'A แก้แล้ว', updatedAt: 10 }, { id: 'b', title: 'B', updatedAt: 10 }, { id: 'c', title: 'C' }] });
  const r = stampChanges(s1, b0, NOW);
  assert.equal(r.changed, true);
  assert.equal((r.todos[0] as { updatedAt: number }).updatedAt, NOW);
  assert.equal((r.todos[1] as { updatedAt: number }).updatedAt, 10);
  assert.equal((r.todos[2] as { updatedAt: number }).updatedAt, NOW);
  assert.equal((s1.todos![0] as { updatedAt: number }).updatedAt, 10, 'input not mutated');
});

test('row 9: a device whose clock is 1 hour behind still wins with the edit it made on top of R', () => {
  const R = NOW;
  const s0 = stateWith({ todos: [{ id: 'x', title: 'จาก R', updatedAt: R }] });
  const b0 = buildBaseline(s0);
  const s1 = stateWith({ todos: [{ id: 'x', title: 'L แก้ต่อ', updatedAt: R }] });
  const r = stampChanges(s1, b0, R - HOUR);
  assert.equal((r.todos[0] as { updatedAt: number }).updatedAt, R + 1);
});

test('deleting an item leaves a marker newer than its last stamp', () => {
  const s0 = stateWith({ trackers: [{ id: 'x', name: 'X', updatedAt: 40 }] });
  const r = stampChanges(stateWith({ trackers: [] }), buildBaseline(s0), NOW);
  assert.equal(r.changed, true);
  assert.equal(r.deleted.trackers.x, NOW);
  assert.equal(r.trackers.length, 0);
});

test('row 7: undo of a delete through the real snapshot path brings the item back newer than the marker', () => {
  let s = stateWith({ todos: [{ id: 'x', title: 'X', updatedAt: 10 }, { id: 'y', title: 'Y', updatedAt: 10 }] });
  let b = buildBaseline(s);
  const snapshot = JSON.stringify(s); // saveUndoSnapshot()
  ({ state: s, baseline: b } = save({ ...s, todos: s.todos!.filter((t) => (t as { id: string }).id !== 'x') }, b, NOW));
  assert.equal(s.deleted!.todos!.x, NOW);
  // restoreUndoSnapshot(): the whole state is replaced by the snapshot (whose deleted has no marker for x)
  const restored = JSON.parse(snapshot) as StampableState;
  const after = save(restored, b, NOW + 5);
  const x = after.state.todos!.find((t) => (t as { id: string }).id === 'x') as { updatedAt: number };
  assert.ok(x.updatedAt > NOW, 'restored item is newer than the deletion');
  assert.equal(after.state.deleted!.todos!.x, undefined, 'marker removed');
});

test('replacing the whole state (clear all) keeps earlier markers and marks every removed item', () => {
  const s0 = stateWith({
    todos: [{ id: 'live', title: 'L', updatedAt: 10 }],
    deleted: { trackers: {}, routines: {}, todos: { gone: NOW - 1000 }, restDaysAt: {} },
  });
  const cleared = stateWith({ todos: [], deleted: { trackers: {}, routines: {}, todos: {}, restDaysAt: {} } });
  const r = stampChanges(cleared, buildBaseline(s0), NOW);
  assert.equal(r.deleted.todos.gone, NOW - 1000);
  assert.equal(r.deleted.todos.live, NOW);
});

test('routine ticks: tick and untick stamp completedAt per day without touching updatedAt', () => {
  const s0 = stateWith({ routines: [{ id: 'r1', title: 'วิ่ง', updatedAt: 10, completedDates: { d1: true } }] });
  const b0 = buildBaseline(s0);
  const s1 = stateWith({ routines: [{ id: 'r1', title: 'วิ่ง', updatedAt: 10, completedDates: { d1: false, d2: true } }] });
  const r = stampChanges(s1, b0, NOW);
  const rt = r.routines[0] as { updatedAt: number; completedDates: Record<string, boolean>; completedAt: Record<string, number> };
  assert.equal(rt.updatedAt, 10);
  assert.deepEqual(rt.completedDates, { d1: false, d2: true });
  assert.deepEqual(rt.completedAt, { d1: NOW, d2: NOW });
});

test('routine untick by removing the key is stored as false', () => {
  const s0 = stateWith({ routines: [{ id: 'r1', completedDates: { d1: true }, completedAt: { d1: NOW + 50 } }] });
  const r = stampChanges(stateWith({ routines: [{ id: 'r1', completedDates: {} }] }), buildBaseline(s0), NOW);
  const rt = r.routines[0] as { completedDates: Record<string, boolean>; completedAt: Record<string, number> };
  assert.equal(rt.completedDates.d1, false);
  assert.equal(rt.completedAt.d1, NOW + 51);
});

test('rest days: setting and clearing a day stamps restDaysAt', () => {
  const s0 = stateWith({ restDays: ['2026-12-01'] });
  const r = stampChanges(stateWith({ restDays: ['2026-12-02'] }), buildBaseline(s0), NOW);
  assert.deepEqual(r.deleted.restDaysAt, { '2026-12-01': NOW, '2026-12-02': NOW });
  assert.equal(r.changed, true);
});

test('non-object items and items without an id pass through untouched', () => {
  const s0 = stateWith({ todos: ['odd', { title: 'no id' }] as unknown[] });
  const r = stampChanges(s0, buildBaseline(s0), NOW);
  assert.deepEqual(r.todos, ['odd', { title: 'no id' }]);
  assert.equal(r.changed, false);
});

test('an unchanged item rebuilt without its stamp keeps the saved stamp (and routine tick times)', () => {
  const s0 = stateWith({
    todos: [{ id: 't', title: 'T', updatedAt: 70 }],
    routines: [{ id: 'r', title: 'R', updatedAt: 80, completedDates: { d1: true, d2: false }, completedAt: { d1: 50, d2: 60 } }],
  });
  const rebuilt = stateWith({
    todos: [{ id: 't', title: 'T' }],
    routines: [{ id: 'r', title: 'R', completedDates: { d1: true, d2: false } }],
  });
  const r = stampChanges(rebuilt, buildBaseline(s0), NOW);
  assert.equal((r.todos[0] as { updatedAt: number }).updatedAt, 70);
  const rt = r.routines[0] as { updatedAt: number; completedAt: Record<string, number> };
  assert.equal(rt.updatedAt, 80);
  assert.deepEqual(rt.completedAt, { d1: 50, d2: 60 });
});
