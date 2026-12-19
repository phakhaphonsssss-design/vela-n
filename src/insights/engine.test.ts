import assert from 'node:assert/strict';
import test from 'node:test';
import { addDaysISO, parseDateISO } from '../utils/dates';
import { buildDemoDataset } from '../utils/demoData';
import { buildDailyTable, firstDayUsed, goalReached, type InsightState } from './dailyTable';
import { computeInsights, topInsights, type FoundInsight, type Insight, type InsightKind } from './engine';
import { chanceOfCorrelation, dayToDayLikeness, spearman, tTwoSided } from './stats';
import { insightEvidence, insightSentence } from './text';

const TODAY = '2026-12-19';
// One emotion for each mood value in the atlas (there is no 3). Their energy is 5, 4, 2, 2
const EMOTION = { 1: 'panicked', 2: 'stressed', 4: 'calm', 5: 'grateful' } as const;
type Mood = keyof typeof EMOTION;

/** mulberry32: the same seed always gives the same numbers */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (rnd: () => number) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

const tracker = (id: string, target: number) => ({ id, name: id, icon: '', unit: '', target, step: 1, color: 'x' });
const lastDays = (n: number) => Array.from({ length: n }, (_, i) => addDaysISO(TODAY, i - n)); // oldest first, ends yesterday
const isWeekend = (d: string) => [0, 6].includes(parseDateISO(d).getDay());

type Day = { logs?: Record<string, number>; mood?: Mood };
function makeState(days: string[], trackers: ReturnType<typeof tracker>[], day: (d: string, i: number) => Day): InsightState {
  const state: InsightState = { trackers, logs: {}, moods: {}, restDays: [] };
  days.forEach((d, i) => {
    const { logs, mood } = day(d, i);
    if (logs) state.logs[d] = logs;
    if (mood) state.moods[d] = [{ emotionId: EMOTION[mood] }];
  });
  return state;
}
const pick = (list: Insight[], kind: InsightKind, trackerId: string | null = 'run') =>
  list.find((i) => i.kind === kind && i.trackerId === trackerId)!;
function found(i: Insight): FoundInsight {
  assert.equal(i.status, 'found', JSON.stringify(i));
  return i as FoundInsight;
}
const left = (i: Insight) => (i.status === 'needMoreDays' ? i.daysLeft : null);

test('numbers match a calculation by hand', () => {
  // 7 days reached: 5,5,5,5,4,4,4 = 32/7 · 7 days not: 1,1,2,2,2,2,2 = 12/7
  const yes: Mood[] = [5, 5, 5, 5, 4, 4, 4];
  const no: Mood[] = [1, 1, 2, 2, 2, 2, 2];
  const days = lastDays(14);
  const state = makeState(days, [tracker('run', 30)], (_, i) => (
    i % 2 ? { logs: { run: 10 }, mood: no[(i - 1) / 2] } : { logs: { run: 30 }, mood: yes[i / 2] }));
  const a = found(pick(computeInsights(state, days, TODAY), 'goal'));
  assert.equal(a.days, 14);
  assert.ok(Math.abs(a.effect - 20 / 7) < 1e-6);
  assert.deepEqual(a.numbers.sides, [{ mean: 32 / 7, days: 7 }, { mean: 12 / 7, days: 7 }]);
  assert.equal(a.strength, 'large');
  assert.equal(insightSentence(a), 'วันที่runถึงเป้า อารมณ์ดีกว่าประมาณ 2.9 คะแนน (เต็ม 5)');
  assert.equal(insightEvidence(a), 'จาก 14 วัน · เริ่มเห็นแนวโน้ม'); // 14 days can never be "clear"
});

test('statistics match published values', () => {
  // t tables: two-sided 5% is 2.228 at 10 df, 1% is 2.763 at 28 df
  assert.ok(Math.abs(tTwoSided(2.228, 10) - 0.05) < 1e-4);
  assert.ok(Math.abs(tTwoSided(2.763, 28) - 0.01) < 1e-4);
  // Ranks 1,2,3,4,5 against 2,1,4,3,5: rho = 1 - 6*4/(5*24) = 0.8
  assert.ok(Math.abs(spearman([1, 2, 3, 4, 5], [20, 10, 40, 30, 50])! - 0.8) < 1e-12);
  assert.equal(spearman([1, 1, 1], [1, 2, 3]), null);
});

test('days that repeat their neighbour count for less, and a gap is not a neighbour', () => {
  const days = Array.from({ length: 40 }, (_, i) => i);
  const slow = days.map((i) => Math.floor(i / 10) % 2);
  const quick = days.map((i) => i % 2);
  assert.ok(dayToDayLikeness(days, slow) > 0.7);
  assert.equal(dayToDayLikeness(days, quick), 0);
  assert.equal(dayToDayLikeness(days.map((i) => i * 2), slow), 0);
  assert.ok(chanceOfCorrelation(0.5, days, slow, slow) > chanceOfCorrelation(0.5, days, quick, quick));
});

