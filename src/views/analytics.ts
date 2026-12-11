// Analytics view: KPIs, spider/trend/habit/mood/to-do charts over a date range.
import type { AppCtx } from '../appContext';
import Chart from 'chart.js/auto';
import { EMOTION_BY_ID } from '../data/emotions';
import { getTodayISO, addDaysISO, formatDateISO, parseDateISO } from '../utils/dates';

let ctx: AppCtx;

export function initAnalyticsView(appCtx: AppCtx) {
  ctx = appCtx;
}

let chartSpider = null;
let chartTrends = null;
let chartMoodDist = null;
let chartHabitRates = null;
let chartTodoCats = null;

function getDatesBetweenISO(startStr, endStr) {
  let s = startStr <= endStr ? startStr : endStr;
  let e = startStr <= endStr ? endStr : startStr;
  const result = [];
  let curr = s;
  let guard = 0;
  while (curr <= e && guard < 366) {
    result.push(curr);
    curr = addDaysISO(curr, 1);
    guard++;
  }
  return result.length ? result : [getTodayISO()];
}

export function renderAnalyticsCharts() {
  const isDark = document.documentElement.classList.contains('dark');
  const textColor = isDark ? '#A1A1AA' : '#71717A';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 24, 27, 0.08)';
  const angleLineColor = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(24, 24, 27, 0.14)';

  // Sync Custom Date Inputs
  if (!ctx.state.analyticsStartDate) ctx.state.analyticsStartDate = addDaysISO(getTodayISO(), -13);
  if (!ctx.state.analyticsEndDate) ctx.state.analyticsEndDate = getTodayISO();

  const startInput = document.getElementById('inputAnalyticsStartDate') as HTMLInputElement;
  const endInput = document.getElementById('inputAnalyticsEndDate') as HTMLInputElement;
  if (startInput) startInput.value = ctx.state.analyticsStartDate;
  if (endInput) endInput.value = ctx.state.analyticsEndDate;

  // Highlight active preset button
  document.querySelectorAll('.analytics-preset-btn').forEach(btn => {
    const isMatch = btn.getAttribute('data-analytics-preset') === String(ctx.state.analyticsPreset || '');
    btn.className = isMatch
      ? 'analytics-preset-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-sm'
      : 'analytics-preset-btn px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-500 dark:text-zinc-400';
  });

  const rangeDates = getDatesBetweenISO(ctx.state.analyticsStartDate, ctx.state.analyticsEndDate);
  const numDays = rangeDates.length;

  const subEl = document.getElementById('trendRangeSubtitle');
  if (subEl) {
    subEl.textContent = `ช่วงวันที่ ${rangeDates[0]} ถึง ${rangeDates[rangeDates.length - 1]} (รวม ${numDays} วัน)`;
  }

  // Populate dynamic tracker metric options in selectChartMetric
  const metricSelect = document.getElementById('selectChartMetric') as HTMLSelectElement;
  if (metricSelect) {
    const prevVal = metricSelect.value || 'all';
    metricSelect.innerHTML = `<option value="all">แสดงภาพรวมทุกหัวข้อหลัก</option>` +
      ctx.state.trackers.map(t => `<option value="${t.id}">${t.icon} ${t.name} (${t.unit})</option>`).join('');
    if ([...metricSelect.options].some(o => o.value === prevVal)) {
      metricSelect.value = prevVal;
    }
  }

  // Compute KPIs over selected custom range
  let totalSleep = 0;
  let sleepLoggedDays = 0;
  let totalHitRatio = 0;
  let anyLoggedDaysCount = 0;
  let moodLoggedDays = 0;

  rangeDates.forEach(d => {
    const dayLog = ctx.state.logs[d] || {};
    const hasAnyTrackerVal = Object.values(dayLog).some(v => Number(v) > 0);
    if (hasAnyTrackerVal) anyLoggedDaysCount++;

    if (Number(dayLog.sleep || 0) > 0) {
      totalSleep += Number(dayLog.sleep);
      sleepLoggedDays++;
    }
    if (ctx.state.moods[d] && ctx.state.moods[d].length > 0) {
      moodLoggedDays++;
    }

    let dayRatio = 0;
    ctx.state.trackers.forEach(tr => {
      const v = Number(dayLog[tr.id] || 0);
      dayRatio += Math.min(1, v / (tr.target || 1));
    });
    totalHitRatio += ctx.state.trackers.length ? dayRatio / ctx.state.trackers.length : 0;
  });

  const avgSleep = sleepLoggedDays > 0 ? (totalSleep / sleepLoggedDays).toFixed(1) : '0.0';
  const avgConsistency = Math.round((totalHitRatio / numDays) * 100);
  const todayTasks = ctx.getCombinedTasksForDate(ctx.state.selectedDate);
  const todayDone = todayTasks.filter(t => t.completed).length;

  const loggedBadge = document.getElementById('trendLoggedDaysBadge');
  if (loggedBadge) loggedBadge.textContent = `มีข้อมูลบันทึกจริง ${anyLoggedDaysCount}/${numDays} วันในช่วงนี้`;

  const kpiContainer = document.getElementById('statsKpiGrid');
  if (kpiContainer) {
    // Compute Real Correlation & Behavioral Insights over rangeDates
    const insightsEl = document.getElementById('correlationInsightsGrid');
    if (insightsEl) {
      let goodSleepMoodSum = 0, goodSleepMoodCnt = 0;
      let lowSleepMoodSum = 0, lowSleepMoodCnt = 0;
      let bestDayStr = '', bestDayScore = -1;
      const factorFreq: Record<string, number> = {};

      rangeDates.forEach(d => {
        const dl = ctx.state.logs[d] || {};
        const slp = Number(dl.sleep || 0);
        const mList = ctx.state.moods[d] || [];
        const emo = mList.length ? EMOTION_BY_ID[mList[mList.length - 1].emotionId] : null;
        if (slp > 0 && emo) {
          if (slp >= 7) { goodSleepMoodSum += emo.valence * 20; goodSleepMoodCnt++; }
          else { lowSleepMoodSum += emo.valence * 20; lowSleepMoodCnt++; }
        }

        let dScore = 0;
        ctx.state.trackers.forEach(tr => {
          dScore += Math.min(1, Number(dl[tr.id] || 0) / (tr.target || 1));
        });
        if (dScore > bestDayScore && dScore > 0) {
          bestDayScore = dScore;
          bestDayStr = d;
        }

        const ref = (ctx.state.reflections && ctx.state.reflections[d]) || {};
        (ref.factors || []).forEach(f => {
          factorFreq[f] = (factorFreq[f] || 0) + 1;
        });
      });

      const sleepInsightText = (goodSleepMoodCnt > 0 && lowSleepMoodCnt > 0)
        ? `วันที่คุณนอนครบ 7+ ชม. มีคะแนนอารมณ์บวกเฉลี่ย ${Math.round(goodSleepMoodSum / goodSleepMoodCnt)}% เทียบกับวันนอนน้อย (${Math.round(lowSleepMoodSum / lowSleepMoodCnt)}%)`
        : (sleepLoggedDays > 0 ? `คุณบันทึกการนอนแล้ว ${sleepLoggedDays} วัน เฉลี่ย ${avgSleep} ชม./วัน ลองเช็คอินอารมณ์คู่กันเพื่อดูความสัมพันธ์` : 'เริ่มบันทึกชั่วโมงการนอนและเช็คอินอารมณ์เพื่อดูว่าเวลานอนส่งผลต่ออารมณ์ของคุณอย่างไร');

      const bestDayText = bestDayStr
        ? `วันที่คุณทำตามเป้าหมายได้สมบูรณ์ที่สุดในช่วงนี้คือวันที่ ${bestDayStr} (${Math.round((bestDayScore / (ctx.state.trackers.length || 1)) * 100)}% ของเป้าหมายทั้งหมด)`
        : 'ยังไม่มีข้อมูลแทร็กเกอร์ในช่วงเวลานี้ กดบวกหรือกดปุ่ม "ครบเป้า" ในหน้าแรกเพื่อเริ่มสะสมสถิติ';

      const topFactors = Object.entries(factorFreq).sort((a, b) => b[1] - a[1]);
      const factorText = topFactors.length > 0
        ? `ปัจจัยที่คุณทำบ่อยที่สุดในช่วงนี้คือ "${topFactors[0][0]}" (${topFactors[0][1]} วัน)`
        : 'แตะเลือกปัจจัยแวดล้อมในหน้าแรก (เช่น รับแสงแดดเช้า, งดจอก่อนนอน) เพื่อค้นหาพฤติกรรมที่ส่งเสริมวันดีๆ ของคุณ';

      insightsEl.innerHTML = `
        <div class="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-800/60 space-y-1">
          <span class="text-xs font-bold text-indigo-700 dark:text-indigo-300">😴 ความสัมพันธ์การนอน & อารมณ์</span>
          <p class="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">${sleepInsightText}</p>
        </div>
        <div class="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/60 space-y-1">
          <span class="text-xs font-bold text-emerald-700 dark:text-emerald-300">🏆 วันที่สมดุลสูงสุด</span>
          <p class="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">${bestDayText}</p>
        </div>
        <div class="p-3.5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/60 space-y-1">
          <span class="text-xs font-bold text-amber-700 dark:text-amber-300">☀️ ปัจจัยแวดล้อมเด่น</span>
          <p class="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">${factorText}</p>
        </div>
      `;
    }

    kpiContainer.innerHTML = `
      <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
        <span class="text-[11px] font-mono uppercase text-zinc-400">ค่าเฉลี่ยการนอน</span>
        <p class="text-2xl font-bold font-mono mt-1">${avgSleep} ชม./วัน</p>
        <p class="text-xs text-indigo-600 dark:text-indigo-400 mt-1">บันทึกการนอนแล้ว ${sleepLoggedDays}/${numDays} วัน</p>
      </div>
      <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
        <span class="text-[11px] font-mono uppercase text-zinc-400">คะแนนสมดุลชีวิตเฉลี่ย (${numDays} วัน)</span>
        <p class="text-2xl font-bold font-mono mt-1">${avgConsistency}%</p>
        <p class="text-xs text-emerald-600 dark:text-emerald-400 mt-1">คำนวณจาก ${ctx.state.trackers.length} มิติบน Spider Graph</p>
      </div>
      <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
        <span class="text-[11px] font-mono uppercase text-zinc-400">เช็คอินอารมณ์ในช่วงเวลา</span>
        <p class="text-2xl font-bold font-mono mt-1">${moodLoggedDays}/${numDays} วัน</p>
        <p class="text-xs text-amber-600 dark:text-amber-400 mt-1">ระบบ 4 โซน How We Feel</p>
      </div>
      <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
        <span class="text-[11px] font-mono uppercase text-zinc-400">To-Do ของวันที่เลือก (${ctx.state.selectedDate})</span>
        <p class="text-2xl font-bold font-mono mt-1">${todayDone}/${todayTasks.length} เสร็จ</p>
        <p class="text-xs text-rose-600 dark:text-rose-400 mt-1">รวมงานรายวันและกิจวัตรซ้ำ</p>
      </div>
    `;
  }

  if (!Chart) return;

  // ---------------------------------------------------------
  // CHART 1: SPIDER GRAPH (WHEEL OF LIFE RADAR CHART)
  // Inspired by user's multi-polygon purple/blue Spider Graph reference
  // ---------------------------------------------------------
  const ctxSpider = document.getElementById('chartSpiderCanvas') as HTMLCanvasElement;
  if (ctxSpider) {
    if (chartSpider) chartSpider.destroy();
    const spiderType = ((document.getElementById('selectSpiderChartType') || {}) as HTMLSelectElement).value || 'radar';
    const spiderLabels = ctx.state.trackers.map(t => `${t.icon} ${t.name.split(' (')[0]}`);

    // Polygon 1: Selected Day % score (0-100%)
    const selectedDayScores = ctx.state.trackers.map(tr => {
      const val = ctx.state.logs[ctx.state.selectedDate] ? Number(ctx.state.logs[ctx.state.selectedDate][tr.id] || 0) : 0;
      return Math.min(100, Math.round((val / (tr.target || 1)) * 100));
    });

    // Polygon 2: Custom Date Range Average % score (0-100%)
    const rangeAvgScores = ctx.state.trackers.map(tr => {
      let sumPct = 0;
      rangeDates.forEach(d => {
        const val = ctx.state.logs[d] ? Number(ctx.state.logs[d][tr.id] || 0) : 0;
        sumPct += Math.min(100, (val / (tr.target || 1)) * 100);
      });
      return Math.round(sumPct / numDays);
    });

    // Polygon 3: Target Baseline (100%)
    const targetBaseline = ctx.state.trackers.map(() => 100);

    chartSpider = new (Chart as any)(ctxSpider, {
      type: spiderType,
      data: {
        labels: spiderLabels,
        datasets: [
          {
            label: `วันที่เลือก (${ctx.state.selectedDate})`,
            data: selectedDayScores,
            borderColor: '#7C3AED',
            backgroundColor: 'rgba(124, 58, 237, 0.28)',
            pointBackgroundColor: '#7C3AED',
            pointBorderColor: '#FFFFFF',
            pointRadius: 4,
            borderWidth: 2.5
          },
          {
            label: `ค่าเฉลี่ยช่วง ${numDays} วัน`,
            data: rangeAvgScores,
            borderColor: '#38BDF8',
            backgroundColor: 'rgba(56, 189, 248, 0.20)',
            pointBackgroundColor: '#38BDF8',
            pointBorderColor: '#FFFFFF',
            pointRadius: 3.5,
            borderWidth: 2
          },
          ...(spiderType === 'radar' ? [{
            label: 'เป้าหมายสมดุล (100%)',
            data: targetBaseline,
            borderColor: isDark ? 'rgba(161, 161, 170, 0.25)' : 'rgba(113, 113, 122, 0.25)',
            backgroundColor: 'transparent',
            borderDash: [4, 4],
            pointRadius: 0,
            borderWidth: 1
          }] : [])
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: textColor, font: { size: 11 }, usePointStyle: true } }
        },
        scales: spiderType === 'bar'
          ? {
              x: { ticks: { color: textColor }, grid: { color: gridColor } },
              y: { beginAtZero: true, max: 100, ticks: { color: textColor }, grid: { color: gridColor } }
            }
          : {
              r: {
                min: 0,
                max: 100,
                beginAtZero: true,
                angleLines: { color: angleLineColor },
                grid: { color: gridColor },
                pointLabels: { color: isDark ? '#E4E4E7' : '#27272A', font: { size: 11, weight: '600' } },
                ticks: { stepSize: 25, backdropColor: 'transparent', color: textColor, font: { size: 9 } }
              }
            }
      }
    });
  }

  // ---------------------------------------------------------
  // CHART 2: DYNAMIC TREND & BEHAVIOR CHART (Line / Bar / Radar)
  // ---------------------------------------------------------
  const ctxTrends = document.getElementById('chartTrendsCanvas') as HTMLCanvasElement;
  if (ctxTrends) {
    if (chartTrends) chartTrends.destroy();
    const selectedMetric = ((document.getElementById('selectChartMetric') || {}) as HTMLSelectElement).value || 'all';
    const trendChartType = ((document.getElementById('selectTrendChartType') || {}) as HTMLSelectElement).value || 'line';
    const labelsRange = rangeDates.map(d => d.slice(5));

    let datasets = [];
    if (selectedMetric === 'all') {
      const sleepSeries = rangeDates.map(d => ctx.state.logs[d] ? Number(ctx.state.logs[d].sleep || 0) : 0);
      const waterSeries = rangeDates.map(d => ctx.state.logs[d] ? Number(ctx.state.logs[d].water || 0) : 0);
      const moodSeries = rangeDates.map(d => {
        const mList = ctx.state.moods[d] || [];
        if (!mList.length) return 0;
        const emo = EMOTION_BY_ID[mList[mList.length - 1].emotionId];
        return emo ? emo.valence * 2 : 0;
      });

      datasets = [
        {
          label: 'การนอน (ชม.)',
          data: sleepSeries,
          borderColor: '#818CF8',
          backgroundColor: trendChartType === 'bar' ? 'rgba(129, 140, 248, 0.75)' : 'rgba(129, 140, 248, 0.18)',
          fill: trendChartType === 'line',
          tension: 0.35,
          borderRadius: 6
        },
        {
          label: 'การดื่มน้ำ (แก้ว)',
          data: waterSeries,
          borderColor: '#22D3EE',
          backgroundColor: trendChartType === 'bar' ? 'rgba(34, 211, 238, 0.75)' : 'rgba(34, 211, 238, 0.12)',
          fill: false,
          tension: 0.35,
          borderRadius: 6
        },
        {
          label: 'ระดับอารมณ์บวก (เต็ม 10)',
          data: moodSeries,
          borderColor: '#FBBF24',
          backgroundColor: trendChartType === 'bar' ? 'rgba(251, 191, 36, 0.75)' : 'rgba(251, 191, 36, 0.15)',
          borderDash: trendChartType === 'line' ? [4, 4] : [],
          tension: 0.35,
          borderRadius: 6
        }
      ];
    } else {
      const tr = ctx.state.trackers.find(t => t.id === selectedMetric) || ctx.state.trackers[0];
      const metricSeries = rangeDates.map(d => ctx.state.logs[d] ? Number(ctx.state.logs[d][tr.id] || 0) : 0);
      const targetLine = rangeDates.map(() => tr.target);
      datasets = [
        {
          label: `${tr.name} (${tr.unit})`,
          data: metricSeries,
          borderColor: '#10B981',
          backgroundColor: trendChartType === 'bar' ? 'rgba(16, 185, 129, 0.75)' : 'rgba(16, 185, 129, 0.22)',
          fill: trendChartType === 'line',
          tension: 0.35,
          borderRadius: 6
        },
        ...(trendChartType !== 'radar' ? [{
          label: `เป้าหมาย (${tr.target} ${tr.unit})`,
          data: targetLine,
          borderColor: '#F43F5E',
          borderDash: [5, 5],
          pointRadius: 0,
          type: 'line',
          fill: false
        }] : [])
      ];
    }

    chartTrends = new (Chart as any)(ctxTrends, {
      type: trendChartType,
      data: { labels: labelsRange, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { color: textColor, font: { size: 11 }, usePointStyle: true } } },
        scales: trendChartType === 'radar'
          ? { r: { beginAtZero: true, grid: { color: gridColor }, angleLines: { color: angleLineColor }, pointLabels: { color: textColor } } }
          : {
              x: { ticks: { color: textColor }, grid: { color: gridColor } },
              y: { beginAtZero: true, suggestedMax: 10, ticks: { color: textColor }, grid: { color: gridColor } }
            }
      }
    });
  }

  // ---------------------------------------------------------
  // CHART 3: HABIT COMPLETION RATES (Selectable Chart Type)
  // ---------------------------------------------------------
  const ctxHabitRates = document.getElementById('chartHabitRatesCanvas') as HTMLCanvasElement;
  if (ctxHabitRates) {
    if (chartHabitRates) chartHabitRates.destroy();
    const habitSelectVal = ((document.getElementById('selectHabitChartType') || {}) as HTMLSelectElement).value || 'bar';
    const isHoriz = habitSelectVal === 'horizontalBar';
    const actualHabitType = isHoriz ? 'bar' : habitSelectVal;

    const trNames = ctx.state.trackers.map(t => `${t.icon} ${t.name.split(' (')[0]}`);
    const trPcts = ctx.state.trackers.map(tr => {
      let sumRatio = 0;
      rangeDates.forEach(d => {
        const v = ctx.state.logs[d] ? Number(ctx.state.logs[d][tr.id] || 0) : 0;
        sumRatio += Math.min(1.2, v / (tr.target || 1));
      });
      return Math.round((sumRatio / numDays) * 100);
    });

    const palette = ['#6366F1', '#10B981', '#8B5CF6', '#06B6D4', '#F59E0B', '#F43F5E', '#EC4899', '#14B8A6'];

    chartHabitRates = new (Chart as any)(ctxHabitRates, {
      type: actualHabitType,
      data: {
        labels: trNames,
        datasets: [{
          label: `% สำเร็จเฉลี่ย (${numDays} วัน)`,
          data: trPcts,
          backgroundColor: actualHabitType === 'radar' ? 'rgba(99, 102, 241, 0.25)' : palette.slice(0, trNames.length),
          borderColor: actualHabitType === 'radar' ? '#6366F1' : palette.slice(0, trNames.length),
          borderWidth: 2,
          borderRadius: actualHabitType === 'bar' ? 8 : 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: isHoriz ? 'y' : 'x',
        plugins: { legend: { display: actualHabitType !== 'bar', position: 'bottom', labels: { color: textColor, font: { size: 10 } } } },
        scales: (actualHabitType === 'radar' || actualHabitType === 'polarArea')
          ? { r: { beginAtZero: true, max: 100, grid: { color: gridColor }, angleLines: { color: angleLineColor }, pointLabels: { color: textColor, font: { size: 10 } }, ticks: { display: false } } }
          : {
              x: { beginAtZero: true, suggestedMax: 100, ticks: { color: textColor, font: { size: 10 } }, grid: { color: gridColor } },
              y: { beginAtZero: true, suggestedMax: 100, ticks: { color: textColor, font: { size: 10 } }, grid: { color: gridColor } }
            }
      }
    });
  }

  // ---------------------------------------------------------
  // CHART 4: EMOTION QUADRANT DISTRIBUTION (Selectable Chart Type)
  // ---------------------------------------------------------
  const ctxMood = document.getElementById('chartMoodDistributionCanvas') as HTMLCanvasElement;
  if (ctxMood) {
    if (chartMoodDist) chartMoodDist.destroy();
    const moodChartType = ((document.getElementById('selectMoodChartType') || {}) as HTMLSelectElement).value || 'doughnut';
    const qCounts = { high_pleasant: 0, low_pleasant: 0, high_unpleasant: 0, low_unpleasant: 0 };

    rangeDates.forEach(d => {
      const list = ctx.state.moods[d] || [];
      list.forEach(entry => {
        const emo = EMOTION_BY_ID[entry.emotionId];
        if (emo && qCounts[emo.quadrant] !== undefined) qCounts[emo.quadrant]++;
      });
    });

    const totalMoodEntries = Object.values(qCounts).reduce((a, b) => a + b, 0);

    chartMoodDist = new (Chart as any)(ctxMood, {
      type: moodChartType,
      data: {
        labels: ['พลังงานสูง-บวก', 'สงบ-บวก', 'ตึงเครียด', 'เหนื่อยล้า/ซึม'],
        datasets: [{
          label: totalMoodEntries > 0 ? 'จำนวนครั้งที่เช็คอิน' : 'ยังไม่มีข้อมูลอารมณ์ในช่วงนี้',
          data: [qCounts.high_pleasant, qCounts.low_pleasant, qCounts.high_unpleasant, qCounts.low_unpleasant],
          backgroundColor: moodChartType === 'radar'
            ? 'rgba(245, 158, 11, 0.25)'
            : ['rgba(245, 158, 11, 0.85)', 'rgba(16, 185, 129, 0.85)', 'rgba(244, 63, 94, 0.85)', 'rgba(99, 102, 241, 0.85)'],
          borderColor: ['#F59E0B', '#10B981', '#F43F5E', '#6366F1'],
          borderWidth: 2,
          borderRadius: moodChartType === 'bar' ? 8 : 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: moodChartType !== 'bar', position: 'bottom', labels: { color: textColor, font: { size: 10 } } } },
        scales: moodChartType === 'bar'
          ? {
              x: { ticks: { color: textColor, font: { size: 10 } }, grid: { color: gridColor } },
              y: { beginAtZero: true, suggestedMax: 5, ticks: { stepSize: 1, color: textColor }, grid: { color: gridColor } }
            }
          : (moodChartType === 'radar' || moodChartType === 'polarArea')
          ? { r: { beginAtZero: true, suggestedMax: 5, grid: { color: gridColor }, angleLines: { color: angleLineColor }, pointLabels: { color: textColor, font: { size: 10 } }, ticks: { display: false } } }
          : {}
      }
    });
  }

  // ---------------------------------------------------------
  // CHART 5: TODO & ROUTINE CATEGORY BREAKDOWN (Fixed visibility in Dark/Light mode!)
  // ---------------------------------------------------------
  const ctxTodoCats = document.getElementById('chartTodoCategoriesCanvas') as HTMLCanvasElement;
  if (ctxTodoCats) {
    if (chartTodoCats) chartTodoCats.destroy();
    const todoChartType = ((document.getElementById('selectTodoChartType') || {}) as HTMLSelectElement).value || 'bar';
    const cats = ['work', 'exercise', 'rest', 'study', 'personal'];
    const catLabels = ['💼 งานหลัก', '🏋️ ออกกำลังกาย', '☕ ช่วงพัก', '📚 อ่านหนังสือ', '🌱 ส่วนตัว'];

    const totalByCat = cats.map(c => {
      const routineMatches = ctx.state.routines.filter(r => r.category === c).length;
      const todoMatches = ctx.state.todos.filter(t => t.category === c).length;
      return routineMatches + todoMatches;
    });

    const doneByCat = cats.map(c => {
      const routineDone = ctx.state.routines.filter(r => r.category === c && r.completedDates && Object.values(r.completedDates).some(Boolean)).length;
      const todoDone = ctx.state.todos.filter(t => t.category === c && t.completed).length;
      return routineDone + todoDone;
    });

    chartTodoCats = new (Chart as any)(ctxTodoCats, {
      type: todoChartType,
      data: {
        labels: catLabels,
        datasets: todoChartType === 'doughnut'
          ? [{
              label: 'งานทั้งหมด',
              data: totalByCat,
              backgroundColor: ['#6366F1', '#10B981', '#F59E0B', '#8B5CF6', '#06B6D4'],
              borderWidth: 0
            }]
          : [
              {
                label: 'งานทั้งหมดที่ตั้งไว้',
                data: totalByCat,
                backgroundColor: 'rgba(99, 102, 241, 0.75)',
                borderColor: '#6366F1',
                borderWidth: 2,
                borderRadius: 6
              },
              {
                label: 'เช็คอินเสร็จแล้ว',
                data: doneByCat,
                backgroundColor: 'rgba(16, 185, 129, 0.85)',
                borderColor: '#10B981',
                borderWidth: 2,
                borderRadius: 6
              }
            ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: todoChartType === 'bar' ? 'y' : 'x',
        plugins: { legend: { position: 'bottom', labels: { color: textColor, font: { size: 10 } } } },
        scales: todoChartType === 'bar'
          ? {
              x: { beginAtZero: true, suggestedMax: 5, ticks: { stepSize: 1, color: textColor }, grid: { color: gridColor } },
              y: { ticks: { color: textColor, font: { size: 11 } }, grid: { color: gridColor } }
            }
          : todoChartType === 'radar'
          ? { r: { beginAtZero: true, suggestedMax: 5, grid: { color: gridColor }, angleLines: { color: angleLineColor }, pointLabels: { color: textColor, font: { size: 10 } }, ticks: { display: false } } }
          : {}
      }
    });
  }
}

export function bindAnalyticsEvents() {
  // Analytics metric & chart type selectors
  document.getElementById('selectChartMetric').addEventListener('change', renderAnalyticsCharts);
  document.getElementById('selectSpiderChartType').addEventListener('change', renderAnalyticsCharts);
  document.getElementById('selectTrendChartType').addEventListener('change', renderAnalyticsCharts);
  document.getElementById('selectHabitChartType').addEventListener('change', renderAnalyticsCharts);
  document.getElementById('selectMoodChartType').addEventListener('change', renderAnalyticsCharts);
  document.getElementById('selectTodoChartType').addEventListener('change', renderAnalyticsCharts);

  // Analytics Custom Date Range Presets & Custom Picker
  document.querySelectorAll('.analytics-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = btn.getAttribute('data-analytics-preset');
      ctx.state.analyticsPreset = preset;
      if (preset === 'this_month') {
        const dt = parseDateISO(ctx.state.selectedDate || getTodayISO());
        const firstOfMonth = new Date(dt.getFullYear(), dt.getMonth(), 1);
        ctx.state.analyticsStartDate = formatDateISO(firstOfMonth);
        ctx.state.analyticsEndDate = getTodayISO();
      } else {
        const daysCount = Number(preset) || 14;
        ctx.state.analyticsEndDate = ctx.state.selectedDate || getTodayISO();
        ctx.state.analyticsStartDate = addDaysISO(ctx.state.analyticsEndDate, -(daysCount - 1));
      }
      ctx.saveState(true);
      renderAnalyticsCharts();
    });
  });

  document.getElementById('btnApplyCustomRange').addEventListener('click', () => {
    const sVal = (document.getElementById('inputAnalyticsStartDate') as HTMLInputElement).value;
    const eVal = (document.getElementById('inputAnalyticsEndDate') as HTMLInputElement).value;
    if (sVal && eVal) {
      ctx.state.analyticsStartDate = sVal <= eVal ? sVal : eVal;
      ctx.state.analyticsEndDate = sVal <= eVal ? eVal : sVal;
      ctx.state.analyticsPreset = 'custom';
      ctx.saveState(true);
      renderAnalyticsCharts();
      ctx.showToast(`อัปเดตกราฟเป็นช่วง ${ctx.state.analyticsStartDate} ถึง ${ctx.state.analyticsEndDate}`);
    }
  });
}
