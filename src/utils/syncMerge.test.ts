import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCloudPayloads, mergeDaySlices } from './syncMerge';

test('mergeDaySlices keeps newer scalar tracker values while unioning moods and tags across devices', () => {
  const phone = {
    logs: { water: 4, sleep: 7 },
    moods: [{ id: 'm_phone', emoId: 'calm', time: '08:00', note: 'Morning' }],
    reflection: { tags: ['sunlight'], win: 'Walked', gratitude: '' },
    clientUpdatedAt: 1000,
  };
  const laptop = {
    logs: { water: 7, focus: 60 },
    moods: [{ id: 'm_laptop', emoId: 'focused', time: '14:00', note: 'Deep work' }],
    reflection: { tags: ['clean_food'], win: 'Finished spec', gratitude: 'Team' },
    clientUpdatedAt: 2000,
  };

  const merged = mergeDaySlices(phone, laptop);
  assert.equal(merged.logs.water, 7); // newer laptop wins
  assert.equal(merged.logs.sleep, 7); // phone-only field preserved
  assert.equal(merged.logs.focus, 60); // laptop-only field preserved
  assert.equal(merged.moods.length, 2); // both moods preserved
  assert.deepEqual(merged.reflection.tags?.sort(), ['clean_food', 'sunlight']);
  assert.equal(merged.reflection.win, 'Finished spec');
  assert.equal(merged.reflection.gratitude, 'Team');
});

test('mergeCloudPayloads preserves edits to different dates across phone and laptop without overwriting', () => {
  const localPhone = {
    trackers: [{ id: 'water', name: 'น้ำ', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'sky', weeklyGoal: 7 }],
    logs: { '2026-12-01': { water: 8 } },
    moods: { '2026-12-01': [{ id: 'm1', emoId: 'happy', time: '09:00' }] },
    reflections: {},
    photos: {
      '2026-12-01': [{ id: 'p_phone', caption: 'Coffee', time: '09:00', dataUrl: 'data:image/jpeg;base64,AAA' }],
    },
    routines: [],
    todos: [],
    restDays: ['2026-11-29'],
    dayUpdatedAt: { '2026-12-01': 2000 },
  };

  const remoteLaptop = {
    trackers: [{ id: 'water', name: 'น้ำ', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'sky', weeklyGoal: 7 }],
    logs: { '2026-11-30': { water: 6 } },
    moods: {},
    reflections: { '2026-11-30': { tags: ['nature'], win: 'Good day', gratitude: '' } },
    photos: {
      '2026-12-01': [{ id: 'p_laptop', caption: 'Desk', time: '14:00', dataUrl: 'data:image/jpeg;base64,BBB' }],
    },
    routines: [],
    todos: [],
    restDays: ['2026-11-28'],
    dayUpdatedAt: { '2026-11-30': 1500 },
  };

  const merged = mergeCloudPayloads(localPhone, remoteLaptop);
  assert.equal(merged.logs['2026-12-01']?.water, 8);
  assert.equal(merged.logs['2026-11-30']?.water, 6);
  assert.equal(merged.photos['2026-12-01']?.length, 2);
  assert.deepEqual(merged.restDays, ['2026-11-28', '2026-11-29']);
});

// ---------------------------------------------------------------------------
// sync-v2 case table (docs/specs/sync-v2.md section 10)
// ---------------------------------------------------------------------------
import {
  diffAgainstRemote,
  mergeBackupIntoState,
  mergeItemLists,
  mergeRestDays,
  mergeRoutineTicks,
  rootFingerprint,
} from './syncMerge';
import { buildBaseline, stampChanges } from './itemStamps';
import { DAY_MS } from './lifeMetrics';

const NOW = 1_800_000_000_000;
const noTombs = () => ({ trackers: {}, routines: {}, todos: {}, restDaysAt: {} });
const todo = (id: string, title: string, updatedAt?: number, extra: Record<string, unknown> = {}) =>
  updatedAt === undefined ? { id, title, ...extra } : { id, title, updatedAt, ...extra };
const ids = (list: unknown[]) => list.map((t) => (t as { id: string }).id);

