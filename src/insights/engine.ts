// Insight engine (docs/specs/insights.md). Pure: state + days in, Insight[] out; no DOM, no Firebase.
import type { TrackerItem } from '../utils/lifeMetrics';
import { buildDailyTable, firstDayUsed, goalReached, loggedValue, type DayRow, type InsightState } from './dailyTable';
import { chanceOfCorrelation, mean, pearson, spearman } from './stats';

export type InsightKind = 'goal' | 'amount' | 'yesterday' | 'weekday'; // A, B, C, D in the spec
export type Strength = 'small' | 'medium' | 'large';
export type Confidence = 'unsure' | 'emerging' | 'clear';

// The minimums come from the owner's plan: do not lower them
const MIN_DAYS_PER_SIDE = 7;
const MIN_PAIRS = 14;
const MIN_WEEKS = 4;
const MIN_POINTS = 0.5; // on the 1-5 scale
const MIN_RHO = 0.3;
const CLEAR_DAYS = 30;
/** Allowed chance of any accidental finding in one run, all tests together. */
const MAX_CHANCE = 0.03;
/** Where "medium" and "large" start. */
const STRENGTH_FROM = { points: [0.8, 1.2], rho: [0.5, 0.7] };

interface Base {
  kind: InsightKind;
  /** null for the weekday insight */
  trackerId: string | null;
  trackerName: string | null;
}

interface Side { mean: number; days: number }

export interface FoundInsight extends Base {
  status: 'found';
  days: number;
  /**
   * goal: points of mood, reached minus not reached · amount, yesterday: Spearman's rho (positive = better mood)
   * weekday: points of energy, all days minus the lowest weekday
   */
  effect: number;
  strength: Strength;
  confidence: Confidence;
  numbers: {
    /** Corrected chance that this is an accident, 0-1. */
    chance: number;
    /** The same effect in parts of the data; null = too little data to tell. */
    firstHalf: number | null;
    secondHalf: number | null;
    weekdaysOnly: number | null;
    /** goal: reached, not reached · amount, yesterday: the half with more, the half with less · weekday: the lowest day, all days */
    sides?: [Side, Side];
    /** weekday only, 0 = Sunday */
    weekday?: number;
  };
}

export interface NeedMoreDays extends Base { status: 'needMoreDays'; days: number; daysLeft: number }
export interface NotFound extends Base { status: 'notFound'; days: number }
export type Insight = FoundInsight | NeedMoreDays | NotFound;

/** One usable day: x is the thing being compared, y the mood or energy. */
interface Point { dayNo: number; weekday: number; x: number; y: number }

interface Candidate {
  base: Base;
  points: Point[];
  effect: number;
  chance: number;
  unit: 'points' | 'rho';
  /** The same effect on part of the points, or null when there are too few. */
  effectOf: (part: Point[]) => number | null;
  extra?: Pick<FoundInsight['numbers'], 'sides' | 'weekday'>;
}
type Outcome = Candidate | NeedMoreDays | NotFound;

const rounded = (v: number) => Math.round(v * 1e9) / 1e9; // 0.1 + 0.2 style noise must not decide a threshold
const isWorkday = (p: Point) => p.weekday >= 1 && p.weekday <= 5;
const xs = (points: Point[]) => points.map((p) => p.x);
const ys = (points: Point[]) => points.map((p) => p.y);
const side = (values: number[]): Side => ({ mean: mean(values), days: values.length });
const chanceOf = (points: Point[], r: number) => chanceOfCorrelation(r, points.map((p) => p.dayNo), xs(points), ys(points));

/** y where x is 1, and y where x is 0. */
const split = (points: Point[]) => [ys(points.filter((p) => p.x === 1)), ys(points.filter((p) => p.x === 0))] as const;

function difference(points: Point[], minPerSide: number): number | null {
  const [yes, no] = split(points);
  return yes.length >= minPerSide && no.length >= minPerSide ? rounded(mean(yes) - mean(no)) : null;
}

function rhoOf(points: Point[]): number | null {
  if (points.length < 7) return null;
  const rho = spearman(xs(points), ys(points));
  return rho === null ? null : rounded(rho);
}

