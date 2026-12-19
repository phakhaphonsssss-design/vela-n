// Mood view: emotion atlas, quadrant filter, context tags and mood check-in.
import type { AppCtx } from '../appContext';
import { EMOTION_BY_ID, EMOTION_QUADRANTS } from '../data/emotions';
import { buzz } from '../ui/haptics';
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
      const ringClass = isSelected ? 'ring-2 ring-ink' : '';
      return `
        <button type="button" data-pick-emotion="${e.id}" aria-pressed="${isSelected}"
          class="emotion-pill min-h-11 px-3 py-2 rounded-lg border text-left flex items-center gap-2 ${q.pillClass} ${ringClass}">
          <span class="text-base shrink-0" aria-hidden="true">${e.emoji}</span>
          <span class="min-w-0">
            <span class="block text-[13px] leading-snug font-medium">${e.th}</span>
            <span class="block text-xs leading-snug text-ink-2">${e.en}</span>
          </span>
        </button>
      `;
    }).join('');

    return `
      <div class="p-4 rounded-2xl border ${q.bgClass} space-y-3 ${qFilter !== 'all' ? 'md:col-span-2' : ''}">
        <div class="flex items-center justify-between">
          <div>
            <h4 class="text-[15px] font-medium text-ink flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full" style="background-color:${q.hex}"></span>${q.title}</h4>
            <p class="text-xs text-ink-2">${q.subtitle}</p>
          </div>
          <span class="text-xs tabular-nums text-ink-2 shrink-0">${matchingEmotions.length} อารมณ์</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 ${qFilter !== 'all' ? 'xl:grid-cols-4' : ''} gap-2">
          ${pills || '<p class="text-xs text-ink-2 col-span-4">ไม่พบคำค้นหานี้ในโซนนี้</p>'}
        </div>
      </div>
    `;
  }).join('');

  // Selected draft badge
  const chosen = EMOTION_BY_ID[ctx.state.selectedEmotionDraft] || EMOTION_BY_ID.inspired;
  const badge = document.getElementById('selectedEmotionPreviewBadge');
  badge.textContent = `${chosen.emoji} ${chosen.th} (${chosen.en}) · ${chosen.quadrantTitle}`;

  // Highlight the active quadrant filter
  document.querySelectorAll('.qfilter-btn').forEach(btn => {
    const active = btn.getAttribute('data-qfilter') === qFilter;
    btn.setAttribute('aria-pressed', String(active));
    btn.className = active
      ? 'qfilter-btn px-3 min-h-11 rounded-full text-xs font-semibold border border-focus bg-focus/10 text-focus flex items-center gap-2'
      : 'qfilter-btn px-3 min-h-11 rounded-full text-xs font-medium border border-line bg-surface text-ink hover:bg-paper flex items-center gap-2';
  });

  // Highlight active context tags
  document.querySelectorAll('.ctx-tag').forEach(btn => {
    const ctxTag = btn.getAttribute('data-ctx');
    const active = ctx.state.selectedMoodContexts.includes(ctxTag);
    btn.setAttribute('aria-pressed', String(active));
    btn.className = active
      ? 'ctx-tag px-3 min-h-11 lg:min-h-9 rounded-full text-xs font-semibold border border-focus bg-focus/10 text-focus'
      : 'ctx-tag px-3 min-h-11 lg:min-h-9 rounded-full text-xs font-medium border border-line bg-surface text-ink';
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
    const hex = emo ? emo.hex : (document.documentElement.classList.contains('dark') ? '#2C3639' : '#EEF1EF');
    const isSel = d === ctx.state.selectedDate ? 'ring-2 ring-ink' : '';
    cells.push(`<button type="button" data-jumpdate="${d}" style="background-color:${hex}" aria-label="${d}: ${emo ? emo.th : 'ไม่มีบันทึก'}" class="w-4 h-4 rounded-[4px] heatmap-cell ${isSel}" title="${d}: ${emo ? emo.emoji + ' ' + emo.th + ' (' + emo.en + ')' : 'ไม่มีบันทึก'}"></button>`);
  }
  hmContainer.innerHTML = `<div class="grid grid-rows-7 grid-flow-col gap-1.5 w-max">${cells.join('')}</div>`;
  hmContainer.scrollLeft = hmContainer.scrollWidth; // start at today, not six months ago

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
      <div data-jumpdate="${item.date}" class="p-3.5 rounded-2xl border border-line hover:bg-paper cursor-pointer transition flex items-start gap-3">
        <span class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0" style="background-color:${emo.hex}25">${emo.emoji}</span>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold">${emo.th} (${emo.en})</span>
            <span class="text-xs tabular-nums text-ink-2">${item.date}</span>
          </div>
          <p class="text-xs text-ink-2 truncate mt-0.5">${item.entry.note || 'เช็คอินอารมณ์ประจำวัน'}</p>
        </div>
      </div>
    `;
  }).join('');
}

/** Save a mood check-in on the selected day. */
export function addMoodCheckIn(emoId: string, note: string, contexts: string[] = []) {
  const dStr = ctx.state.selectedDate;
  if (!ctx.state.moods[dStr]) ctx.state.moods[dStr] = [];
  const emo = EMOTION_BY_ID[emoId] || EMOTION_BY_ID.inspired;
  ctx.state.moods[dStr].push({
    id: 'md_' + Date.now(),
    emotionId: emoId,
    emoId,
    quadrant: emo.quadrant,
    note: note || 'เช็คอินความรู้สึกประจำวัน',
    contexts,
    time: new Date().toTimeString().slice(0, 5)
  });
  ctx.saveState(false, { dirtyDate: dStr, syncRoot: false });
  buzz();
  ctx.renderAll();
  ctx.showToast(`บันทึกอารมณ์ "${emo.emoji} ${emo.th}" ลงวันที่ ${dStr} แล้ว!`);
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
    const noteInput = document.getElementById('inputMoodNote') as HTMLInputElement;
    const note = noteInput.value.trim();
    noteInput.value = '';
    addMoodCheckIn(ctx.state.selectedEmotionDraft || 'inspired', note, [...ctx.state.selectedMoodContexts]);
  });
}
