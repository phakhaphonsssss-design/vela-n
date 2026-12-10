// 3-step onboarding wizard: pick trackers, set targets, finish.
// The step-1 chips and step-2 inputs are re-rendered, so app.ts's delegated click/change
// handlers call handleOnboardToggleClick / handleOnboardChange at their original position.
import type { AppCtx } from '../appContext';
import { clampWeeklyGoal } from '../utils/lifeMetrics';
import { buildDefaultState } from '../state/localState';
import { CURATED_PRESET_TRACKERS } from '../data/presets';

let ctx: AppCtx;

export function initOnboarding(appCtx: AppCtx) {
  ctx = appCtx;
}

let modalOnboarding: HTMLElement | null = null;
let onboardingStep = 1;
let onboardingDraftTrackers = [];
let ONBOARDING_CATALOG = [];

function renderOnboardingStep() {
  const stepLabel = document.getElementById('onboardingStepLabel');
  const stepTitle = document.getElementById('onboardingStepTitle');
  const s1 = document.getElementById('onboardingStep1');
  const s2 = document.getElementById('onboardingStep2');
  const s3 = document.getElementById('onboardingStep3');
  const prevBtn = document.getElementById('btnOnboardingPrev');
  const nextBtn = document.getElementById('btnOnboardingNext');
  const finBtn = document.getElementById('btnOnboardingFinish');

  if (stepLabel) stepLabel.textContent = `ขั้นตอนที่ ${onboardingStep} / 3`;
  s1?.classList.toggle('hidden', onboardingStep !== 1);
  s2?.classList.toggle('hidden', onboardingStep !== 2);
  s3?.classList.toggle('hidden', onboardingStep !== 3);
  prevBtn?.classList.toggle('hidden', onboardingStep === 1);
  nextBtn?.classList.toggle('hidden', onboardingStep === 3);
  finBtn?.classList.toggle('hidden', onboardingStep !== 3);

  if (onboardingStep === 1) {
    if (stepTitle) stepTitle.textContent = 'เลือก 3–6 เรื่องที่คุณอยากดูแล';
    const picker = document.getElementById('onboardingHabitPicker');
    if (picker) {
      picker.innerHTML = ONBOARDING_CATALOG.map((item) => {
        const selected = onboardingDraftTrackers.some((t) => t.id === item.id);
        return `
          <button type="button" data-onboard-toggle="${item.id}" class="p-3 rounded-2xl border text-left transition flex items-center justify-between gap-2 ${selected ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40' : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'}">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="text-xl">${item.icon}</span>
              <div class="min-w-0">
                <p class="text-xs font-bold truncate">${item.name}</p>
                <p class="text-[10px] font-mono text-zinc-500">${item.target} ${item.unit}/วัน</p>
              </div>
            </div>
            <span class="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${selected ? 'bg-indigo-600 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-500'}">${selected ? '✓' : '+'}</span>
          </button>
        `;
      }).join('');
    }
  } else if (onboardingStep === 2) {
    if (stepTitle) stepTitle.textContent = 'ปรับเป้าหมายต่อวัน & ความถี่ต่อสัปดาห์';
    const list = document.getElementById('onboardingTargetsList');
    if (list) {
      list.innerHTML = onboardingDraftTrackers.map((tr) => `
        <div class="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/80 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-[130px]">
            <span class="text-lg">${tr.icon}</span>
            <span class="text-xs font-bold">${tr.name}</span>
          </div>
          <div class="flex items-center gap-2">
            <input type="number" data-onboard-target="${tr.id}" value="${tr.target}" min="1" step="${tr.step || 1}" class="w-16 text-xs font-mono text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1" />
            <span class="text-[11px] text-zinc-500">${tr.unit}</span>
            <select data-onboard-weekly="${tr.id}" class="text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1">
              ${[7, 6, 5, 4, 3, 2, 1].map((d) => `<option value="${d}" ${clampWeeklyGoal(tr.weeklyGoal ?? 7) === d ? 'selected' : ''}>${d === 7 ? 'ทุกวัน (7)' : `${d} วัน/สัปดาห์`}</option>`).join('')}
            </select>
          </div>
        </div>
      `).join('');
    }
  } else {
    if (stepTitle) stepTitle.textContent = 'พร้อมเริ่มต้นใช้งานแล้ว';
    const summary = document.getElementById('onboardingSummaryText');
    if (summary) {
      summary.textContent = `คุณเลือก ${onboardingDraftTrackers.length} หัวข้อหลัก (${onboardingDraftTrackers.map((t) => t.icon + ' ' + t.name).join(' · ')})`;
    }
  }
}

