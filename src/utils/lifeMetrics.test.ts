import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysISO,
  clampString,
  CLOUD_LIMITS,
  formatDateISO,
  getIntensityLevel,
  parseDateISO,
  sanitizeLifeOsPayload,
} from './lifeMetrics';

test('getIntensityLevel maps progress ratios to 0-5 levels accurately', () => {
  assert.equal(getIntensityLevel(0, 8), 0);
  assert.equal(getIntensityLevel(-2, 8), 0);
  assert.equal(getIntensityLevel(8, 0), 0);
  assert.equal(getIntensityLevel(2, 8), 1);
  assert.equal(getIntensityLevel(4, 8), 2);
  assert.equal(getIntensityLevel(6, 8), 3);
  assert.equal(getIntensityLevel(8, 8), 4);
  assert.equal(getIntensityLevel(10, 8), 5);
});

test('ISO date helpers round-trip and add days cleanly across month boundaries', () => {
  const dt = parseDateISO('2026-01-31');
  assert.equal(formatDateISO(dt), '2026-01-31');
  assert.equal(addDaysISO('2026-01-31', 1), '2026-02-01');
  assert.equal(addDaysISO('2026-03-01', -1), '2026-02-28');
});

test('clampString enforces maximum length boundaries safely', () => {
  assert.equal(clampString('hello', 3), 'hel');
  assert.equal(clampString(null, 10), '');
  assert.equal(clampString('ok', 10), 'ok');
});

test('sanitizeLifeOsPayload enforces collection bounds and strips invalid values', () => {
  const oversizedTrackers = Array.from({ length: CLOUD_LIMITS.MAX_TRACKERS + 15 }, (_, i) => ({
    id: `t_${i}`,
    name: `Tracker ${i}`,
    icon: '✨',
    unit: 'นาที',
    target: 30,
    step: 5,
    color: 'emerald',
  }));

  const cleaned = sanitizeLifeOsPayload({
    trackers: oversizedTrackers,
    logs: {
      '2026-12-01': { sleep: 8, invalid: -5, nanVal: Number.NaN },
    },
    moods: { '2026-12-01': [{ id: 'calm' }] },
    routines: [{ id: 'r1' }],
    todos: [{ id: 'todo1' }],
    reflections: { '2026-12-01': { win: 'Shipped VELA' } },
    photos: {
      '2026-12-01': [
        { id: 'p1', dataUrl: 'data:image/jpeg;base64,abc', caption: 'Test', time: '09:00' },
        { id: 'p2', dataUrl: 'x'.repeat(CLOUD_LIMITS.MAX_PHOTO_DATA_URL_LENGTH + 10), caption: 'Too big', time: '10:00' },
      ],
    },
  });

  assert.equal(cleaned.trackers.length, CLOUD_LIMITS.MAX_TRACKERS);
  assert.deepEqual(cleaned.logs['2026-12-01'], { sleep: 8 });
  assert.equal(cleaned.photos['2026-12-01']?.length, 1);
});
