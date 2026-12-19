// Summary view: counts for the chosen range, insights from the last 90 days, one trend chart, mood over the year.
// Every number comes from src/insights; this file only draws it. One hue (focus), the rest is grey.
import type { AppCtx } from '../appContext';
import { buildDailyTable, loggedValue } from '../insights/dailyTable';
import { topInsights, type FoundInsight, type Insight, type NeedMoreDays } from '../insights/engine';
import { insightsFor, summarizeDays } from '../insights/summary';
import { CAUSE_NOTE, STRENGTH_TEXT, WEEKDAY_TEXT, insightEvidence, insightSentence } from '../insights/text';
import { getHeatmapCellHex } from '../ui/heatmapColors';
import { bindMonthCardEvents, preloadCardFonts } from '../ui/monthCard';
import { getTodayISO, addDaysISO, formatDateISO, parseDateISO } from '../utils/dates';
import { escapeHtml } from '../utils/escapeHtml';

let ctx: AppCtx;

export function initAnalyticsView(appCtx: AppCtx) {
  ctx = appCtx;
}

const byId = (id: string) => document.getElementById(id);
const one = (v: number | null) => (v === null ? '–' : v.toFixed(1));
const shortDate = (d: string) => parseDateISO(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });

function getDatesBetweenISO(startStr: string, endStr: string): string[] {
  const [start, end] = startStr <= endStr ? [startStr, endStr] : [endStr, startStr];
  const result: string[] = [];
  for (let d = start; d <= end && result.length < 366; d = addDaysISO(d, 1)) result.push(d);
  return result;
}

export function renderAnalyticsCharts() {
  const today = getTodayISO();
  if (!ctx.state.analyticsStartDate) ctx.state.analyticsStartDate = addDaysISO(today, -13);
  if (!ctx.state.analyticsEndDate) ctx.state.analyticsEndDate = today;
  (byId('inputAnalyticsStartDate') as HTMLInputElement).value = ctx.state.analyticsStartDate;
  (byId('inputAnalyticsEndDate') as HTMLInputElement).value = ctx.state.analyticsEndDate;

  document.querySelectorAll('.analytics-preset-btn').forEach(btn => {
    const isMatch = btn.getAttribute('data-analytics-preset') === String(ctx.state.analyticsPreset || '');
    btn.setAttribute('aria-pressed', String(isMatch));
    btn.className = isMatch
      ? 'analytics-preset-btn px-3 min-h-11 lg:min-h-9 rounded-lg text-xs font-bold bg-focus/10 text-focus'
      : 'analytics-preset-btn px-3 min-h-11 lg:min-h-9 rounded-lg text-xs font-medium text-ink-2';
  });

  const days = getDatesBetweenISO(ctx.state.analyticsStartDate, ctx.state.analyticsEndDate);
  byId('trendRangeSubtitle').textContent = `ช่วงวันที่ ${days[0]} ถึง ${days[days.length - 1]} (รวม ${days.length} วัน)`;
  renderOverview(days, today);
  renderInsights(today);
  renderMoodYear(today);
  renderTrend(days, today);
  preloadCardFonts();
}

// --- Overview and goals ---