test('finds a planted effect: right kind, right tracker, right direction', () => {
  const days = lastDays(60);
  const trackers = [tracker('run', 30), tracker('tea', 3), tracker('late', 100)];
  const rnd = random(1);
  const runs = days.map(() => 5 + Math.floor(rnd() * 50));
  const state = makeState(days, trackers, (_, i) => ({
    logs: { run: runs[i], tea: 1 + Math.floor(rnd() * 5), late: 1 + Math.floor(rnd() * 150) },
    mood: runs[i] >= 30 ? (rnd() < 0.8 ? 5 : 4) : (rnd() < 0.8 ? 2 : 4),
  }));
  const all = computeInsights(state, days, TODAY);
  const a = found(pick(all, 'goal'));
  assert.ok(a.effect > 1.2);
  assert.equal(a.confidence, 'clear');
  const b = found(pick(all, 'amount'));
  assert.ok(b.effect > 0.5);
  const [more, less] = b.numbers.sides!;
  assert.ok(more.mean > less.mean && more.days + less.days === b.days && Math.abs(more.days - less.days) < 10);
  assert.equal(pick(all, 'goal', 'tea').status, 'notFound');
  assert.deepEqual(topInsights(all).filter((i) => i.trackerId).map((i) => i.trackerId), ['run'], 'one insight per tracker');

  // The opposite effect is worded as worse, not hidden
  const opposite = makeState(days, [tracker('run', 30)], (_, i) => ({ logs: { run: runs[i] }, mood: runs[i] >= 30 ? 2 : 5 }));
  const worse = found(pick(computeInsights(opposite, days, TODAY), 'amount'));
  assert.ok(worse.effect < 0);
  assert.equal(insightSentence(worse), 'วันที่runมากกว่า อารมณ์มักแย่กว่า');
});

test('finds an effect of yesterday only where days really follow each other', () => {
  const days = lastDays(60);
  const rnd = random(2);
  const runs = days.map(() => 5 + Math.floor(rnd() * 50));
  const day = (_: string, i: number): Day => ({ logs: { run: runs[i] }, mood: i && runs[i - 1] >= 30 ? 5 : 2 });
  const all = computeInsights(makeState(days, [tracker('run', 30)], day), days, TODAY);
  const c = found(pick(all, 'yesterday'));
  assert.ok(c.effect > 0.5);
  assert.equal(c.days, 59);
  assert.equal(pick(all, 'amount').status, 'notFound');
  // Every other day is empty: no pair of neighbours at all
  const gaps = makeState(days, [tracker('run', 30)], (d, i) => (i % 2 ? {} : day(d, i)));
  const none = pick(computeInsights(gaps, days, TODAY), 'yesterday');
  assert.deepEqual([none.status, none.days], ['needMoreDays', 0]);
});

test('finds the weekday with the lowest energy', () => {
  const days = lastDays(56);
  const state = makeState(days, [], (d) => ({ mood: parseDateISO(d).getDay() === 1 ? 4 : 2 })); // energy 2 on Mondays, else 4
  const d = found(pick(computeInsights(state, days, TODAY), 'weekday', null));
  assert.equal(d.numbers.weekday, 1);
  assert.ok(Math.abs(d.effect - 2 * 48 / 56) < 1e-6); // all days average 4 - 2*8/56
  assert.equal(insightSentence(d), 'วันจันทร์พลังงานมักต่ำกว่าค่าเฉลี่ยประมาณ 1.7 คะแนน (เต็ม 5)');
});

test('200 random data sets: at most 5% find anything', () => {
  let wrong = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const rnd = random(seed * 7919);
    const days = lastDays([21, 30, 60, 90][seed % 4]);
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const sticky = seed % 8 < 4 ? 0.5 : 0; // half of the sets have days that resemble the day before
    const series = () => {
      let v = normal(rnd);
      return days.map(() => (v = sticky * v + Math.sqrt(1 - sticky ** 2) * normal(rnd)));
    };
    const amounts = ids.map(series);
    const moods = series();
    const state = makeState(days, ids.map((id) => tracker(id, 50)), (_, i) => ({
      logs: Object.fromEntries(ids.map((id, k) => [id, Math.max(1, Math.round(50 + 15 * amounts[k][i]))])),
      mood: moods[i] < -1 ? 1 : moods[i] < 0 ? 2 : moods[i] < 1 ? 4 : 5,
    }));
    if (computeInsights(state, days, TODAY).some((i) => i.status === 'found')) wrong++;
  }
  assert.ok(wrong <= 10, `${wrong} of 200`);
});