function openOnboardingModal() {
  onboardingStep = 1;
  onboardingDraftTrackers = ctx.state.trackers.map((t) => ({ ...t, weeklyGoal: clampWeeklyGoal(t.weeklyGoal ?? 7) }));
  renderOnboardingStep();
  modalOnboarding?.classList.remove('hidden');
  modalOnboarding?.classList.add('flex');
}
export function closeOnboardingModal() {
  modalOnboarding?.classList.add('hidden');
  modalOnboarding?.classList.remove('flex');
}

export function bindOnboardingEvents() {
  // 3-Step Quick Onboarding Wizard
  modalOnboarding = document.getElementById('modalOnboarding');
  onboardingStep = 1;
  onboardingDraftTrackers = [];
  ONBOARDING_CATALOG = [
    ...buildDefaultState().trackers,
    ...CURATED_PRESET_TRACKERS.filter((p) => !['energy'].includes(p.id)).map((p) => ({
      id: p.id, name: p.name, icon: p.icon, unit: p.unit, target: p.target, step: p.step, color: p.color, weeklyGoal: 5
    }))
  ];

  document.getElementById('btnStartOnboarding')?.addEventListener('click', openOnboardingModal);
  document.getElementById('btnCloseOnboardingModal')?.addEventListener('click', closeOnboardingModal);
  document.getElementById('btnOnboardingPrev')?.addEventListener('click', () => {
    if (onboardingStep > 1) {
      onboardingStep--;
      renderOnboardingStep();
    }
  });
  document.getElementById('btnOnboardingNext')?.addEventListener('click', () => {
    if (onboardingStep === 1 && onboardingDraftTrackers.length === 0) {
      ctx.showToast('กรุณาเลือกอย่างน้อย 1 หัวข้อที่ต้องการติดตาม', 'error');
      return;
    }
    if (onboardingStep < 3) {
      onboardingStep++;
      renderOnboardingStep();
    }
  });
  document.getElementById('btnOnboardingFinish')?.addEventListener('click', () => {
    if (onboardingDraftTrackers.length > 0) {
      ctx.state.trackers = onboardingDraftTrackers.map((t) => ({
        ...t,
        target: Math.max(0.5, Number(t.target) || 1),
        weeklyGoal: clampWeeklyGoal(t.weeklyGoal ?? 7)
      }));
    }
    ctx.state.onboardingDone = true;
    ctx.saveState(false, { syncRoot: true });
    closeOnboardingModal();
    ctx.renderAll();
    ctx.showToast('🎯 ตั้งค่าเป้าหมายเรียบร้อย! เริ่มเช็คอินวันแรกได้เลย', 'success');
  });
}

/** Delegated click on a step-1 tracker chip. Returns true when it handled the click. */
export function handleOnboardToggleClick(target: Element): boolean {
  const onboardToggle = target.closest('[data-onboard-toggle]');
  if (onboardToggle) {
    const tid = onboardToggle.getAttribute('data-onboard-toggle');
    const exists = onboardingDraftTrackers.some((t) => t.id === tid);
    if (exists) {
      onboardingDraftTrackers = onboardingDraftTrackers.filter((t) => t.id !== tid);
    } else {
      const found = ONBOARDING_CATALOG.find((item) => item.id === tid);
      if (found) onboardingDraftTrackers.push({ ...found });
    }
    renderOnboardingStep();
    return true;
  }
  return false;
}

/** Delegated change on a step-2 target / weekly-goal control. Returns true when it handled the change. */
export function handleOnboardChange(target: Element): boolean {
  const onboardTarget = target.closest('[data-onboard-target]');
  if (onboardTarget) {
    const tid = onboardTarget.getAttribute('data-onboard-target');
    const tr = onboardingDraftTrackers.find((t) => t.id === tid);
    if (tr) tr.target = Math.max(0.5, Number((onboardTarget as HTMLInputElement).value) || 1);
    return true;
  }
  const onboardWeekly = target.closest('[data-onboard-weekly]');
  if (onboardWeekly) {
    const tid = onboardWeekly.getAttribute('data-onboard-weekly');
    const tr = onboardingDraftTrackers.find((t) => t.id === tid);
    if (tr) tr.weeklyGoal = clampWeeklyGoal((onboardWeekly as HTMLSelectElement).value);
    return true;
  }
  return false;
}
