import {
  addDaysISO,
  clampWeeklyGoal,
  parseDateISO,
  type DailyReflectionEntry,
  type MoodCheckInEntry,
  type TrackerItem,
} from './lifeMetrics';

export interface FlexibleStreakResult {
  mode: 'daily' | 'weekly';
  currentStreak: number; // consecutive days (daily mode) OR consecutive qualifying weeks (weekly mode)
  unitLabel: string; // 'วันติด' or 'สัปดาห์ติด'
  weekDone: number; // days hit in current Mon-Sun week
  weekGoal: number; // 1-7
  isProtectedByRestToday: boolean;
}

export interface WeeklyReviewSummary {
  weekStart: string;
  weekEnd: string;
  avgScore: number;
  prevAvgScore: number;
  scoreDelta: number;
  activeDays: number;
  restDaysCount: number;
  moodCheckInDays: number;
  positiveMoodRate: number; // 0-100
  topHabit: {
    name: string;
    icon: string;
    ratePct: number;
    streakText: string;
  } | null;
  highlightDay: {
    date: string;
    scorePct: number;
  } | null;
  moodCorrelationInsight: string;
  shareText: string;
}

const POSITIVE_QUADRANT_IDS = new Set(['high_pleasant', 'low_pleasant']);

function isTrackerHitOnDate(
  tracker: TrackerItem,
  logs: Record<string, Record<string, number>>,
  dateKey: string
): boolean {
  const val = Number(logs[dateKey]?.[tracker.id] || 0);
  const target = tracker.target > 0 ? tracker.target : 1;
  return val >= target * 0.8; // 80%+ counts as hitting habit consistency
}

function getMondayOfWeek(dateStr: string): string {
  const dt = parseDateISO(dateStr);
  const day = dt.getDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day;
  return addDaysISO(dateStr, diff);
}

/**
 * Calculates a flexible streak for a tracker:
 * - If weeklyGoal === 7 (daily habit): counts consecutive hit days backwards from referenceDate,
 *   skipping over Rest Days (restDays) without breaking the streak.
 * - If weeklyGoal < 7 (weekly frequency habit, e.g. 4 days/week): counts consecutive calendar weeks
 *   (Mon-Sun) that achieved `weekDone + restDaysInWeek >= weeklyGoal`, plus reports current week's progress.
 */
export function computeFlexibleStreak(
  tracker: TrackerItem,
  logs: Record<string, Record<string, number>>,
  restDays: string[],
  referenceDate: string
): FlexibleStreakResult {
  const restSet = new Set(restDays || []);
  const weekGoal = clampWeeklyGoal(tracker.weeklyGoal ?? 7);
  const weekStart = getMondayOfWeek(referenceDate);

  let weekDone = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDaysISO(weekStart, i);
    if (d > referenceDate) break;
    if (isTrackerHitOnDate(tracker, logs, d)) {
      weekDone++;
    }
  }

  const isProtectedByRestToday = restSet.has(referenceDate);

  if (weekGoal >= 7) {
    let streak = 0;
    let cursor = referenceDate;
    const hitToday = isTrackerHitOnDate(tracker, logs, cursor);

    // If not yet hit today (day still in progress) and not a rest day, start checking from yesterday
    if (!hitToday && !restSet.has(cursor)) {
      cursor = addDaysISO(cursor, -1);
    }

    for (let i = 0; i < 365; i++) {
      if (isTrackerHitOnDate(tracker, logs, cursor)) {
        streak++;
      } else if (restSet.has(cursor)) {
        // Rest day preserves streak without incrementing or breaking
      } else {
        break;
      }
      cursor = addDaysISO(cursor, -1);
    }

    return {
      mode: 'daily',
      currentStreak: streak,
      unitLabel: 'วันติด',
      weekDone,
      weekGoal: 7,
      isProtectedByRestToday,
    };
  }

  // Weekly frequency mode (e.g., 3x/week, 4x/week)
  let weekStreak = 0;
  let currentWeekQualifies = false;

  // Check current week first
  let curWeekRest = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDaysISO(weekStart, i);
    if (d > referenceDate) break;
    if (restSet.has(d)) curWeekRest++;
  }
  if (weekDone + curWeekRest >= weekGoal) {
    currentWeekQualifies = true;
    weekStreak = 1;
  }

  // Count consecutive previous full weeks
  let prevWeekStart = addDaysISO(weekStart, -7);
  for (let w = 0; w < 52; w++) {
    let hits = 0;
    let rests = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDaysISO(prevWeekStart, i);
      if (isTrackerHitOnDate(tracker, logs, d)) hits++;
      else if (restSet.has(d)) rests++;
    }
    if (hits + rests >= weekGoal && hits > 0) {
      weekStreak++;
      prevWeekStart = addDaysISO(prevWeekStart, -7);
    } else {
      break;
    }
  }

  // If current week hasn't finished yet, keep previous completed weeks streak intact
  if (!currentWeekQualifies && weekStreak === 0) {
    weekStreak = 0;
  }

  return {
    mode: 'weekly',
    currentStreak: weekStreak,
    unitLabel: 'สัปดาห์ติด',
    weekDone,
    weekGoal,
    isProtectedByRestToday,
  };
}