function mergeBoth(local: Record<string, unknown>, remote: Record<string, unknown>, now = NOW) {
  return [mergeCloudPayloads(local, remote, { now }), mergeCloudPayloads(remote, local, { now })];
}

test('row 1: items added on different devices are both kept', () => {
  const [lr, rl] = mergeBoth({ todos: [todo('A', 'A', 10)] }, { todos: [todo('B', 'B', 20)] });
  assert.deepEqual(ids(lr.todos).sort(), ['A', 'B']);
  assert.equal(rootFingerprint(lr, NOW), rootFingerprint(rl, NOW));
});

test('row 2: the newer edit of the same item wins', () => {
  const [lr, rl] = mergeBoth({ todos: [todo('X', 'อ่าน', 10)] }, { todos: [todo('X', 'อ่าน 20 หน้า', 20)] });
  assert.equal((lr.todos[0] as { title: string }).title, 'อ่าน 20 หน้า');
  assert.equal((rl.todos[0] as { title: string }).title, 'อ่าน 20 หน้า');
});

test('row 3: equal stamps give the same winner in both directions', () => {
  const [lr, rl] = mergeBoth({ todos: [todo('X', 'ก', 10)] }, { todos: [todo('X', 'ข', 10)] });
  assert.deepEqual(lr.todos, rl.todos);
});

test('row 11: items saved before sync-v2 (no stamp either side) keep the old rule: the cloud copy wins', () => {
  // The cloud is the hub every device merges with, so both devices end on the cloud copy and stop
  const out = mergeCloudPayloads({ todos: [todo('X', 'สำเนาเก่าในเครื่อง')] }, { todos: [todo('X', 'ฉบับบน cloud')] }, { now: NOW });
  assert.equal((out.todos[0] as { title: string }).title, 'ฉบับบน cloud');
  assert.equal(rootFingerprint(out, NOW), rootFingerprint({ todos: [todo('X', 'ฉบับบน cloud')] }, NOW));
});

test('upgrade: an unstamped item only this device has was deleted by an older app version and is dropped', () => {
  const out = mergeCloudPayloads(
    { todos: [todo('old', 'ลบไปแล้วบนอีกเครื่อง'), todo('new', 'สร้างใหม่ตอนออฟไลน์', NOW - 5)] },
    { todos: [todo('kept', 'ยังอยู่')] },
    { now: NOW }
  );
  assert.deepEqual(ids(out.todos).sort(), ['kept', 'new']);
  // an empty cloud list never removes local items (same as before sync-v2)
  const empty = mergeCloudPayloads({ todos: [todo('old', 'อยู่ในเครื่อง')] }, { todos: [] }, { now: NOW });
  assert.deepEqual(ids(empty.todos), ['old']);
});

test('row 4: deleted on one device, untouched on the other: stays deleted with its marker', () => {
  const [lr, rl] = mergeBoth(
    { todos: [], deleted: { ...noTombs(), todos: { X: NOW - 30 } } },
    { todos: [todo('X', 'X', NOW - 100)] }
  );
  assert.equal(lr.todos.length, 0);
  assert.equal(lr.deleted!.todos.X, NOW - 30);
  assert.deepEqual(lr, rl);
});

test('row 5: an edit made before the delete loses to the delete', () => {
  const out = mergeCloudPayloads({ todos: [], deleted: { ...noTombs(), todos: { X: NOW - 30 } } }, { todos: [todo('X', 'X', NOW - 40)] }, { now: NOW });
  assert.equal(out.todos.length, 0);
});

test('row 6: an edit made after the delete brings the item back and clears the marker (decision ฉ)', () => {
  const [lr, rl] = mergeBoth(
    { todos: [], deleted: { ...noTombs(), todos: { X: NOW - 30 } } },
    { todos: [todo('X', 'แก้ออฟไลน์', NOW - 20)] }
  );
  assert.deepEqual(ids(lr.todos), ['X']);
  assert.equal(lr.deleted!.todos.X, undefined);
  assert.deepEqual(lr, rl);
});

test('row 7: an undone delete (item stamped after the marker) wins over the marker', () => {
  const out = mergeCloudPayloads({ todos: [todo('X', 'X', NOW - 5)] }, { todos: [], deleted: { ...noTombs(), todos: { X: NOW - 30 } } }, { now: NOW });
  assert.deepEqual(ids(out.todos), ['X']);
  assert.equal(out.deleted!.todos.X, undefined);
});

