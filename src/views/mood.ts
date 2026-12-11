// Mood view: emotion atlas, quadrant filter, context tags and mood check-in.
import type { AppCtx } from '../appContext';
import { EMOTION_BY_ID, EMOTION_QUADRANTS } from '../data/emotions';
import { getTodayISO, addDaysISO } from '../utils/dates';

let ctx: AppCtx;

export function initMoodView(appCtx: AppCtx) {
  ctx = appCtx;
}

export function renderMoodAtlasView() {
  const qFilter = ctx.state.moodQuadrantFilter || 'all';
  const query = ((document.getElementById('inputSearchEmotion') as HTMLInputElement).value || '').trim().toLowerCase();
  const grid = document.getElementById('emotionQuadrantsGrid');

  const quadrantsToRender = Object.values(EMOTION_QUADRANTS).filter(q => qFilter === 'all' || q.id === qFilter);

  grid.innerHTML = quadrantsToRender.map(q => {
    const matchingEmotions = q.emotions.filter(e => {
      if (!query) return true;
      return e.th.toLowerCase().includes(query) || e.en.toLowerCase().includes(query);
    });

    const pills = matchingEmotions.map(e => {
      const isSelected = ctx.state.selectedEmotionDraft === e.id;
      const ringClass = isSelected ? 'ring-2 ring-zinc-900 dark:ring-white font-bold scale-[1.03]' : '';
      return `
        <button type="button" data-pick-emotion="${e.id}"
          class="emotion-pill px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 ${q.pillClass} ${ringClass}">
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="text-base">${e.emoji}</span>
            <span class="text-xs font-semibold truncate">${e.th}</span>
          </span>
          <span class="text-[10px] font-mono opacity-75 shrink-0">${e.en}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="p-4 rounded-2xl border ${q.bgClass} space-y-3 ${qFilter !== 'all' ? 'md:col-span-2' : ''}">
        <div class="flex items-center justify-between">
          <div>
            <h4 class="text-sm font-bold">${q.title}</h4>
            <p class="text-xs opacity-75">${q.subtitle}</p>
          </div>
          <span class="text-xs font-mono px-2 py-0.5 rounded-full bg-white/60 dark:bg-zinc-900/60">${matchingEmotions.length} อารมณ์</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          ${pills || '<p class="text-xs text-zinc-400 col-span-4">ไม่พบคำค้นหานี้ในโซนนี้</p>'}
        </div>
      </div>
    `;
  }).join('');

  // Selected draft badge
  const chosen = EMOTION_BY_ID[ctx.state.selectedEmotionDraft] || EMOTION_BY_ID.inspired;
  const badge = document.getElementById('selectedEmotionPreviewBadge');
  badge.textContent = `${chosen.emoji} ${chosen.th} (${chosen.en}) · ${chosen.quadrantTitle}`;

  // Highlight active context tags
  document.querySelectorAll('.ctx-tag').forEach(btn => {
    const ctxTag = btn.getAttribute('data-ctx');
    const active = ctx.state.selectedMoodContexts.includes(ctxTag);
    btn.className = active
      ? 'ctx-tag px-2.5 py-0.5 rounded-md text-xs font-semibold bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
      : 'ctx-tag px-2.5 py-0.5 rounded-md text-xs border border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-300';
  });

  // Render 180-Day Emotion Heatmap
  const hmContainer = document.getElementById('moodYearHeatmapContainer');
  const cells = [];
  const today = getTodayISO();
  for (let i = 179; i >= 0; i--) {
    const d = addDaysISO(today, -i);
    const mList = ctx.state.moods[d] || [];
    const latest = mList[mList.length - 1];
    const emo = latest ? EMOTION_BY_ID[latest.emotionId] : null;
    const hex = emo ? emo.hex : (document.documentElement.classList.contains('dark') ? '#27272A' : '#F4F4F5');
    const isSel = d === ctx.state.selectedDate ? 'ring-2 ring-zinc-900 dark:ring-white' : '';
    cells.push(`<button type="button" data-jumpdate="${d}" style="background-color:${hex}" class="w-4 h-4 rounded-[4px] heatmap-cell ${isSel}" title="${d}: ${emo ? emo.emoji + ' ' + emo.th + ' (' + emo.en + ')' : 'ไม่มีบันทึก'}"></button>`);
  }
  hmContainer.innerHTML = `<div class="grid grid-rows-7 grid-flow-col gap-1.5 w-max">${cells.join('')}</div>`;

  // Render recent mood cards
  const historyEl = document.getElementById('moodHistoryCards');
  const recentDays = [];
  for (let i = 0; i < 14; i++) {
    const d = addDaysISO(ctx.state.selectedDate, -i);
    if (ctx.state.moods[d] && ctx.state.moods[d].length > 0) {
      recentDays.push({ date: d, entry: ctx.state.moods[d][ctx.state.moods[d].length - 1] });
    }
    if (recentDays.length >= 6) break;
  }
  historyEl.innerHTML = recentDays.map(item => {
    const emo = EMOTION_BY_ID[item.entry.emotionId] || EMOTION_BY_ID.calm;
    return `
      <div data-jumpdate="${item.date}" class="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-400 cursor-pointer transition flex items-start gap-3">
        <span class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0" style="background-color:${emo.hex}25">${emo.emoji}</span>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold">${emo.th} (${emo.en})</span>
            <span class="text-[10px] font-mono text-zinc-400">${item.date}</span>
          </div>
          <p class="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">${item.entry.note || 'เช็คอินอารมณ์ประจำวัน'}</p>
        </div>
      </div>
    `;
  }).join('');
}

export function bindMoodEvents() {
  // Mood Atlas interactions
  document.querySelectorAll('.qfilter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      ctx.state.moodQuadrantFilter = btn.getAttribute('data-qfilter');
      renderMoodAtlasView();
    });
  });
  document.getElementById('inputSearchEmotion').addEventListener('input', renderMoodAtlasView);

  document.querySelectorAll('.ctx-tag').forEach(btn => {
    btn.addEventListener('click', () => {
      const ctxTag = btn.getAttribute('data-ctx');
      if (ctx.state.selectedMoodContexts.includes(ctxTag)) {
        ctx.state.selectedMoodContexts = ctx.state.selectedMoodContexts.filter(c => c !== ctxTag);
      } else {
        ctx.state.selectedMoodContexts.push(ctxTag);
      }
      renderMoodAtlasView();
    });
  });

  document.getElementById('btnCommitMoodLog').addEventListener('click', () => {
    const dStr = ctx.state.selectedDate;
    if (!ctx.state.moods[dStr]) ctx.state.moods[dStr] = [];
    const note = (document.getElementById('inputMoodNote') as HTMLInputElement).value.trim();
    const nowTime = new Date().toTimeString().slice(0, 5);
    const emoId = ctx.state.selectedEmotionDraft || 'inspired';
    const emo = EMOTION_BY_ID[emoId] || EMOTION_BY_ID.inspired;
    ctx.state.moods[dStr].push({
      id: 'md_' + Date.now(),
      emotionId: emoId,
      emoId,
      quadrant: emo.quadrant,
      note: note || 'เช็คอินความรู้สึกประจำวัน',
      contexts: [...ctx.state.selectedMoodContexts],
      time: nowTime
    });
    (document.getElementById('inputMoodNote') as HTMLInputElement).value = '';
    ctx.saveState(false, { dirtyDate: dStr, syncRoot: false });
    ctx.renderAll();
    ctx.showToast(`บันทึกอารมณ์ "${emo.emoji} ${emo.th}" ลงวันที่ ${dStr} แล้ว!`);
  });
}
