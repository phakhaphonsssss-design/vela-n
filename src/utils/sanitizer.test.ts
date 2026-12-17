import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysISO,
  DAY_MS,
  normalizeTombstones,
  sanitizeLifeOsPayload,
  TOMBSTONE_LIMITS,
} from './lifeMetrics';
import { compressToLimit, fitWithin, PHOTO_COMPRESSION_STEPS, PHOTO_TARGET_DATA_URL_LENGTH } from './photoCompression';

const NOW = Date.UTC(2026, 11, 16, 5, 0, 0); // 2026-12-16 (local date may vary by tz; tests use addDaysISO relative keys)
const TODAY = (() => {
  const d = new Date(NOW);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();

test('row 13: sanitize keeps updatedAt and unknown fields on trackers, routines and todos', () => {
  const out = sanitizeLifeOsPayload(
    {
      trackers: [{ id: 'water', name: 'น้ำ', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'cyan', updatedAt: 20, futureField: { a: 1 } }],
      routines: [{ id: 'r1', title: 'วิ่ง', updatedAt: 30, futureField: 'x' }],
      todos: [{ id: 't1', title: 'อ่าน', updatedAt: 40, futureField: [1, 2] }],
    } as never,
    NOW
  );
  assert.equal(out.trackers[0].updatedAt, 20);
  assert.deepEqual(out.trackers[0].futureField, { a: 1 });
  assert.equal(out.trackers[0].weeklyGoal, 7); // known fields still bounded
  assert.deepEqual(out.routines[0], { id: 'r1', title: 'วิ่ง', updatedAt: 30, futureField: 'x' });
  assert.deepEqual(out.todos[0], { id: 't1', title: 'อ่าน', updatedAt: 40, futureField: [1, 2] });
});

test('sanitize drops an invalid updatedAt instead of keeping garbage', () => {
  const out = sanitizeLifeOsPayload({ todos: [{ id: 't1', updatedAt: 'yesterday' }, { id: 't2', updatedAt: -5 }] } as never, NOW);
  assert.equal('updatedAt' in (out.todos[0] as object), false);
  assert.equal('updatedAt' in (out.todos[1] as object), false);
});

test('sanitize does not mutate the input items', () => {
  const routine = { id: 'r1', completedDates: { '2020-01-01': true }, updatedAt: 5 };
  sanitizeLifeOsPayload({ routines: [routine] } as never, NOW);
  assert.deepEqual(routine.completedDates, { '2020-01-01': true });
});

test('routine history: ticks kept 400 days, tick times and unticked days kept 90 days', () => {
  const old = addDaysISO(TODAY, -401);
  const edge = addDaysISO(TODAY, -400);
  const mid = addDaysISO(TODAY, -120);
  const recent = addDaysISO(TODAY, -3);
  const out = sanitizeLifeOsPayload(
    {
      routines: [
        {
          id: 'r1',
          completedDates: { [old]: true, [edge]: true, [mid]: false, [recent]: false },
          completedAt: { [old]: 1, [edge]: 2, [mid]: 3, [recent]: 4 },
        },
      ],
    } as never,
    NOW
  );
  const r = out.routines[0] as { completedDates: Record<string, boolean>; completedAt: Record<string, number> };
  assert.deepEqual(r.completedDates, { [edge]: true, [recent]: false });
  assert.deepEqual(r.completedAt, { [recent]: 4 });
});

test('row 19: 499 todos with 50 tombstones keeps every live todo', () => {
  const todos = Array.from({ length: 499 }, (_, i) => ({ id: `t${i}`, title: `งาน ${i}`, updatedAt: 10 }));
  const deletedTodos: Record<string, number> = {};
  for (let i = 0; i < 50; i++) deletedTodos[`gone${i}`] = NOW - 1000;
  const out = sanitizeLifeOsPayload({ todos, deleted: { trackers: {}, routines: {}, todos: deletedTodos, restDaysAt: {} } } as never, NOW);
  assert.equal(out.todos.length, 499);
  assert.equal(Object.keys(out.deleted!.todos).length, 50);
});

test('tombstones: defaults, bad keys and values, TTL and newest-first caps', () => {
  assert.deepEqual(normalizeTombstones(undefined, NOW), { trackers: {}, routines: {}, todos: {}, restDaysAt: {} });
  const t = normalizeTombstones(
    {
      trackers: { ok: NOW - 10, 'bad id!': NOW, neg: -1, str: 'x', expired: NOW - 91 * DAY_MS },
      restDaysAt: { '2026-12-01': NOW, notadate: NOW },
      extra: { a: 1 },
    },
    NOW
  );
  assert.deepEqual(t.trackers, { ok: NOW - 10 });
  assert.deepEqual(t.restDaysAt, { '2026-12-01': NOW });
  assert.equal('extra' in t, false);

  const many: Record<string, number> = {};
  for (let i = 0; i < TOMBSTONE_LIMITS.trackers + 5; i++) many[`k${i}`] = NOW - (TOMBSTONE_LIMITS.trackers + 5 - i);
  const capped = normalizeTombstones({ trackers: many }, NOW);
  assert.equal(Object.keys(capped.trackers).length, TOMBSTONE_LIMITS.trackers);
  assert.equal('k0' in capped.trackers, false); // oldest dropped
  assert.equal(`k${TOMBSTONE_LIMITS.trackers + 4}` in capped.trackers, true); // newest kept
});

test('row 27: heaviest root payload stays under 300 KB', () => {
  const todos = Array.from({ length: 200 }, (_, i) => ({
    id: `todo_${i}_abcdef`,
    title: `งานที่ต้องทำหมายเลข ${i} พร้อมคำอธิบายสั้นๆ`,
    category: 'focus',
    priority: 'medium',
    dueDate: '2026-12-20',
    completed: i % 3 === 0,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: NOW,
  }));
  const routines = Array.from({ length: 20 }, (_, i) => {
    const completedDates: Record<string, boolean> = {};
    const completedAt: Record<string, number> = {};
    for (let d = 0; d < 410; d++) {
      const key = addDaysISO(TODAY, -d);
      completedDates[key] = d % 5 !== 0;
      completedAt[key] = NOW - d * DAY_MS;
    }
    return { id: `routine_${i}`, title: `กิจวัตร ${i}`, category: 'core', frequency: 'daily', time: '07:00', completedDates, completedAt, updatedAt: NOW };
  });
  const trackers = Array.from({ length: 60 }, (_, i) => ({ id: `tracker_${i}`, name: `ตัวติดตาม ${i}`, icon: '✨', unit: 'ครั้ง', target: 5, step: 1, color: 'emerald', weeklyGoal: 7, updatedAt: NOW }));
  const tomb: Record<string, number> = {};
  for (let i = 0; i < 300; i++) tomb[`deleted_item_${i}`] = NOW - i * 1000;
  const out = sanitizeLifeOsPayload({ todos, routines, trackers, deleted: { trackers: {}, routines: {}, todos: tomb, restDaysAt: {} } } as never, NOW);
  const r0 = out.routines[0] as { completedDates: Record<string, boolean>; completedAt: Record<string, number> };
  assert.ok(Object.keys(r0.completedDates).length <= 401); // today + 400 days back at most
  assert.equal(Object.keys(r0.completedAt).length, 91); // tick times: today + 90 days back
  const root = {
    trackers: out.trackers,
    routines: out.routines,
    todos: out.todos,
    restDays: out.restDays,
    sectionPrefs: out.sectionPrefs,
    deleted: out.deleted,
  };
  const bytes = Buffer.byteLength(JSON.stringify(root), 'utf8');
  assert.ok(bytes < 300_000, `root payload is ${bytes} bytes`);
});

test('row 28: compression steps down until the data URL fits 245,000 characters', () => {
  const tried: string[] = [];
  // Fake encoder: size shrinks with quality and area, a detailed photo too big at the first steps
  const encode = (maxDim: number, quality: number) => {
    tried.push(`${maxDim}@${quality}`);
    const len = Math.round(maxDim * maxDim * quality * 0.5);
    return 'x'.repeat(len);
  };
  const out = compressToLimit(encode);
  assert.ok(out !== null && out.length <= PHOTO_TARGET_DATA_URL_LENGTH);
  assert.equal(tried[0], '960@0.76');
  assert.ok(tried.length > 1, 'should retry with smaller settings');
});

test('compression returns null when even the last step is too big, and the ladder ends at 480 @ 0.42', () => {
  assert.equal(compressToLimit(() => 'x'.repeat(PHOTO_TARGET_DATA_URL_LENGTH + 1)), null);
  assert.deepEqual(PHOTO_COMPRESSION_STEPS[PHOTO_COMPRESSION_STEPS.length - 1], { maxDim: 480, quality: 0.42 });
  assert.equal(compressToLimit(() => 'small'), 'small');
});

test('fitWithin keeps aspect ratio and never upscales', () => {
  assert.deepEqual(fitWithin(4000, 3000, 960), { w: 960, h: 720 });
  assert.deepEqual(fitWithin(3000, 4000, 960), { w: 720, h: 960 });
  assert.deepEqual(fitWithin(500, 400, 960), { w: 500, h: 400 });
});