function goalOutcome(state: InsightState, tracker: TrackerItem, rows: DayRow[], base: Base): Outcome {
  const firstUsed = firstDayUsed(state, tracker.id);
  const points: Point[] = [];
  for (const row of rows) {
    const reached = goalReached(state, tracker, firstUsed, row);
    if (row.mood !== null && reached !== null) points.push({ dayNo: row.dayNo, weekday: row.weekday, x: reached ? 1 : 0, y: row.mood });
  }
  const [yes, no] = split(points);
  const daysLeft = Math.max(0, MIN_DAYS_PER_SIDE - yes.length) + Math.max(0, MIN_DAYS_PER_SIDE - no.length);
  if (daysLeft) return { ...base, status: 'needMoreDays', days: points.length, daysLeft };
  const r = pearson(xs(points), ys(points));
  if (r === null) return { ...base, status: 'notFound', days: points.length };
  return {
    base, points, unit: 'points',
    effect: difference(points, 1)!,
    chance: chanceOf(points, r),
    effectOf: (part) => difference(part, 3),
    extra: { sides: [side(yes), side(no)] },
  };
}

/** Average mood of the days with more against the days with less, to show what rho means. Undefined when it would tell another story. */
function halvesByAmount(points: Point[], rho: number): [Side, Side] | undefined {
  const middle = xs(points).sort((a, b) => a - b)[Math.floor(points.length / 2)];
  const cuts = [(x: number) => x >= middle, (x: number) => x > middle].map((isMore) =>
    [ys(points.filter((p) => isMore(p.x))), ys(points.filter((p) => !isMore(p.x)))] as const);
  // Many equal amounts: cut on the side that gives the more even halves
  const [more, less] = cuts.sort((a, b) => Math.min(b[0].length, b[1].length) - Math.min(a[0].length, a[1].length))[0];
  if (!more.length || !less.length || (mean(more) - mean(less)) * rho <= 0) return undefined;
  return [side(more), side(less)];
}

/** lag 0: the same day · lag 1: yesterday's amount against today's mood */
function amountOutcome(state: InsightState, tracker: TrackerItem, rows: DayRow[], base: Base, lag: 0 | 1): Outcome {
  const points: Point[] = [];
  rows.forEach((row, i) => {
    const from = rows[i - lag];
    if (!from || row.dayNo - from.dayNo !== lag || row.mood === null) return;
    const x = loggedValue(state, tracker.id, from.date);
    if (x !== null) points.push({ dayNo: row.dayNo, weekday: row.weekday, x, y: row.mood });
  });
  if (points.length < MIN_PAIRS) return { ...base, status: 'needMoreDays', days: points.length, daysLeft: MIN_PAIRS - points.length };
  const rho = rhoOf(points);
  if (rho === null) return { ...base, status: 'notFound', days: points.length };
  return { base, points, unit: 'rho', effect: rho, chance: chanceOf(points, rho), effectOf: rhoOf, extra: { sides: halvesByAmount(points, rho) } };
}

function weekdayOutcome(rows: DayRow[]): Outcome {
  const base: Base = { kind: 'weekday', trackerId: null, trackerName: null };
  const days = rows.filter((r) => r.energy !== null);
  const span = days.length ? days[days.length - 1].dayNo - days[0].dayNo + 1 : 0;
  const byWeekday = [0, 1, 2, 3, 4, 5, 6]
    .map((weekday) => ({ weekday, values: days.filter((d) => d.weekday === weekday).map((d) => d.energy!) }));
  const mostRepeats = Math.max(...byWeekday.map((w) => w.values.length));
  const daysLeft = Math.max(0, MIN_WEEKS * 7 - span, (MIN_WEEKS - mostRepeats) * 7);
  if (daysLeft) return { ...base, status: 'needMoreDays', days: days.length, daysLeft };

  const lowest = byWeekday.filter((w) => w.values.length >= MIN_WEEKS).sort((a, b) => mean(a.values) - mean(b.values))[0];
  const points = days.map((d) => ({ dayNo: d.dayNo, weekday: d.weekday, x: d.weekday === lowest.weekday ? 1 : 0, y: d.energy! }));
  const r = pearson(xs(points), ys(points));
  if (r === null) return { ...base, status: 'notFound', days: days.length };
  const belowAverage = (part: Point[]) => {
    const [low] = split(part);
    return low.length >= 2 ? rounded(mean(ys(part)) - mean(low)) : null;
  };
  return {
    base, points, unit: 'points',
    effect: belowAverage(points)!,
    chance: Math.min(1, 7 * chanceOf(points, r)), // the lowest of seven days was picked
    effectOf: belowAverage,
    extra: { weekday: lowest.weekday, sides: [side(lowest.values), side(ys(points))] },
  };
}