test('row 8 (accepted limit): a marker older than 90 days is dropped, so a long-offline copy comes back', () => {
  const out = mergeCloudPayloads({ todos: [todo('X', 'X', NOW - 200 * DAY_MS)] }, { todos: [], deleted: { ...noTombs(), todos: { X: NOW - 100 * DAY_MS } } }, { now: NOW });
  assert.deepEqual(ids(out.todos), ['X']);
  assert.equal(out.deleted!.todos.X, undefined);
});

test('row 9: the stamp from a slow clock (prev + 1) beats the version it edited', () => {
  const out = mergeCloudPayloads({ todos: [todo('X', 'L', NOW + 1)] }, { todos: [todo('X', 'R', NOW)] }, { now: NOW - 3_600_000 });
  assert.equal((out.todos[0] as { title: string }).title, 'L');
});

test('row 10: a stamp from a clock set a year ahead is pulled back to now + 1 day; the next edit wins', () => {
  const yearAhead = NOW + 365 * DAY_MS;
  const out = mergeCloudPayloads({ todos: [todo('X', 'L', 10)] }, { todos: [todo('X', 'R', yearAhead)] }, { now: NOW });
  const x = out.todos[0] as { title: string; updatedAt: number };
  assert.equal(x.title, 'R');
  assert.equal(x.updatedAt, NOW + DAY_MS);
  // next edit on L: prev + 1
  const s = { todos: out.todos };
  const r = stampChanges({ todos: [{ ...x, title: 'L ใหม่' }] }, buildBaseline(s), NOW + 60_000);
  const edited = r.todos[0] as { updatedAt: number };
  const again = mergeCloudPayloads({ todos: r.todos }, { todos: out.todos }, { now: NOW + 60_000 });
  assert.ok(edited.updatedAt > x.updatedAt);
  assert.equal((again.todos[0] as { title: string }).title, 'L ใหม่');
});

test('row 12: an edit from an old app version (no stamp) loses to a stamped edit', () => {
  const [lr, rl] = mergeBoth({ todos: [todo('X', 'แอปเก่า')] }, { todos: [todo('X', 'แอปใหม่', 20)] });
  assert.equal((lr.todos[0] as { title: string }).title, 'แอปใหม่');
  assert.deepEqual(lr.todos, rl.todos);
});

test('row 13: unknown fields of the winning item survive merge', () => {
  const out = mergeCloudPayloads(
    { trackers: [{ id: 'w', name: 'น้ำ', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'cyan', updatedAt: 20, futureField: 'keep' }] as never },
    { trackers: [{ id: 'w', name: 'น้ำ', icon: '💧', unit: 'แก้ว', target: 8, step: 1, color: 'cyan', updatedAt: 10 }] },
    { now: NOW }
  );
  assert.equal((out.trackers[0] as { futureField?: string }).futureField, 'keep');
});

test('row 14: routine ticked on different days on two devices keeps both days', () => {
  const [lr, rl] = mergeBoth(
    { routines: [{ id: 'rt', title: 'วิ่ง', updatedAt: 5, completedDates: { '2026-12-15': true }, completedAt: { '2026-12-15': NOW - 10 } }] },
    { routines: [{ id: 'rt', title: 'วิ่ง', updatedAt: 5, completedDates: { '2026-12-14': true }, completedAt: { '2026-12-14': NOW - 20 } }] },
    NOW
  );
  const rt = lr.routines[0] as { completedDates: Record<string, boolean> };
  assert.deepEqual(rt.completedDates, { '2026-12-14': true, '2026-12-15': true });
  assert.deepEqual(lr.routines, rl.routines);
});

test('row 15: a newer untick on the same day wins over an older tick', () => {
  const t = mergeRoutineTicks(
    { completedDates: { d1: false }, completedAt: { d1: 30 } },
    { completedDates: { d1: true }, completedAt: { d1: 20 } },
    NOW
  );
  assert.deepEqual(t, { completedDates: { d1: false }, completedAt: { d1: 30 } });
  const legacy = mergeRoutineTicks({ completedDates: { d1: true } }, { completedDates: {} }, NOW);
  assert.deepEqual(legacy.completedDates, { d1: true }); // no times: ticked wins
});

