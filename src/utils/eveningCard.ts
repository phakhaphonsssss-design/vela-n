// When the quiet evening card ("how was today?") shows on the today page. Pure.
import { formatDateISO } from './dates';

const EVENING_HOUR = 20;

export function shouldShowEveningCard({ now, selectedDate, moodCountToday, skippedDay }: {
  now: Date;
  selectedDate: string;
  moodCountToday: number;
  /** The day the user last pressed "not today". */
  skippedDay: string | null;
}): boolean {
  const today = formatDateISO(now);
  return now.getHours() >= EVENING_HOUR && selectedDate === today && moodCountToday === 0 && skippedDay !== today;
}
