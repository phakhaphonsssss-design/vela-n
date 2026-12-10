// Today hub: header badges, emotion hero, tracker cards, weekly review card, banners,
// matrix heatmap, day to-dos, quick-add to-do and quick day pills.
import type { AppCtx } from '../appContext';
import { EMOTION_BY_ID, POSITIVE_EMO_IDS } from '../data/emotions';
import { CATEGORY_META, PRIORITY_META } from '../data/taskMeta';
import { getHeatmapCellHex, getIntensityLevel } from '../ui/heatmapColors';
import { getTodayISO, addDaysISO, formatShortDayMonth, formatThaiDateReadable } from '../utils/dates';
import { clampWeeklyGoal } from '../utils/lifeMetrics';
import { buildWeeklyReview, computeFlexibleStreak, formatStreakBadgeText } from '../utils/streaksAndReview';

let ctx: AppCtx;

export function initTodayView(appCtx: AppCtx) {
  ctx = appCtx;
}

export function renderHeaderAndSidebarBadges() {
  const dStr = ctx.state.selectedDate;
  (document.getElementById('inputGlobalDate') as HTMLInputElement).value = dStr;
  (document.getElementById('inputMobileDate') as HTMLInputElement).value = dStr;
  document.getElementById('textSelectedDateFull').textContent = `${formatThaiDateReadable(dStr)} (${dStr})`;
  document.getElementById('mobileDateSubtitle').textContent = formatShortDayMonth(dStr);

  const badgeStatus = document.getElementById('badgeSelectedDayStatus');
  if (dStr === getTodayISO()) {
    badgeStatus.textContent = 'วันนี้';
    badgeStatus.className = 'text-xs font-mono uppercase px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold';
  } else {
    badgeStatus.textContent = 'ดูข้อมูลย้อนหลัง / ล่วงหน้า';
    badgeStatus.className = 'text-xs font-mono uppercase px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold';
  }

  const tasks = ctx.getCombinedTasksForDate(dStr);
  const pendingCount = tasks.filter(t => !t.completed).length;

  // Compute Holistic Daily Life Score (0-100)
  let trackerRatioSum = 0;
  const dLog = ctx.state.logs[dStr] || {};
  ctx.state.trackers.forEach(tr => {
    const v = Number(dLog[tr.id] || 0);
    trackerRatioSum += Math.min(1, v / (tr.target || 1));
  });
  const trackerScore = ctx.state.trackers.length ? (trackerRatioSum / ctx.state.trackers.length) * 60 : 0;
  const doneTasksCount = tasks.filter(t => t.completed).length;
  const taskScore = tasks.length ? (doneTasksCount / tasks.length) * 25 : (trackerScore > 0 ? 15 : 0);
  const hasMood = (ctx.state.moods[dStr] && ctx.state.moods[dStr].length > 0) ? 15 : 0;
  const lifeScore = Math.min(100, Math.round(trackerScore + taskScore + hasMood));
  const scoreBadge = document.getElementById('badgeDailyLifeScore');
  if (scoreBadge) {
    scoreBadge.textContent = `คะแนนวันนี้: ${lifeScore}/100`;
  }
  document.getElementById('badgeTodayPending').textContent = pendingCount as any;
  document.getElementById('badgeTrackersCount').textContent = ctx.state.trackers.length;
  document.getElementById('badgeRoutinesCount').textContent = ctx.state.routines.length;

  // Sidebar mood preview
  const dayMoods = ctx.state.moods[dStr] || [];
  const previewEl = document.getElementById('sidebarMoodPreview');
  const dotEl = document.getElementById('badgeMoodDot');
  if (dayMoods.length > 0) {
    const latest = dayMoods[dayMoods.length - 1];
    const emo = EMOTION_BY_ID[latest.emotionId] || EMOTION_BY_ID.inspired;
    previewEl.innerHTML = `<span class="text-lg">${emo.emoji}</span><span class="truncate">${emo.th} (${emo.en})</span>`;
    dotEl.style.backgroundColor = emo.hex;
  } else {
    previewEl.innerHTML = `<span class="text-zinc-400">ยังไม่ได้บันทึกอารมณ์</span>`;
    dotEl.style.backgroundColor = '#9CA3AF';
  }
}

