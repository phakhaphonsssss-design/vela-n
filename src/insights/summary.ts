// Plain counts for the summary page and the month card. Pure. Days without data are left out, never counted as 0.
import { EMOTION_BY_ID } from '../data/emotions';
import { addDaysISO } from '../utils/dates';
import { loggedValue, buildDailyTable, type InsightState } from './dailyTable';
import { computeInsights, topInsights } from './engine';
import { mean } from './stats';
import { insightEvidence, insightSentence } from './text';

export interface RangeSummary {
  days: number;
  /** Days with any mood or tracker value. */
  loggedDays: number;
  moodDays: number;
  mood: number | null;
  sleepDays: number;
  sleep: number | null;
  restDays: number;
  habits: { id: string; name: string; goalDays: number }[];
  /** Most frequent first. */
  emotions: { th: string; emoji: string; count: number }[];
}

const average = (xs: number[]) => (xs.length ? mean(xs) : null);

/** Today counts here (it is only a count); days after today do not. */
export function summarizeDays(state: InsightState, days: string[], today: string): RangeSummary {
  const rows = buildDailyTable(state, days, addDaysISO(today, 1));
  const values = (id: string) => rows.map((r) => loggedValue(state, id, r.date)).filter((v): v is number => v !== null);
  const moods = rows.map((r) => r.mood).filter((m): m is number => m !== null);
  const sleep = values('sleep');

  const counts = new Map<string, number>();
  for (const r of rows) {
    for (const m of state.moods[r.date] ?? []) {
      const id = m.emotionId ?? m.emoId ?? '';
      if (EMOTION_BY_ID[id]) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return {
    days: rows.length,
    loggedDays: rows.filter((r) => r.mood !== null || Object.values(state.logs[r.date] ?? {}).some((v) => Number(v) > 0)).length,
    moodDays: moods.length,
    mood: average(moods),
    sleepDays: sleep.length,
    sleep: average(sleep),
    restDays: rows.filter((r) => r.isRest).length,
    habits: state.trackers.map((t) => ({ id: t.id, name: t.name, goalDays: values(t.id).filter((v) => v >= t.target).length })),
    emotions: [...counts].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ th: EMOTION_BY_ID[id].th, emoji: EMOTION_BY_ID[id].emoji, count })),
  };
}

/** The 90 days insights are always computed from, whatever range the page shows. */
export const INSIGHT_DAYS = 90;
export const insightsFor = (state: InsightState, today: string) =>
  computeInsights(state, Array.from({ length: INSIGHT_DAYS }, (_, i) => addDaysISO(today, i - INSIGHT_DAYS)), today);

export interface MonthCard {
  title: string;
  summary: RangeSummary;
  insight: { sentence: string; evidence: string } | null;
}

/** Everything the shared picture says. Only counts, tracker names and emotion names: never notes, wins, captions or tasks. */
export function buildMonthCard(state: InsightState, today: string): MonthCard {
  const days = Array.from({ length: Number(today.slice(8)) }, (_, i) => `${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`);
  const [best] = topInsights(insightsFor(state, today), 1);
  return {
    title: new Date(`${today}T12:00:00`).toLocaleDateString('th-TH', { month: 'long', year: 'numeric' }),
    summary: summarizeDays(state, days, today),
    insight: best ? { sentence: insightSentence(best), evidence: insightEvidence(best) } : null,
  };
}
