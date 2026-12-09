import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeeklyReview,
  computeFlexibleStreak,
  formatStreakBadgeText,
} from './streaksAndReview';
import { buildDemoDataset } from './demoData';
import type { TrackerItem } from './lifeMetrics';

const waterTracker: TrackerItem = {
  id: 'water',
  name: 'การดื่มน้ำ',
  icon: '💧',
  unit: 'แก้ว',
  target: 8,
  step: 1,
  color: 'sky',
  weeklyGoal: 7,
};

const workoutTracker: TrackerItem = {
  id: 'workout',
  name: 'การออกกำลังกาย',
  icon: '🏋️',
  unit: 'นาที',
  target: 45,
  step: 15,
  color: 'emerald',
  weeklyGoal: 4,
};

test('daily streak preserves count across Rest Days without breaking', () => {
  const logs = {
    '2026-11-28': { water: 8 },
    '2026-11-29': { water: 8 },
    // 2026-11-30 is a Rest Day (0 logged)
    '2026-12-01': { water: 8 },
  };
  const streakWithRest = computeFlexibleStreak(waterTracker, logs, ['2026-11-30'], '2026-12-01');
  assert.equal(streakWithRest.mode, 'daily');
  assert.equal(streakWithRest.currentStreak, 3);
  assert.equal(formatStreakBadgeText(streakWithRest), '🔥 3 วันติด');

  // Without rest day, streak resets to 1
  const streakWithoutRest = computeFlexibleStreak(waterTracker, logs, [], '2026-12-01');
  assert.equal(streakWithoutRest.currentStreak, 1);
});

test('weekly frequency streak counts qualifying Mon-Sun weeks accurately', () => {
  // Week of 2026-11-23..29 (Mon..Sun): 4 hits -> qualifies
  // Week of 2026-11-30..12-06 (Mon..Sun): 2 hits so far (Mon 11-30, Tue 12-01)
  const logs = {
    '2026-11-23': { workout: 45 },
    '2026-11-25': { workout: 45 },
    '2026-11-27': { workout: 45 },
    '2026-11-28': { workout: 45 },
    '2026-11-30': { workout: 45 },
    '2026-12-01': { workout: 45 },
  };
  const result = computeFlexibleStreak(workoutTracker, logs, [], '2026-12-01');
  assert.equal(result.mode, 'weekly');
  assert.equal(result.currentStreak, 1);
  assert.equal(result.weekDone, 2);
  assert.equal(result.weekGoal, 4);
  assert.match(formatStreakBadgeText(result), /1 สัปดาห์ติด · 2\/4 วัน/);
});

test('Weekly Review computes 7-day score, delta, top habit, and mood correlation on demo dataset', () => {
  const demo = buildDemoDataset('2026-12-01');
  const review = buildWeeklyReview({
    trackers: demo.trackers,
    logs: demo.logs,
    moods: demo.moods,
    reflections: demo.reflections,
    restDays: demo.restDays || [],
    referenceDate: '2026-12-01',
  });

  assert.equal(review.weekStart, '2026-11-25');
  assert.equal(review.weekEnd, '2026-12-01');
  assert.ok(review.avgScore > 70, `Expected high demo score, got ${review.avgScore}`);
  assert.ok(review.scoreDelta >= 0, `Expected improving delta, got ${review.scoreDelta}`);
  assert.equal(review.activeDays, 7);
  assert.equal(review.restDaysCount, 1);
  assert.ok(review.topHabit !== null);
  assert.ok(review.highlightDay !== null);
  assert.match(review.shareText, /สรุปสัปดาห์ VELA/);
});