export function renderDailyEmotionHero() {
  const dStr = ctx.state.selectedDate;
  // Render upcoming yearly events within next 45 days
  const yearlyBanner = document.getElementById('upcomingYearlyEventsBanner');
  if (yearlyBanner) {
    const yearlyList = (ctx.state.routines || []).filter(r => r.recurrence === 'yearly' && (r.monthDay || r.anchorDate));
    if (yearlyList.length > 0) {
      const upcomingBadges = [];
      for (let offset = 0; offset <= 45; offset++) {
        const checkDate = addDaysISO(dStr, offset);
        const md = checkDate.slice(5, 10);
        yearlyList.forEach(yr => {
          const yrMd = yr.monthDay || (yr.anchorDate ? yr.anchorDate.slice(5, 10) : '');
          if (yrMd === md) {
            const labelWhen = offset === 0 ? 'วันนี้!' : `อีก ${offset} วัน (${formatShortDayMonth(checkDate)})`;
            upcomingBadges.push(`<button type="button" data-jumpdate="${checkDate}" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition"><span>🎂 ${yr.title}</span><span class="font-mono text-[11px] opacity-80">· ${labelWhen}</span></button>`);
          }
        });
      }
      if (upcomingBadges.length > 0) {
        yearlyBanner.classList.remove('hidden');
        yearlyBanner.classList.add('flex');
        yearlyBanner.innerHTML = `<span class="text-[11px] font-mono uppercase text-zinc-400">วันสำคัญประจำปีที่ใกล้ถึง:</span>` + upcomingBadges.join('');
      } else {
        yearlyBanner.classList.add('hidden');
        yearlyBanner.classList.remove('flex');
      }
    } else {
      yearlyBanner.classList.add('hidden');
      yearlyBanner.classList.remove('flex');
    }
  }
  const dayMoods = ctx.state.moods[dStr] || [];
  const orb = document.getElementById('heroMoodOrb');
  const quadBadge = document.getElementById('heroMoodQuadrantBadge');
  const mainTitle = document.getElementById('heroMoodMainTitle');
  const noteEl = document.getElementById('heroMoodNote');
  const timelineEl = document.getElementById('heroMoodTimeline');

  if (dayMoods.length === 0) {
    orb.textContent = '💭';
    orb.className = 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center text-3xl sm:text-4xl bg-zinc-200 dark:bg-zinc-800 text-zinc-600 shrink-0';
    quadBadge.textContent = 'ยังไม่มีบันทึกอารมณ์ของวันนี้';
    quadBadge.className = 'text-xs font-medium px-2.5 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400';
    mainTitle.textContent = 'วันนี้คุณรู้สึกอย่างไร? กดเช็คอินอารมณ์แรกของวัน';
    noteEl.textContent = 'เลือกอารมณ์ของคุณในวันนี้เพื่อบันทึกความรู้สึกและดูแนวโน้มในระยะยาว';
    timelineEl.innerHTML = '';
    return;
  }

  const primary = dayMoods[dayMoods.length - 1];
  const emo = EMOTION_BY_ID[primary.emotionId] || EMOTION_BY_ID.inspired;

  const orbGradientMap = {
    amber: 'from-amber-400 to-orange-500 text-white',
    emerald: 'from-emerald-400 to-teal-600 text-white',
    rose: 'from-rose-500 to-red-600 text-white',
    indigo: 'from-indigo-500 to-slate-700 text-white'
  };
  orb.textContent = emo.emoji;
  orb.className = `w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center text-3xl sm:text-4xl shadow-md shrink-0 bg-gradient-to-br ${orbGradientMap[emo.color] || orbGradientMap.amber}`;

  quadBadge.textContent = emo.quadrantTitle;
  quadBadge.className = 'text-xs font-semibold px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200';
  mainTitle.textContent = `${emo.th} · ${emo.en}`;
  const ctxText = primary.contexts && primary.contexts.length ? ` · กิจกรรม: ${primary.contexts.join(', ')}` : '';
  noteEl.textContent = `${primary.note || 'บันทึกความรู้สึกประจำวัน'} (เวลา ${primary.time || '09:30'}${ctxText})`;

  // Render all mood logs of that day with individual delete buttons
  timelineEl.innerHTML = dayMoods.map((m, idx) => {
    const info = EMOTION_BY_ID[m.emotionId] || EMOTION_BY_ID.calm;
    return `<span class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700">
      <span>${info.emoji}</span>
      <span class="font-medium">${info.th}</span>
      <span class="text-[10px] font-mono text-zinc-400">${m.time || ''}</span>
      <button type="button" data-del-mood-idx="${idx}" data-del-mood-date="${dStr}" class="ml-0.5 w-4 h-4 rounded-full hover:bg-rose-500/20 text-zinc-400 hover:text-rose-500 flex items-center justify-center text-[10px] transition" title="ลบบันทึกอารมณ์นี้">✕</button>
    </span>`;
  }).join('');
}

