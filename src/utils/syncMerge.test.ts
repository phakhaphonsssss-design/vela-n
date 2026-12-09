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