test('row 16: rest day set on one device, cleared later on the other: not a rest day (decision ข)', () => {
  const a = mergeRestDays(['2026-12-10'], [], { '2026-12-10': 10 }, { '2026-12-10': 20 }, NOW);
  const b = mergeRestDays([], ['2026-12-10'], { '2026-12-10': 20 }, { '2026-12-10': 10 }, NOW);
  assert.deepEqual(a.restDays, []);
  assert.deepEqual(b.restDays, []);
  const tie = mergeRestDays(['2026-12-10'], [], { '2026-12-10': 10 }, { '2026-12-10': 10 }, NOW);
  assert.deepEqual(tie.restDays, ['2026-12-10']);
  const legacy = mergeRestDays(['2026-12-01'], ['2026-12-02'], {}, {}, NOW);
  assert.deepEqual(legacy.restDays, ['2026-12-01', '2026-12-02']);
});

test('row 17: importing an old backup keeps newer items, and the backup wins on the same id (decision ง)', () => {
  const current = {
    todos: [todo('afterBackup', 'สร้างหลังวันสำรอง', NOW - 50), todo('same', 'เวอร์ชันในเครื่อง', NOW - 40)],
    deleted: { ...noTombs(), todos: { oldDeleted: NOW - 30 } },
    logs: { '2026-12-15': { water: 3 } },
    dayUpdatedAt: { '2026-12-15': NOW - 60 },
    photos: { '2026-12-15': [{ id: 'p_new', caption: '', time: '', dataUrl: 'data:image/jpeg;base64,NEW' }] },
  };
  const backup = {
    todos: [todo('same', 'เวอร์ชันในไฟล์สำรอง', 1), todo('oldDeleted', 'กลับมาจากไฟล์', 1)],
    logs: { '2026-12-01': { water: 8 } },
    photos: { '2026-12-01': [{ id: 'p_old', caption: '', time: '', dataUrl: 'data:image/jpeg;base64,OLD' }] },
  };
  const out = mergeBackupIntoState(current, backup, NOW);
  const byId = Object.fromEntries(out.todos.map((t) => [(t as { id: string }).id, t as { title: string }]));
  assert.equal(byId.afterBackup.title, 'สร้างหลังวันสำรอง');
  assert.equal(byId.same.title, 'เวอร์ชันในไฟล์สำรอง');
  assert.equal(byId.oldDeleted.title, 'กลับมาจากไฟล์');
  assert.equal(out.logs['2026-12-15'].water, 3);
  assert.equal(out.logs['2026-12-01'].water, 8);
  assert.equal(out.photos['2026-12-15'].length, 1);
  assert.equal(out.photos['2026-12-01'].length, 1);
});

test('row 18: clear-all while signed in empties both devices (decision จ)', () => {
  const items = [todo('a', 'A', 80), todo('b', 'B', 90)];
  const local = { todos: [], deleted: { ...noTombs(), todos: { a: 100, b: 100 } } };
  const [lr, rl] = mergeBoth(local, { todos: items }, 1000);
  assert.equal(lr.todos.length, 0);
  assert.equal(rl.todos.length, 0);
});