const LEVELS: Confidence[] = ['unsure', 'emerging', 'clear'];
const SIZES: Strength[] = ['small', 'medium', 'large'];

function judge(c: Candidate, testCount: number): FoundInsight | NotFound {
  const { base, points, effect, unit } = c;
  const minimum = unit === 'rho' ? MIN_RHO : MIN_POINTS;
  const chance = Math.min(1, c.chance * testCount);
  if (Math.abs(effect) < minimum || chance >= MAX_CHANCE) return { ...base, status: 'notFound', days: points.length };

  const middle = Math.floor(points.length / 2);
  const firstHalf = c.effectOf(points.slice(0, middle));
  const secondHalf = c.effectOf(points.slice(middle));
  const checkWorkdays = base.kind !== 'weekday';
  const weekdaysOnly = checkWorkdays ? c.effectOf(points.filter(isWorkday)) : null;

  let level = points.length >= CLEAR_DAYS ? 2 : 1;
  // A check that cannot be made is not held against the insight, but it can never be "clear"
  if (firstHalf === null || secondHalf === null || (checkWorkdays && weekdaysOnly === null)) level = Math.min(level, 1);
  if (firstHalf !== null && secondHalf !== null && firstHalf * secondHalf <= 0) level--;
  if (weekdaysOnly !== null && weekdaysOnly * Math.sign(effect) < minimum) level--;

  return {
    ...base,
    status: 'found',
    days: points.length,
    effect,
    strength: SIZES[STRENGTH_FROM[unit].filter((from) => Math.abs(effect) >= from).length],
    confidence: LEVELS[Math.max(0, level)],
    numbers: { chance, firstHalf, secondHalf, weekdaysOnly, ...c.extra },
  };
}

/**
 * Every insight the data can answer, in a fixed order. `days` are ISO dates; today itself is never used.
 * Give it at least 90 days when there are that many: a short range may never reach the minimums.
 */
export function computeInsights(state: InsightState, days: string[], today: string): Insight[] {
  const rows = buildDailyTable(state, days, today);
  const outcomes: Outcome[] = [
    // Self-rated energy is a feeling too: it would "explain" mood strongly and say nothing new
    ...state.trackers.filter((t) => t.id !== 'energy').flatMap((tracker) => {
      const base = (kind: InsightKind): Base => ({ kind, trackerId: tracker.id, trackerName: tracker.name });
      return [
        goalOutcome(state, tracker, rows, base('goal')),
        amountOutcome(state, tracker, rows, base('amount'), 0),
        amountOutcome(state, tracker, rows, base('yesterday'), 1),
      ];
    }),
    weekdayOutcome(rows),
  ];
  const testCount = outcomes.filter((o) => 'points' in o).length;
  return outcomes.map((o) => ('points' in o ? judge(o, testCount) : o));
}

/** The insights worth showing: sure enough, best first, one per tracker. */
export function topInsights(insights: Insight[], limit = 3): FoundInsight[] {
  const timesMinimum = (i: FoundInsight) => Math.abs(i.effect) / (i.kind === 'amount' || i.kind === 'yesterday' ? MIN_RHO : MIN_POINTS);
  const seen = new Set<string | null>();
  return insights
    .filter((i): i is FoundInsight => i.status === 'found' && i.confidence !== 'unsure')
    .sort((a, b) =>
      LEVELS.indexOf(b.confidence) - LEVELS.indexOf(a.confidence)
      || SIZES.indexOf(b.strength) - SIZES.indexOf(a.strength)
      || timesMinimum(b) - timesMinimum(a))
    .filter((i) => !seen.has(i.trackerId) && seen.add(i.trackerId))
    .slice(0, limit);
}