function renderOverview(days: string[], today: string) {
  const s = summarizeDays(ctx.state, days, today);
  const tile = (label: string, value: string, note: string) => `
    <div>
      <p class="text-xs text-ink-2">${label}</p>
      <p class="text-[22px] leading-[1.35] font-semibold text-ink mt-1">${value}</p>
      <p class="text-xs text-ink-2">${note}</p>
    </div>`;
  byId('statsKpiGrid').innerHTML = [
    tile('บันทึกแล้ว', `${s.loggedDays} วัน`, `จาก ${s.days} วัน`),
    tile('อารมณ์เฉลี่ย', one(s.mood), s.moodDays ? `เต็ม 5 · จาก ${s.moodDays} วัน` : 'ยังไม่มีข้อมูลในช่วงนี้'),
    tile('นอนเฉลี่ย', s.sleep === null ? '–' : `${one(s.sleep)} ชม.`, s.sleepDays ? `จาก ${s.sleepDays} วัน` : 'ยังไม่มีข้อมูลในช่วงนี้'),
    tile('วันพัก', `${s.restDays} วัน`, 'ที่ตั้งไว้ในช่วงนี้'),
  ].join('');

  byId('goalDaysList').innerHTML = s.habits.map(h => `
    <li class="space-y-1" data-goal-tracker="${escapeHtml(h.id)}">
      <div class="flex justify-between gap-3 text-[13px]">
        <span class="text-ink truncate">${escapeHtml(h.name)}</span>
        <span class="text-ink-2 tabular-nums whitespace-nowrap">${h.goalDays} จาก ${s.days} วัน</span>
      </div>
      <div class="h-2 rounded-r bg-paper" aria-hidden="true"><div class="h-2 rounded-r bg-focus" style="width:${s.days ? (h.goalDays / s.days) * 100 : 0}%"></div></div>
    </li>`).join('') || '<li class="text-[13px] text-ink-2">ยังไม่มีหัวข้อ เพิ่มได้ที่หน้านิสัย</li>';
}

// --- Insights ---

/** Names of the two averages compared in the small picture. */
function sideLabels(i: FoundInsight): [string, string] {
  switch (i.kind) {
    case 'goal': return ['วันที่ถึงเป้า', 'วันที่ไม่ถึง'];
    case 'amount': return ['ครึ่งที่มากกว่า', 'ครึ่งที่น้อยกว่า'];
    case 'yesterday': return ['หลังวันที่มากกว่า', 'หลังวันที่น้อยกว่า'];
    case 'weekday': return [WEEKDAY_TEXT[i.numbers.weekday!], 'ทุกวันรวมกัน'];
  }
}

/** Two averages as dots on the 1-5 scale. */
function dotComparison(i: FoundInsight): string {
  if (!i.numbers.sides) return '';
  const labels = sideLabels(i);
  const rows = i.numbers.sides.map((side, k) => `
    <div class="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-2 text-xs">
      <span class="text-ink-2">${labels[k]}</span>
      <span class="relative h-4" aria-hidden="true">
        <span class="absolute inset-x-0 top-1/2 h-px bg-line"></span>
        <span class="absolute top-1/2 w-3 h-3 -mt-1.5 -ml-1.5 rounded-full ${k ? 'bg-ink-2' : 'bg-focus'}" style="left:${((side.mean - 1) / 4) * 100}%"></span>
      </span>
      <span class="text-ink font-medium tabular-nums text-right">${one(side.mean)}</span>
    </div>`).join('');
  return `<div class="space-y-1">${rows}
    <div class="grid grid-cols-[7.5rem_1fr_2rem] gap-2 text-xs text-ink-2" aria-hidden="true"><span></span><span class="flex justify-between"><span>1</span><span>5</span></span><span></span></div>
  </div>`;
}

