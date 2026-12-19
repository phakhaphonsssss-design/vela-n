// One row per day for the insight engine. Missing data stays null, it is never filled in.
import { EMOTION_BY_ID } from '../data/emotions';
import type { MoodCheckInEntry, TrackerItem } from '../utils/lifeMetrics';
import { parseDateISO } from '../utils/dates';
import { mean } from './stats';

export interface InsightState {
  trackers: TrackerItem[];
  logs: Record<string, Record<string, number>>;
  moods: Record<string, MoodCheckInEntry[]>;
  restDays?: string[];
}

export interface DayRow {
  date: string;
  /** Whole days since 1970, so neighbours differ by exactly 1. */
  dayNo: number;
  /** 0 = Sunday */
  weekday: number;
  mood: number | null;
  energy: number | null;
  isRest: boolean;
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/** A logged amount; 0 and missing both mean "not logged". */
export function loggedValue(state: InsightState, trackerId: string, date: string): number | null {
  const v = Number(state.logs[date]?.[trackerId]);
  return v > 0 ? v : null;
}

/** Rows in date order, without today: an unfinished day would look like a day of missed goals. */
export function buildDailyTable(state: InsightState, days: string[], today: string): DayRow[] {
  const rest = new Set(state.restDays ?? []);
  return [...new Set(days)].filter((d) => d < today).sort().map((date) => {
    const emotions = (state.moods[date] ?? []).map((m) => EMOTION_BY_ID[m.emotionId ?? m.emoId ?? '']).filter(Boolean);
    return {
      date,
      dayNo: dayNumber(date),
      weekday: parseDateISO(date).getDay(),
      mood: emotions.length ? mean(emotions.map((e) => e.valence)) : null,
      energy: emotions.length ? mean(emotions.map((e) => e.energy)) : null,
      isRest: rest.has(date),
    };
  });
}

export function firstDayUsed(state: InsightState, trackerId: string): string | null {
  return Object.keys(state.logs).filter((d) => loggedValue(state, trackerId, d) !== null).sort()[0] ?? null;
}

/**
 * Did the day reach the goal? null = unknown.
 * People rarely type 0, so a day with other things logged counts as "not reached", from the first day this tracker
 * was ever used. Sleep is the exception: nobody sleeps 0 hours, so an empty value only means it was not logged.
 */
export function goalReached(state: InsightState, tracker: TrackerItem, firstUsed: string | null, row: DayRow): boolean | null {
  if (row.isRest) return null;
  const v = loggedValue(state, tracker.id, row.date);
  if (v !== null) return v >= tracker.target;
  if (tracker.id === 'sleep' || !firstUsed || row.date < firstUsed) return null;
  return Object.values(state.logs[row.date] ?? {}).some((x) => Number(x) > 0) ? false : null;
}