test('row 20: two devices exchanging merged roots stop within 2 rounds, even with different clocks', () => {
  const nowA = NOW;
  const nowB = NOW + 7 * 60_000;
  let a = sanitize({
    todos: [todo('A1', 'A', nowA - 10), todo('S', 'แก้ที่ A', nowA - 5)],
    routines: [{ id: 'rt', updatedAt: 1, completedDates: { '2026-12-01': true }, completedAt: { '2026-12-01': nowA - 3 } }],
    restDays: ['2026-12-03'],
    deleted: { ...noTombs(), todos: { gone: nowA - 89 * DAY_MS }, restDaysAt: { '2026-12-03': nowA - 2 } },
  });
  let b = sanitize({
    todos: [todo('B1', 'B', nowB - 10), todo('S', 'แก้ที่ B', nowB - 500_000), todo('gone', 'ของเก่า', 1)],
    routines: [{ id: 'rt', updatedAt: 1, completedDates: { '2026-12-02': true }, completedAt: { '2026-12-02': nowB - 4 } }],
    deleted: { ...noTombs(), restDaysAt: { '2026-12-03': nowB - 1 } },
  });
  let cloud = a;
  let pushes = 0;
  // B receives A's root, merges, pushes if different; then A receives, and so on
  for (let round = 0; round < 4; round++) {
    const mergedB = mergeCloudPayloads(b, cloud, { slice: 'root', now: nowB });
    b = mergedB;
    if (rootFingerprint(mergedB, nowB) !== rootFingerprint(cloud, nowB)) { cloud = mergedB; pushes++; }
    const mergedA = mergeCloudPayloads(a, cloud, { slice: 'root', now: nowA });
    a = mergedA;
    if (rootFingerprint(mergedA, nowA) !== rootFingerprint(cloud, nowA)) { cloud = mergedA; pushes++; }
  }
  assert.ok(pushes <= 2, `pushes: ${pushes}`);
  assert.equal(rootFingerprint(a, nowA), rootFingerprint(b, nowA));
  assert.deepEqual(ids(a.todos).sort(), ['A1', 'B1', 'S']);
});

function sanitize(p: Record<string, unknown>) {
  return mergeCloudPayloads(p, {}, { slice: 'days', now: NOW });
}

test('row 23: a deletion made offline survives reload (marker in local state) and wins on reconnect', () => {
  const reloaded = JSON.parse(JSON.stringify({ todos: [], deleted: { ...noTombs(), todos: { X: NOW - 5 } } }));
  const out = mergeCloudPayloads(reloaded, { todos: [todo('X', 'X', 10)] }, { now: NOW });
  assert.equal(out.todos.length, 0);
});

test('row 25: a day with only reflection factors keeps them after merge (Fix-4)', () => {
  const out = mergeCloudPayloads(
    { reflections: { '2026-12-10': { factors: ['caffeine'] } }, dayUpdatedAt: { '2026-12-10': 10 } },
    {},
    { now: NOW }
  );
  assert.deepEqual(out.reflections['2026-12-10']?.factors, ['caffeine']);
});

test('row 26: slices only touch their own part (Fix-2)', () => {
  const P1 = { id: 'P1', caption: '', time: '', dataUrl: 'data:image/jpeg;base64,1' };
  const P2 = { id: 'P2', caption: '', time: '', dataUrl: 'data:image/jpeg;base64,2' };
  const local = {
    todos: [todo('t', 'T', 10)],
    logs: { '2026-12-10': { water: 2 } },
    dayUpdatedAt: { '2026-12-10': 10 },
    photos: { '2026-12-10': [P1, P2] },
  };
  const days = mergeCloudPayloads(local, { logs: { '2026-12-11': { water: 5 } }, dayUpdatedAt: { '2026-12-11': 20 } }, { slice: 'days', now: NOW });
  assert.deepEqual(ids(days.todos), ['t']);
  assert.equal(days.logs['2026-12-11'].water, 5);
  assert.equal(days.photos['2026-12-10'].length, 2);

  const photos = mergeCloudPayloads(local, { photos: {} }, { slice: 'photos', now: NOW, protectedLocalPhotoIds: ['P2'], knownRemotePhotoIds: ['P1'] });
  assert.deepEqual(photos.photos['2026-12-10'].map((p) => p.id), ['P2']);
  assert.deepEqual(ids(photos.todos), ['t']);
  assert.equal(photos.logs['2026-12-10'].water, 2);

  const root = mergeCloudPayloads(local, { todos: [todo('u', 'U', 20)] }, { slice: 'root', now: NOW });
  assert.deepEqual(ids(root.todos).sort(), ['t', 'u']);
  assert.equal(root.logs['2026-12-10'].water, 2);
  assert.equal(root.photos['2026-12-10'].length, 2);
});

test('photos slice never removes a local photo the cloud has not had yet', () => {
  const P = { id: 'never', caption: '', time: '', dataUrl: 'data:image/jpeg;base64,1' };
  const out = mergeCloudPayloads({ photos: { '2026-12-10': [P] } }, { photos: {} }, { slice: 'photos', now: NOW, knownRemotePhotoIds: [] });
  assert.equal(out.photos['2026-12-10'].length, 1);
});

