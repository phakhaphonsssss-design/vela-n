// Which recurring routines show up on a given day. Pure: used by the to-do lists and calendar.
import { parseDateISO } from './dates';

export function doesRoutineApplyOnDate(routine: { recurrence?: string; monthDay?: string; anchorDate?: string }, dateStr: string) {
  const dt = parseDateISO(dateStr);
  const dayOfWeek = dt.getDay(); // 0 Sun .. 6 Sat
  if (routine.recurrence === 'daily') return true;
  if (routine.recurrence === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
  if (routine.recurrence === 'weekends') return dayOfWeek === 0 || dayOfWeek === 6;
  if (routine.recurrence === 'yearly') {
    const targetMonthDay = routine.monthDay || (routine.anchorDate ? routine.anchorDate.slice(5, 10) : '');
    return targetMonthDay === dateStr.slice(5, 10);
  }
  return true;
}
