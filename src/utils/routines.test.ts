import test from 'node:test';
import assert from 'node:assert/strict';
import { doesRoutineApplyOnDate } from './routines';

// 2026-12-07 is a Monday, 2026-12-12 a Saturday, 2026-12-13 a Sunday
test('daily routines apply every day', () => {
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'daily' }, '2026-12-07'), true);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'daily' }, '2026-12-13'), true);
});

test('weekday routines apply Monday to Friday only', () => {
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'weekdays' }, '2026-12-07'), true);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'weekdays' }, '2026-12-11'), true);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'weekdays' }, '2026-12-12'), false);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'weekdays' }, '2026-12-13'), false);
});

test('weekend routines apply Saturday and Sunday only', () => {
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'weekends' }, '2026-12-12'), true);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'weekends' }, '2026-12-13'), true);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'weekends' }, '2026-12-07'), false);
});

test('yearly routines match month-day, from monthDay or else anchorDate', () => {
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'yearly', monthDay: '02-14' }, '2027-02-14'), true);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'yearly', monthDay: '02-14' }, '2027-02-15'), false);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'yearly', anchorDate: '2020-06-01' }, '2026-06-01'), true);
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'yearly' }, '2026-06-01'), false);
});

test('unknown recurrence falls back to every day', () => {
  assert.equal(doesRoutineApplyOnDate({ recurrence: 'once' }, '2026-12-07'), true);
  assert.equal(doesRoutineApplyOnDate({}, '2026-12-07'), true);
});