export function renderDailyTrackersHub() {
  const dStr = ctx.state.selectedDate;
  if (!ctx.state.logs[dStr]) ctx.state.logs[dStr] = {};
  const dayLog = ctx.state.logs[dStr];
  const restDays = Array.isArray(ctx.state.restDays) ? ctx.state.restDays : [];

  let totalRatio = 0;
  const container = document.getElementById('dailyTrackersList');
  container.innerHTML = ctx.state.trackers.map(tr => {
    const val = Number(dayLog[tr.id] || 0);
    const ratio = tr.target > 0 ? Math.min(1, val / tr.target) : 0;
    totalRatio += ratio;
    const pct = Math.round((val / tr.target) * 100);
    const level = getIntensityLevel(val, tr.target);
    const cellHex = getHeatmapCellHex(tr.color, Math.max(1, level));
    const weeklyGoal = clampWeeklyGoal(tr.weeklyGoal ?? 7);
    const streak = computeFlexibleStreak(tr, ctx.state.logs, restDays, dStr);
    const streakText = formatStreakBadgeText(streak);
    const streakActive = streak.currentStreak > 0;

    // Mini 14-day spark heatmap strip
    let miniStrip = '';
    for (let i = 13; i >= 0; i--) {
      const histDate = addDaysISO(dStr, -i);
      const histVal = ctx.state.logs[histDate] ? Number(ctx.state.logs[histDate][tr.id] || 0) : 0;
      const histLvl = getIntensityLevel(histVal, tr.target);
      const hex = getHeatmapCellHex(tr.color, histLvl);
      const isSelected = histDate === dStr ? 'ring-1 ring-zinc-900 dark:ring-white' : '';
      miniStrip += `<button type="button" data-jumpdate="${histDate}" title="${histDate}: ${histVal} ${tr.unit}" style="background-color:${hex}" class="w-3.5 h-3.5 rounded-[4px] heatmap-cell ${isSelected}"></button>`;
    }

    return `
      <div class="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col justify-between gap-3 shadow-sm">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0" style="background-color:${cellHex}22">${tr.icon}</span>
            <div class="min-w-0">
              <h4 class="font-bold text-sm leading-snug truncate">${tr.name}</h4>
              <p class="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">เป้า: ${tr.target} ${tr.unit}${weeklyGoal < 7 ? ` · ${weeklyGoal} วัน/สัปดาห์` : '/วัน'}</p>
            </div>
          </div>
          <span class="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 shrink-0">${pct}%</span>
        </div>

        <!-- Flexible Streak Badge -->
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg ${streakActive ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'}">
            ${streakText}
          </span>
          ${streak.isProtectedByRestToday && !streakText.includes('วันพัก') ? '<span class="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300">🛌 วันพัก</span>' : ''}
        </div>

        <!-- Ergonomic Value Controls + 1-Tap Target Hit -->
        <div class="flex items-center justify-between gap-1.5 bg-zinc-50 dark:bg-zinc-800/60 p-2 rounded-2xl border border-zinc-200/60 dark:border-zinc-700/60">
          <button type="button" data-trk-dec="${tr.id}" aria-label="ลดค่า ${tr.name}" class="w-9 h-9 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 font-mono font-bold text-base hover:bg-zinc-100 dark:hover:bg-zinc-700 shadow-sm shrink-0" title="ลดค่า">−</button>
          <div class="flex items-baseline justify-center min-w-0">
            <input type="number" data-trk-input="${tr.id}" aria-label="ค่า ${tr.name}" value="${val}" min="0" step="${tr.step || 1}" class="w-16 text-center font-mono font-bold text-base bg-transparent focus:outline-none" />
            <span class="text-xs text-zinc-500 truncate">${tr.unit}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-trk-inc="${tr.id}" aria-label="เพิ่มค่า ${tr.name}" class="w-9 h-9 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-mono font-bold text-base hover:opacity-90 shadow-sm" title="เพิ่มค่า (+${tr.step || 1})">＋</button>
            <button type="button" data-trk-hit="${tr.id}" aria-label="ทำครบเป้า ${tr.name}" class="h-9 px-2.5 rounded-xl text-[11px] font-bold transition ${val >= tr.target ? 'bg-emerald-600 text-white shadow-sm' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'}" title="เติมเต็มเป้าหมายทันที (${tr.target} ${tr.unit})">
              ${val >= tr.target ? '✓ ครบ' : 'ครบเป้า'}
            </button>
          </div>
        </div>

        <!-- Progress Bar + 14-Day Proportional Strip -->
        <div class="space-y-2">
          <div class="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <div class="h-full rounded-full transition-all duration-300" style="width:${Math.min(100, pct)}%; background-color:${getHeatmapCellHex(tr.color, 4)}"></div>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-mono text-zinc-400 whitespace-nowrap shrink-0">14 วันล่าสุด</span>
            <div class="flex items-center gap-[3px] p-0.5 min-w-0">${miniStrip}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const avgPct = ctx.state.trackers.length > 0 ? Math.round((totalRatio / ctx.state.trackers.length) * 100) : 0;
  document.getElementById('dailyCompletionPct').textContent = `สำเร็จเฉลี่ย ${avgPct}% ของเป้าวันนี้`;

  // Render Weekly Review highlight + Rest Day button + 28-day matrix
  renderRestDayToggleUI();
  renderHubWeeklyReviewCard();
  renderHubMatrixHeatmap();
}

export function renderRestDayToggleUI() {
  const dStr = ctx.state.selectedDate;
  const isRest = Array.isArray(ctx.state.restDays) && ctx.state.restDays.includes(dStr);
  const btn = document.getElementById('btnToggleRestDay');
  const label = document.getElementById('btnToggleRestDayText');
  if (!btn || !label) return;
  if (isRest) {
    label.textContent = 'วันพัก (เปิดอยู่)';
    btn.className = 'px-3 py-2 rounded-xl text-xs font-bold bg-sky-500 text-white border border-sky-500 shadow-sm transition flex items-center gap-1.5 whitespace-nowrap';
  } else {
    label.textContent = 'ตั้งเป็นวันพัก';
    btn.className = 'px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:bg-sky-50 dark:hover:bg-sky-950/40 shadow-sm transition flex items-center gap-1.5 whitespace-nowrap';
  }
}

export function renderHubWeeklyReviewCard() {
  const card = document.getElementById('hubWeeklyReviewCard');
  if (!card) return;
  const review = buildWeeklyReview({
    trackers: ctx.state.trackers,
    logs: ctx.state.logs,
    moods: ctx.state.moods,
    reflections: ctx.state.reflections || {},
    restDays: ctx.state.restDays || [],
    referenceDate: ctx.state.selectedDate || getTodayISO(),
    positiveEmoIds: POSITIVE_EMO_IDS
  });
  const deltaBadge = review.scoreDelta > 0
    ? `<span class="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">+${review.scoreDelta}% จากสัปดาห์ก่อน</span>`
    : review.scoreDelta < 0
      ? `<span class="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">${review.scoreDelta}% จากสัปดาห์ก่อน</span>`
      : `<span class="text-xs font-mono font-semibold px-2 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">คงที่จากสัปดาห์ก่อน</span>`;

  card.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="space-y-1 min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold">WEEKLY REVIEW · 7 วันล่าสุด</span>
          ${deltaBadge}
        </div>
        <h4 class="text-sm sm:text-base font-bold">คะแนนสมดุลเฉลี่ย ${review.avgScore}% · บันทึกแล้ว ${review.activeDays}/7 วัน</h4>
        <p class="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">💡 ${review.moodCorrelationInsight}</p>
      </div>
      <button type="button" data-open-weekly-review="1" class="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition shrink-0 self-start sm:self-center">
        ดูสรุปเต็ม & แชร์ →
      </button>
    </div>
  `;
}

export function renderWelcomeAndDemoBanners() {
  const demoBanner = document.getElementById('demoModeBanner');
  const welcomeBanner = document.getElementById('welcomeOnboardingBanner');
  if (demoBanner) {
    demoBanner.classList.toggle('hidden', !ctx.isDemoMode);
  }
  if (welcomeBanner) {
    const hasAnyLoggedDay = Object.values(ctx.state.logs || {}).some((dayObj) =>
      dayObj && Object.values(dayObj).some((v) => Number(v) > 0)
    );
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem('vela_welcome_dismissed') === '1';
    } catch (e) {}
    const showWelcome = !ctx.isDemoMode && !ctx.state.onboardingDone && !hasAnyLoggedDay && !dismissed;
    welcomeBanner.classList.toggle('hidden', !showWelcome);
  }
}

export function applySectionCollapsePrefs() {
  const prefs = ctx.state.sectionPrefs || {};
  ['hubMatrixCollapsed', 'hubPhotosCollapsed', 'hubReflectionCollapsed'].forEach((key) => {
    const body = document.getElementById(`sectionBody_${key}`);
    if (!body) return;
    body.classList.toggle('hidden', Boolean(prefs[key]));
  });
}

export function renderHubMatrixHeatmap() {
  const container = document.getElementById('hubMatrixHeatmap');
  const dStr = ctx.state.selectedDate;
  const days = [];
  const today = getTodayISO();
  for (let i = 27; i >= 0; i--) {
    days.push(addDaysISO(today, -i));
  }

  let headerCells = days.map(d => {
    const dayNum = d.slice(8, 10);
    const isSel = d === dStr ? 'text-indigo-600 dark:text-indigo-400 font-bold underline' : 'text-zinc-400';
    return `<button type="button" data-jumpdate="${d}" class="w-5 text-[10px] font-mono text-center ${isSel}" title="คลิกเพื่อดูวันที่ ${d}">${dayNum}</button>`;
  }).join('');

  // Emotion Row first!
  let moodCells = days.map(d => {
    const mList = ctx.state.moods[d] || [];
    const latest = mList[mList.length - 1];
    const emo = latest ? EMOTION_BY_ID[latest.emotionId] : null;
    const hex = emo ? emo.hex : (document.documentElement.classList.contains('dark') ? '#27272A' : '#F4F4F5');
    const isSel = d === dStr ? 'ring-2 ring-zinc-900 dark:ring-white' : '';
    return `<button type="button" data-jumpdate="${d}" style="background-color:${hex}" class="w-5 h-5 rounded-[5px] heatmap-cell flex items-center justify-center text-[10px] ${isSel}" title="${d}: ${emo ? emo.th : 'ไม่ได้บันทึกอารมณ์'}">${emo ? emo.emoji : ''}</button>`;
  }).join('');

  let trackerRows = ctx.state.trackers.map(tr => {
    const cells = days.map(d => {
      const val = ctx.state.logs[d] ? Number(ctx.state.logs[d][tr.id] || 0) : 0;
      const lvl = getIntensityLevel(val, tr.target);
      const hex = getHeatmapCellHex(tr.color, lvl);
      const isSel = d === dStr ? 'ring-2 ring-zinc-900 dark:ring-white' : '';
      return `<button type="button" data-jumpdate="${d}" style="background-color:${hex}" class="w-5 h-5 rounded-[5px] heatmap-cell ${isSel}" title="${d} · ${tr.name}: ${val}/${tr.target} ${tr.unit}"></button>`;
    }).join('');
    return `
      <div class="flex items-center gap-2 py-1">
        <div class="w-36 shrink-0 text-xs font-medium truncate">${tr.icon} ${tr.name}</div>
        <div class="flex items-center gap-1">${cells}</div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="min-w-[740px] space-y-1">
      <div class="flex items-center gap-2 pb-1">
        <div class="w-36 shrink-0 text-[10px] font-mono uppercase text-zinc-400">หัวข้อ / วันที่</div>
        <div class="flex items-center gap-1">${headerCells}</div>
      </div>
      <div class="flex items-center gap-2 py-1 border-b border-zinc-100 dark:border-zinc-800">
        <div class="w-36 shrink-0 text-xs font-semibold text-amber-600 dark:text-amber-400">🎭 อารมณ์หลัก</div>
        <div class="flex items-center gap-1">${moodCells}</div>
      </div>
      ${trackerRows}
    </div>
  `;
}

export function renderHubTodos() {
  const dStr = ctx.state.selectedDate;
  const allTasks = ctx.getCombinedTasksForDate(dStr);
  const filtered = ctx.state.dayTodoFilter === 'pending'
    ? allTasks.filter(t => !t.completed)
    : allTasks;

  const doneCount = allTasks.filter(t => t.completed).length;
  document.getElementById('todoDaySummaryText').textContent = `สำเร็จแล้ว ${doneCount}/${allTasks.length} รายการ · เรียงตาม Priority 1-4`;

  const container = document.getElementById('hubTodoListContainer');
  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="py-10 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl">
        ไม่มีรายการค้างในมุมมองนี้ กดเพิ่มงานหรือกิจวัตรด้านบนได้เลย
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(item => {
    const pMeta = PRIORITY_META[item.priority] || PRIORITY_META[3];
    const cMeta = CATEGORY_META[item.category] || CATEGORY_META.personal;
    const recBadge = item.isRoutine
      ? (item.recurrence === 'yearly'
          ? `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-semibold">🎂 ทุกปี</span>`
          : `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">🔁 กิจวัตรซ้ำ</span>`)
      : '';

    return `
      <div class="group p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-800/30 flex items-start justify-between gap-2.5 transition">
        <div class="flex items-start gap-3 min-w-0">
          <button type="button" data-toggle-task="${item.id}" data-is-routine="${item.isRoutine}" data-task-date="${dStr}"
            class="mt-0.5 w-6 h-6 rounded-lg border-2 ${pMeta.ring} flex items-center justify-center shrink-0 transition ${item.completed ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm' : 'hover:bg-zinc-200/50 dark:hover:bg-zinc-700/50'}">
            ${item.completed ? '✓' : ''}
          </button>
          <div class="min-w-0">
            <p class="text-sm font-semibold leading-snug ${item.completed ? 'line-through text-zinc-400' : ''}">${item.title}</p>
            <div class="flex flex-wrap items-center gap-1.5 mt-1">
              <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${pMeta.badge}">${pMeta.label}</span>
              <span class="text-[10px] font-mono text-zinc-500">⏰ ${item.time} · ${item.duration}น.</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-700/70 text-zinc-700 dark:text-zinc-300">${cMeta.label}</span>
              ${recBadge}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-edit-task="${item.id}" data-is-routine="${item.isRoutine}" class="w-7 h-7 rounded-lg flex items-center justify-center text-xs text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition" title="แก้ไขรายการ">✎</button>
          <button type="button" data-del-task="${item.id}" data-is-routine="${item.isRoutine}" class="w-7 h-7 rounded-lg flex items-center justify-center text-xs text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition" title="ลบรายการนี้">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

export function bindTodayHubEvents() {
  // Quick Add Todo in Daily Hub
  document.getElementById('formQuickTodoHub').addEventListener('submit', e => {
    e.preventDefault();
    const title = (document.getElementById('inputQuickTodoTitle') as HTMLInputElement).value.trim();
    if (!title) return;
    const priority = Number((document.getElementById('selectQuickTodoPriority') as HTMLInputElement).value) || 3;
    const time = (document.getElementById('inputQuickTodoTime') as HTMLInputElement).value || '09:00';
    const category = (document.getElementById('selectQuickTodoCategory') as HTMLInputElement).value || 'personal';
    const recurrence = (document.getElementById('selectQuickTodoRecurrence') as HTMLInputElement).value || 'once';

    if (recurrence === 'once') {
      ctx.state.todos.push({
        id: 'td_' + Date.now(),
        title,
        priority,
        category,
        time,
        duration: 30,
        date: ctx.state.selectedDate,
        completed: false
      });
      ctx.showToast(`เพิ่มงาน "${title}" (P${priority}) แล้ว`);
    } else {
      ctx.state.routines.push({
        id: 'rt_' + Date.now(),
        title,
        priority: recurrence === 'yearly' ? 1 : priority,
        category: recurrence === 'yearly' ? 'anniversary' : category,
        time,
        duration: 30,
        recurrence,
        anchorDate: ctx.state.selectedDate,
        monthDay: ctx.state.selectedDate.slice(5, 10),
        completedDates: {}
      });
      ctx.showToast(recurrence === 'yearly' ? `บันทึกวันสำคัญประจำปี "${title}" (${formatShortDayMonth(ctx.state.selectedDate)} ของทุกปี) แล้ว!` : `เพิ่มกิจวัตรซ้ำ "${title}" เรียบร้อยแล้ว`);
    }
    (document.getElementById('inputQuickTodoTitle') as HTMLInputElement).value = '';
    ctx.saveState();
    ctx.renderAll();
  });

  // Day Todo Filters (All vs Pending)
  document.getElementById('btnFilterDayTodosAll').addEventListener('click', () => {
    ctx.state.dayTodoFilter = 'all';
    document.getElementById('btnFilterDayTodosAll').className = 'px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-white dark:text-zinc-900';
    document.getElementById('btnFilterDayTodosPending').className = 'px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400';
    renderHubTodos();
  });
  document.getElementById('btnFilterDayTodosPending').addEventListener('click', () => {
    ctx.state.dayTodoFilter = 'pending';
    document.getElementById('btnFilterDayTodosPending').className = 'px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-white dark:text-zinc-900';
    document.getElementById('btnFilterDayTodosAll').className = 'px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400';
    renderHubTodos();
  });
}

export function bindQuickDayEvents() {
  // Quick Day Jump Pills (วันนี้, เมื่อวาน, 2 วันก่อน)
  document.querySelectorAll('[data-quickday]').forEach(btn => {
    btn.addEventListener('click', () => {
      const offset = Number(btn.getAttribute('data-quickday') || 0);
      const targetDate = addDaysISO(getTodayISO(), offset);
      ctx.selectDateAndInspect(targetDate, false);
      ctx.showToast(`สลับไปยังวันที่ ${targetDate}`);
    });
  });
}