export function formatStreakBadgeText(streak: FlexibleStreakResult): string {
  if (streak.mode === 'weekly') {
    if (streak.currentStreak > 0) {
      return `🔥 ${streak.currentStreak} สัปดาห์ติด · ${streak.weekDone}/${streak.weekGoal} วัน`;
    }
    return `สัปดาห์นี้ ${streak.weekDone}/${streak.weekGoal} วัน`;
  }
  if (streak.currentStreak > 0) {
    return `🔥 ${streak.currentStreak} วันติด`;
  }
  return streak.isProtectedByRestToday ? '🛌 วันพัก (คงสถิติ)' : 'เริ่มสะสมวันแรก';
}

function getDayAveragePct(
  trackers: TrackerItem[],
  logs: Record<string, Record<string, number>>,
  dateKey: string
): number {
  if (!trackers.length) return 0;
  let sum = 0;
  for (const tr of trackers) {
    const val = Number(logs[dateKey]?.[tr.id] || 0);
    sum += Math.min(1, val / (tr.target || 1));
  }
  return Math.round((sum / trackers.length) * 100);
}

function isMoodEntryPositive(
  entry: MoodCheckInEntry,
  positiveEmoIds?: Set<string>
): boolean {
  if (typeof entry.quadrant === 'string' && POSITIVE_QUADRANT_IDS.has(entry.quadrant)) {
    return true;
  }
  const eid = typeof entry.emotionId === 'string' ? entry.emotionId : typeof entry.emoId === 'string' ? entry.emoId : '';
  if (positiveEmoIds && eid) {
    return positiveEmoIds.has(eid);
  }
  return false;
}

/**
 * Builds a rich 7-day Weekly Review comparing the last 7 days ending on `referenceDate`
 * against the preceding 7 days, including habit-mood correlations and a shareable Thai summary.
 */
