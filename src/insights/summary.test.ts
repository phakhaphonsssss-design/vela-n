import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDemoDataset } from '../utils/demoData';
import { escapeHtml } from '../utils/escapeHtml';
import type { InsightState } from './dailyTable';
import { buildMonthCard, summarizeDays } from './summary';

const run = { id: 'run', name: 'run', icon: '', unit: '', target: 30, step: 1, color: 'x' };

test('counts only days with data, includes today, leaves out the future', () => {
  const state: InsightState = {
    trackers: [run],
    logs: { '2026-12-01': { run: 30, sleep: 6 }, '2026-12-02': { run: 10, sleep: 8 }, '2026-12-03': { run: 0 }, '2026-12-05': { run: 99 } },
    moods: { '2026-12-01': [{ emotionId: 'calm' }, { emotionId: 'calm' }], '2026-12-04': [{ emotionId: 'stressed' }] }, // 4 and 2
    restDays: ['2026-12-03'],
  };
  const s = summarizeDays(state, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'], '2026-12-04');
  assert.deepEqual([s.days, s.loggedDays, s.moodDays, s.mood, s.sleepDays, s.sleep, s.restDays], [4, 3, 2, 3, 2, 7, 1]);
  assert.deepEqual(s.habits, [{ id: 'run', name: 'run', goalDays: 1 }]);
  assert.deepEqual(s.emotions.map((e) => e.count), [2, 1]);
  const empty = summarizeDays({ trackers: [], logs: {}, moods: {} }, ['2026-12-01'], '2026-12-04');
  assert.deepEqual([empty.mood, empty.sleep, empty.loggedDays], [null, null, 0]);
});

test('the month card covers this month up to today and holds nothing the user wrote', () => {
  const demo = buildDemoDataset('2026-12-19');
  demo.photos = { '2026-12-19': [{ id: 'p', caption: 'คำบรรยายลับ', time: '', dataUrl: '' }] };
  const card = buildMonthCard(demo as InsightState, '2026-12-19');
  assert.equal(card.summary.days, 19);
  assert.match(card.title, /ธันวาคม/);
  assert.ok(card.insight);
  const text = JSON.stringify(card);
  const written = [
    'คำบรรยายลับ',
    ...Object.values(demo.moods).flat().map((m) => m.note),
    ...Object.values(demo.reflections).flatMap((r) => [r.win, r.gratitude]),
    ...demo.todos.map((t: any) => t.title),
    ...demo.routines.map((t: any) => t.title),
  ].filter(Boolean) as string[];
  assert.ok(written.length > 20);
  for (const w of written) assert.ok(!text.includes(w), w);
});

test('escapeHtml leaves nothing that can open a tag or close an attribute', () => {
  assert.equal(escapeHtml(`<img src="x" onerror='a'>&`), '&#60;img src=&#34;x&#34; onerror=&#39;a&#39;&#62;&#38;');
  assert.equal(escapeHtml(undefined), '');
});