test('an effect that exists only at weekends loses confidence', () => {
  const days = lastDays(84);
  // Runs at weekends and on some workdays; only weekends feel better
  const state = makeState(days, [tracker('run', 30)], (d, i) => ({
    logs: { run: isWeekend(d) || i % 3 === 0 ? 30 : 10 },
    mood: isWeekend(d) ? 5 : i % 2 ? 2 : 4,
  }));
  const a = found(pick(computeInsights(state, days, TODAY), 'goal'));
  assert.ok(a.days >= 30 && a.numbers.firstHalf! > 0 && a.numbers.secondHalf! > 0);
  assert.ok(Math.abs(a.numbers.weekdaysOnly!) < 0.5);
  assert.equal(a.confidence, 'emerging');
});

test('halves that disagree lose confidence, and "unsure" is never shown', () => {
  const days = lastDays(80);
  const ran = (i: number) => i % 2 === 0;
  // Strong at first, slightly the other way later
  const state = makeState(days, [tracker('run', 30)], (_, i) => ({
    logs: { run: ran(i) ? 30 : 10 },
    mood: i < 40 ? (ran(i) ? 5 : 1) : (ran(i) && i % 8 === 0 ? 2 : 4),
  }));
  const a = found(pick(computeInsights(state, days, TODAY), 'goal'));
  assert.ok(a.numbers.firstHalf! > 0 && a.numbers.secondHalf! < 0);
  assert.equal(a.confidence, 'emerging');
  assert.deepEqual(topInsights([{ ...a, confidence: 'unsure' }]), []);
});

test('one day short of the minimum says "1 more day"; no data needs the full minimum', () => {
  const day = (_: string, i: number): Day => ({ logs: { run: i % 2 ? 10 : 30 }, mood: i % 2 ? 2 : 5 });
  const at = (n: number) => computeInsights(makeState(lastDays(n), [tracker('run', 30)], day), lastDays(n), TODAY);
  for (const kind of ['goal', 'amount'] as const) {
    assert.equal(left(pick(at(13), kind)), 1, kind);
    assert.equal(left(pick(at(14), kind)), null, kind);
  }
  assert.equal(insightSentence(pick(at(13), 'goal')), 'อีก 1 วันจะเริ่มเห็นแพทเทิร์น');
  assert.equal(left(pick(at(14), 'yesterday')), 1);
  assert.equal(left(pick(at(27), 'weekday', null)), 1);
  assert.equal(left(pick(at(28), 'weekday', null)), null);
  assert.deepEqual(computeInsights(makeState([], [tracker('run', 30)], () => ({})), [], TODAY).map(left), [14, 14, 14, 28]);
});

test('missing days, zeros, rest days and today are not counted as something they are not', () => {
  const run = tracker('run', 30);
  const sleep = tracker('sleep', 8);
  const [d0, d1, d2, d3, d4] = lastDays(5);
  const state: InsightState = {
    trackers: [run, sleep],
    logs: { [d0]: { sleep: 8 }, [d1]: { run: 30 }, [d2]: { run: 0, sleep: 7 }, [d4]: { sleep: 8 }, [TODAY]: { run: 30 } },
    moods: {},
    restDays: [d4],
  };
  const rows = buildDailyTable(state, [...lastDays(5), TODAY], TODAY);
  assert.deepEqual(rows.map((r) => r.date), [d0, d1, d2, d3, d4], 'today is left out');
  const goals = (t: typeof run) => rows.map((r) => goalReached(state, t, firstDayUsed(state, t.id), r));
  // before the first use, reached, other things logged, empty day, rest day
  assert.deepEqual(goals(run), [null, true, false, null, null]);
  assert.deepEqual(goals(sleep), [true, null, false, null, null], 'sleep must really be logged');
});

test('self-rated energy never explains mood, and the state is not changed', () => {
  const days = lastDays(60);
  const state = makeState(days, [tracker('energy', 10)], (_, i) => ({ logs: { energy: i % 2 ? 2 : 10 }, mood: i % 2 ? 1 : 5 }));
  const before = JSON.stringify(state);
  assert.deepEqual(computeInsights(state, days, TODAY).map((i) => i.kind), ['weekday']);
  assert.equal(JSON.stringify(state), before);
});

test('demo data shows every kind, whatever weekday it is opened on', () => {
  for (let k = 0; k < 7; k++) {
    const today = addDaysISO(TODAY, k);
    const demo = buildDemoDataset(today) as InsightState;
    const all = computeInsights(demo, Array.from({ length: 90 }, (_, i) => addDaysISO(today, i - 90)), today);
    const kinds = new Set(all.filter((i) => i.status === 'found' && i.confidence !== 'unsure').map((i) => i.kind));
    assert.deepEqual([...kinds].sort(), ['amount', 'goal', 'weekday', 'yesterday'], today);
    assert.equal(topInsights(all).length, 3, today);
  }
});