export function buildWeeklyReview(params: {
  trackers: TrackerItem[];
  logs: Record<string, Record<string, number>>;
  moods: Record<string, MoodCheckInEntry[]>;
  reflections: Record<string, DailyReflectionEntry>;
  restDays: string[];
  referenceDate: string;
  positiveEmoIds?: Set<string>;
}): WeeklyReviewSummary {
  const { trackers, logs, moods, restDays, referenceDate, positiveEmoIds } = params;
  const restSet = new Set(restDays || []);
  const weekStart = addDaysISO(referenceDate, -6);
  const weekEnd = referenceDate;

  const curDates: string[] = [];
  const prevDates: string[] = [];
  for (let i = 6; i >= 0; i--) curDates.push(addDaysISO(referenceDate, -i));
  for (let i = 13; i >= 7; i--) prevDates.push(addDaysISO(referenceDate, -i));

  let curScoreSum = 0;
  let prevScoreSum = 0;
  let activeDays = 0;
  let restDaysCount = 0;
  let moodCheckInDays = 0;
  let positiveMoodCount = 0;
  let totalMoodCount = 0;
  let highlightDay: { date: string; scorePct: number } | null = null;

  for (const d of curDates) {
    const score = getDayAveragePct(trackers, logs, d);
    curScoreSum += score;
    if (score > 0) activeDays++;
    if (restSet.has(d)) restDaysCount++;
    if (score > 0 && (!highlightDay || score > highlightDay.scorePct)) {
      highlightDay = { date: d, scorePct: score };
    }
    const dayMoods = moods[d] || [];
    if (dayMoods.length > 0) {
      moodCheckInDays++;
      for (const m of dayMoods) {
        totalMoodCount++;
        if (isMoodEntryPositive(m, positiveEmoIds)) positiveMoodCount++;
      }
    }
  }

  for (const d of prevDates) {
    prevScoreSum += getDayAveragePct(trackers, logs, d);
  }

  const avgScore = Math.round(curScoreSum / 7);
  const prevAvgScore = Math.round(prevScoreSum / 7);
  const scoreDelta = avgScore - prevAvgScore;
  const positiveMoodRate = totalMoodCount > 0 ? Math.round((positiveMoodCount / totalMoodCount) * 100) : 0;

  // Top performing habit this week
  let topHabit: WeeklyReviewSummary['topHabit'] = null;
  for (const tr of trackers) {
    let pctSum = 0;
    for (const d of curDates) {
      const val = Number(logs[d]?.[tr.id] || 0);
      pctSum += Math.min(100, Math.round((val / (tr.target || 1)) * 100));
    }
    const ratePct = Math.round(pctSum / 7);
    if (ratePct > 0 && (!topHabit || ratePct > topHabit.ratePct)) {
      const st = computeFlexibleStreak(tr, logs, restDays, referenceDate);
      topHabit = {
        name: tr.name,
        icon: tr.icon,
        ratePct,
        streakText: formatStreakBadgeText(st),
      };
    }
  }

  // Habit <-> Positive Mood correlation across last 14 days
  const all14 = [...prevDates, ...curDates];
  let bestCorr: { tracker: TrackerItem; lift: number; posWith: number } | null = null;
  for (const tr of trackers) {
    let withHit = 0;
    let withPos = 0;
    let withoutHit = 0;
    let withoutPos = 0;
    for (const d of all14) {
      const dayMoods = moods[d] || [];
      if (!dayMoods.length) continue;
      const dayPos = dayMoods.some((m) => isMoodEntryPositive(m, positiveEmoIds));
      if (isTrackerHitOnDate(tr, logs, d)) {
        withHit++;
        if (dayPos) withPos++;
      } else {
        withoutHit++;
        if (dayPos) withoutPos++;
      }
    }
    if (withHit >= 2 && withoutHit >= 1) {
      const rateWith = Math.round((withPos / withHit) * 100);
      const rateWithout = Math.round((withoutPos / withoutHit) * 100);
      const lift = rateWith - rateWithout;
      if (lift > 5 && (!bestCorr || lift > bestCorr.lift)) {
        bestCorr = { tracker: tr, lift, posWith: rateWith };
      }
    }
  }

  const moodCorrelationInsight = bestCorr
    ? `วันที่ทำ "${bestCorr.tracker.icon} ${bestCorr.tracker.name}" ครบเป้า อารมณ์เชิงบวกสูงถึง ${bestCorr.posWith}% (สูงกว่าวันทั่วไป +${bestCorr.lift}%)`
    : moodCheckInDays > 0
      ? `เช็คอินอารมณ์ไปแล้ว ${moodCheckInDays}/7 วัน (อารมณ์เชิงบวก ${positiveMoodRate}%) บันทึกแทร็กเกอร์คู่กันอีก 2–3 วันเพื่อดูความสัมพันธ์เชิงลึก`
      : 'เช็คอินอารมณ์คู่กับแทร็กเกอร์ในสัปดาห์นี้ เพื่อให้ระบบค้นหาว่านิสัยไหนช่วยให้อารมณ์คุณดีที่สุด';

  const deltaSign = scoreDelta > 0 ? `+${scoreDelta}%` : `${scoreDelta}%`;
  const shareLines = [
    `📊 สรุปสัปดาห์ VELA (${weekStart} ถึง ${weekEnd})`,
    `• คะแนนสมดุลเฉลี่ย: ${avgScore}% (${deltaSign} เทียบสัปดาห์ก่อน)`,
    `• วันที่บันทึกต่อเนื่อง: ${activeDays}/7 วัน${restDaysCount > 0 ? ` (วันพัก ${restDaysCount} วัน)` : ''}`,
    topHabit ? `• นิสัยเด่นประจำสัปดาห์: ${topHabit.icon} ${topHabit.name} (${topHabit.ratePct}%)` : '',
    moodCheckInDays > 0 ? `• เช็คอินอารมณ์: ${moodCheckInDays}/7 วัน (เชิงบวก ${positiveMoodRate}%)` : '',
    `💡 ${moodCorrelationInsight}`,
  ].filter(Boolean);

  return {
    weekStart,
    weekEnd,
    avgScore,
    prevAvgScore,
    scoreDelta,
    activeDays,
    restDaysCount,
    moodCheckInDays,
    positiveMoodRate,
    topHabit,
    highlightDay,
    moodCorrelationInsight,
    shareText: shareLines.join('\n'),
  };
}