function numbersTable(i: FoundInsight): string {
  const n = i.numbers;
  const isRho = i.kind === 'amount' || i.kind === 'yesterday';
  const effect = (v: number | null) => (v === null ? 'ข้อมูลไม่พอ' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(isRho ? 2 : 1)}`);
  const labels = sideLabels(i);
  const rows: [string, string][] = [
    ...(n.sides ?? []).map((side, k): [string, string] => [labels[k], `เฉลี่ย ${side.mean.toFixed(2)} (${side.days} วัน)`]),
    [isRho ? 'ความสัมพันธ์ (Spearman ρ)' : 'ต่างกัน (คะแนน)', `${effect(i.effect)} · ขนาด${STRENGTH_TEXT[i.strength]}`],
    ['เฉพาะครึ่งแรกของช่วง', effect(n.firstHalf)],
    ['เฉพาะครึ่งหลังของช่วง', effect(n.secondHalf)],
    ...(i.kind === 'weekday' ? [] : [['เฉพาะจันทร์–ศุกร์', effect(n.weekdaysOnly)] as [string, string]]),
    ['โอกาสที่เป็นเรื่องบังเอิญ', n.chance < 0.001 ? 'น้อยกว่า 0.1%' : `${(n.chance * 100).toFixed(1)}%`],
  ];
  return rows.map(([k, v]) => `<div class="flex justify-between gap-3 py-1.5 border-b border-line last:border-0"><dt class="text-ink-2">${k}</dt><dd class="text-ink tabular-nums text-right">${v}</dd></div>`).join('');
}

function insightCard(i: FoundInsight): string {
  return `
    <article class="p-4 rounded-2xl border border-line space-y-3" data-insight="${i.kind}" data-effect="${i.effect}" data-days="${i.days}">
      <h4 class="text-[15px] leading-[1.6] font-medium text-ink">${escapeHtml(insightSentence(i))}</h4>
      ${dotComparison(i)}
      <p class="text-xs text-ink-2">${insightEvidence(i)}</p>
      <details class="text-xs" data-insight-details="${i.kind}:${escapeHtml(i.trackerId)}">
        <summary class="min-h-11 flex items-center cursor-pointer text-focus font-medium">ดูตัวเลขที่ใช้คำนวณ</summary>
        <dl>${numbersTable(i)}</dl>
      </details>
    </article>`;
}

/** Nothing to show yet: how far the closest insight is, and whether something was tested and not found. */
function insightProgress(insights: Insight[]): string {
  const tested = insights.some((i) => i.status !== 'needMoreDays');
  const next = insights
    .filter((i): i is NeedMoreDays => i.status === 'needMoreDays')
    .sort((a, b) => a.daysLeft - b.daysLeft)[0];
  const notFound = tested ? '<p class="text-[15px] text-ink" data-insight-none>ยังไม่เห็นความเกี่ยวข้องที่ชัดในช่วงนี้</p>' : '';
  // With enough data for something already, the next milestone is a detail, not the message
  if (!next || tested) {
    return `${notFound}<p class="text-[13px] text-ink-2">บันทึกต่อไปได้ตามปกติ ถ้ามีรูปแบบที่ชัดพอจะขึ้นที่นี่เอง</p>`;
  }
  const total = next.days + next.daysLeft;
  const about = next.trackerName ? `อารมณ์กับ${next.trackerName}ในวันเดียวกัน` : 'อารมณ์';
  return `
    <p class="text-[15px] text-ink" data-insight-wait="${next.daysLeft}">${insightSentence(next)}</p>
    <div class="h-2 rounded-full bg-paper" role="progressbar" aria-label="ข้อมูลที่เก็บได้" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${next.days}">
      <div class="h-2 rounded-full bg-focus" style="width:${(next.days / total) * 100}%"></div>
    </div>
    <p class="text-[13px] text-ink-2">บันทึก${escapeHtml(about)}แล้ว ${next.days} วัน</p>`;
}

function renderInsights(today: string) {
  const grid = byId('insightCards');
  const open = new Set([...grid.querySelectorAll('details[open]')].map((d) => d.getAttribute('data-insight-details')));
  const insights = insightsFor(ctx.state, today);
  const best = topInsights(insights);
  grid.className = best.length ? 'grid grid-cols-1 lg:grid-cols-3 gap-3 items-start' : 'space-y-3';
  grid.innerHTML = best.length ? best.map(insightCard).join('') : insightProgress(insights);
  grid.querySelectorAll('details').forEach((d) => { d.open = open.has(d.getAttribute('data-insight-details')); });
  byId('insightCauseNote').textContent = best.length ? CAUSE_NOTE : '';
}

// --- Mood over the year: a row per month, a cell per day ---

function renderMoodYear(today: string) {
  const year = today.slice(0, 4);
  const rows = buildDailyTable(ctx.state, getDatesBetweenISO(`${year}-01-01`, today), addDaysISO(today, 1));
  const logged = rows.filter((r) => r.mood !== null);
  const months = Array.from({ length: Number(today.slice(5, 7)) }, (_, m) => {
    const prefix = `${year}-${String(m + 1).padStart(2, '0')}`;
    const cells = rows.filter((r) => r.date.startsWith(prefix)).map((r) => (r.mood === null
      ? '<span class="aspect-square rounded-[2px] border border-line"></span>'
      : `<span class="aspect-square rounded-[2px]" style="background:${getHeatmapCellHex('indigo', Math.round(r.mood))}" title="${shortDate(r.date)}: ${one(r.mood)}"></span>`)).join('');
    const name = new Date(Number(year), m, 1).toLocaleDateString('th-TH', { month: 'short' });
    return `<div class="grid grid-cols-[2.5rem_repeat(31,minmax(0,1fr))] gap-[2px] items-center"><span class="text-xs text-ink-2">${name}</span>${cells}</div>`;
  }).join('');
  const average = logged.length ? logged.reduce((sum, r) => sum + r.mood!, 0) / logged.length : null;
  const buddhistYear = Number(year) + 543;
  byId('moodYearTitle').textContent = `อารมณ์ปี ${buddhistYear}`;
  const box = byId('moodYearGrid');
  box.setAttribute('aria-label', logged.length
    ? `อารมณ์ปี ${buddhistYear} บันทึก ${logged.length} วัน เฉลี่ย ${one(average)} จาก 5`
    : `อารมณ์ปี ${buddhistYear} ยังไม่มีบันทึก`);
  box.innerHTML = months;
  byId('moodYearScale').innerHTML = [1, 2, 3, 4, 5]
    .map((v) => `<span class="w-3 h-3 rounded-[2px]" style="background:${getHeatmapCellHex('indigo', v)}"></span>`).join('');
}

// --- Trend: one measure at a time ---

let Chart: typeof import('../ui/chartLib').Chart | null = null;
let chartLoading = false;
let chartTrend: import('chart.js').Chart | null = null;
let trendMetric = 'mood'; // kept for this visit only

/** Fetches Chart.js on the first visit, then draws with whatever the state is by then. */
async function loadChartThenRender() {
  if (chartLoading) return;
  chartLoading = true;
  try {
    ({ Chart } = await import('../ui/chartLib'));
  } catch (e) {
    ctx.showToast('โหลดกราฟไม่สำเร็จ เช็คอินเทอร์เน็ตแล้วรีเฟรชหน้านี้');
    return;
  } finally {
    chartLoading = false;
  }
  if (ctx.state.activeView === 'analytics') renderAnalyticsCharts();
}

function renderTrend(days: string[], today: string) {
  const rows = buildDailyTable(ctx.state, days, addDaysISO(today, 1));
  const select = byId('selectChartMetric') as HTMLSelectElement;
  select.replaceChildren(
    new Option('อารมณ์', 'mood'),
    new Option('พลังงานจากอารมณ์', 'energy'),
    ...ctx.state.trackers.map((t) => new Option(`${t.name} (${t.unit})`, `tracker:${t.id}`)),
  );
  select.value = trendMetric;
  if (select.selectedIndex === -1) select.value = trendMetric = 'mood'; // the tracker was deleted

  const tracker = ctx.state.trackers.find((t) => `tracker:${t.id}` === trendMetric);
  const name = select.selectedOptions[0].text;
  const unit = tracker ? tracker.unit : 'คะแนน';
  const values = rows.map((r) => (tracker ? loggedValue(ctx.state, tracker.id, r.date) : trendMetric === 'energy' ? r.energy : r.mood));
  const known = values.filter((v): v is number => v !== null);

  byId('trendNote').textContent = !known.length
    ? 'ยังไม่มีข้อมูลในช่วงนี้'
    : `${tracker ? `เส้นประคือเป้า ${tracker.target} ${unit}` : 'คะแนน 1–5'} · มีข้อมูล ${known.length} จาก ${rows.length} วัน ช่วงที่ไม่มีข้อมูลเว้นว่างไว้`;
  const canvas = byId('chartTrendsCanvas') as HTMLCanvasElement;
  canvas.setAttribute('aria-label', `กราฟ${name} ${known.length} วัน ดูค่าได้ในตารางด้านล่าง`);
  byId('trendTableBody').innerHTML = rows
    .map((r, i) => (values[i] === null ? '' : `<tr class="border-b border-line"><th scope="row" class="py-1.5 text-left font-normal text-ink-2">${shortDate(r.date)}</th><td class="text-right text-ink">${+values[i]!.toFixed(1)} ${escapeHtml(unit)}</td></tr>`))
    .reverse().join('');

  if (!Chart) {
    loadChartThenRender();
    return;
  }
  const token = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const ink2 = token('--vela-ink-2');
  const line = token('--vela-line');
  const focus = token('--vela-focus');
  const surface = token('--vela-surface');
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;

  chartTrend?.destroy();
  chartTrend = new Chart(canvas, {
    type: 'line',
    data: {
      labels: rows.map((r) => shortDate(r.date)),
      datasets: [
        {
          clip: 8, // a dot on the top or bottom line is drawn whole
          label: name, data: values, borderColor: focus, backgroundColor: focus, borderWidth: 2, borderJoinStyle: 'round',
          pointRadius: rows.length > 45 ? 2 : 4, pointHoverRadius: 5, pointBorderColor: surface, pointBorderWidth: rows.length > 45 ? 0 : 2,
        },
        ...(tracker ? [{ label: 'เป้า', data: rows.map(() => tracker.target), borderColor: ink2, borderWidth: 1.5, borderDash: [6, 4], pointRadius: 0, pointHoverRadius: 0 }] : []),
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 200 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          displayColors: false, backgroundColor: token('--vela-ink'), titleColor: surface, bodyColor: surface,
          callbacks: { label: (item) => `${item.dataset.label}: ${+Number(item.raw).toFixed(1)} ${unit}` },
        },
      },
      scales: {
        x: { grid: { display: false }, border: { color: line }, ticks: { color: ink2, maxRotation: 0, autoSkipPadding: 24 } },
        y: {
          ...(tracker ? { beginAtZero: true } : { min: 1, max: 5 }),
          grid: { color: line }, border: { display: false }, ticks: { color: ink2, maxTicksLimit: 5 },
        },
      },
    },
    plugins: [{
      id: 'crosshair',
      beforeDatasetsDraw(chart) {
        const active = chart.tooltip?.getActiveElements()[0];
        if (!active) return;
        const { ctx: c, chartArea } = chart;
        c.save();
        c.strokeStyle = ink2;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(active.element.x, chartArea.top);
        c.lineTo(active.element.x, chartArea.bottom);
        c.stroke();
        c.restore();
      },
    }],
  });
}

export function bindAnalyticsEvents() {
  byId('selectChartMetric').addEventListener('change', (e) => {
    trendMetric = (e.target as HTMLSelectElement).value;
    renderAnalyticsCharts();
  });
  bindMonthCardEvents(ctx);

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

  byId('btnApplyCustomRange').addEventListener('click', () => {
    const sVal = (byId('inputAnalyticsStartDate') as HTMLInputElement).value;
    const eVal = (byId('inputAnalyticsEndDate') as HTMLInputElement).value;
    if (sVal && eVal) {
      ctx.state.analyticsStartDate = sVal <= eVal ? sVal : eVal;
      ctx.state.analyticsEndDate = sVal <= eVal ? eVal : sVal;
      ctx.state.analyticsPreset = 'custom';
      ctx.saveState(true);
      renderAnalyticsCharts();
      ctx.showToast(`แสดงช่วง ${ctx.state.analyticsStartDate} ถึง ${ctx.state.analyticsEndDate} แล้ว`);
    }
  });
}
