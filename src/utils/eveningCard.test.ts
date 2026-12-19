import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldShowEveningCard } from './eveningCard';

const at = (time: string, over = {}) => shouldShowEveningCard({
  now: new Date(`2026-12-19T${time}`), selectedDate: '2026-12-19', moodCountToday: 0, skippedDay: null, ...over,
});

test('shows from 20:00 until midnight', () => {
  assert.equal(at('19:59:59'), false);
  assert.equal(at('20:00:00'), true);
  assert.equal(at('23:59:59'), true);
  assert.equal(shouldShowEveningCard({ now: new Date('2026-12-20T00:00:00'), selectedDate: '2026-12-20', moodCountToday: 0, skippedDay: null }), false);
});

test('hidden once a mood is logged today, or while looking at another day', () => {
  assert.equal(at('21:00:00', { moodCountToday: 1 }), false);
  assert.equal(at('21:00:00', { selectedDate: '2026-12-18' }), false);
});

test('"not today" hides it for that day only', () => {
  assert.equal(at('21:00:00', { skippedDay: '2026-12-19' }), false);
  assert.equal(at('21:00:00', { skippedDay: '2026-12-18' }), true);
});