test('photos deleted on this device but not yet in the cloud stay out of a full merge', () => {
  const P = { id: 'del', caption: '', time: '', dataUrl: 'data:image/jpeg;base64,1' };
  const out = mergeCloudPayloads({ photos: {} }, { photos: { '2026-12-10': [P] } }, { now: NOW, excludePhotoIds: ['del'] });
  assert.deepEqual(out.photos, {});
});

test('mergeItemLists order is the same in both directions', () => {
  const l = [todo('a', 'a', 5), todo('b', 'b', 30)];
  const r = [todo('c', 'c', 10), todo('a', 'a', 5)];
  const x = mergeItemLists('todos', l, r, {}, {}, NOW);
  const y = mergeItemLists('todos', r, l, {}, {}, NOW);
  assert.deepEqual(ids(x.items), ids(y.items));
  assert.deepEqual(ids(x.items), ['a', 'b', 'c']); // order of the side with the newest edit, then the rest
});

test('diffAgainstRemote finds only what the cloud lacks', () => {
  const P = { id: 'P', caption: '', time: '', dataUrl: 'data:image/jpeg;base64,1' };
  const remote = { todos: [todo('t', 'T', 10)], logs: { '2026-12-01': { water: 1 } }, photos: { '2026-12-01': [P] } };
  const same = diffAgainstRemote(remote, remote, NOW);
  assert.deepEqual(same, { rootChanged: false, dirtyDates: [], changedPhotos: [] });
  const Q = { id: 'Q', caption: '', time: '', dataUrl: 'data:image/jpeg;base64,2' };
  const merged = { ...remote, logs: { ...remote.logs, '2026-12-02': { water: 4 } }, photos: { '2026-12-01': [P, Q] }, todos: [todo('t', 'T', 10), todo('n', 'N', 20)] };
  const d = diffAgainstRemote(merged, remote, NOW);
  assert.equal(d.rootChanged, true);
  assert.deepEqual(d.dirtyDates, ['2026-12-02']);
  assert.deepEqual(d.changedPhotos.map((c) => c.photo.id), ['Q']);
});

test('rootFingerprint ignores list order and key order', () => {
  const a = { todos: [todo('a', 'A', 1), todo('b', 'B', 2)] };
  const b = { todos: [{ updatedAt: 2, title: 'B', id: 'b' }, todo('a', 'A', 1)] };
  assert.equal(rootFingerprint(a, NOW), rootFingerprint(b, NOW));
});

test('first sync with an account: local deletions and edits never touch the account; local-only items are kept', () => {
  const sleep = { id: 'sleep', name: 'การนอนหลับ', icon: '😴', unit: 'ชม.', target: 8, step: 0.5, color: 'indigo', weeklyGoal: 7, updatedAt: 5 };
  // New phone: onboarding dropped "sleep" (marker), changed "exercise" (stamped now), added a guest todo
  const local = {
    trackers: [{ id: 'exercise', name: 'ออกกำลังกาย', icon: '🏋️', unit: 'นาที', target: 60, step: 15, color: 'emerald', weeklyGoal: 4, updatedAt: NOW }],
    todos: [todo('guest', 'งานตอนยังไม่ล็อกอิน', NOW)],
    deleted: { ...noTombs(), trackers: { sleep: NOW }, todos: { acct: NOW } },
  };
  const remote = {
    trackers: [sleep, { id: 'exercise', name: 'ออกกำลังกาย', icon: '🏋️', unit: 'นาที', target: 45, step: 15, color: 'emerald', weeklyGoal: 4, updatedAt: 10 }],
    todos: [todo('acct', 'งานในบัญชี', 10)],
  };
  const out = mergeCloudPayloads(local, remote, { now: NOW, firstSync: true });
  assert.deepEqual(out.trackers.map((t) => t.id).sort(), ['exercise', 'sleep']);
  assert.equal(out.trackers.find((t) => t.id === 'exercise')!.target, 45); // cloud wins on shared ids
  assert.deepEqual(ids(out.todos).sort(), ['acct', 'guest']);
  assert.deepEqual(out.deleted!.trackers, {});
});
