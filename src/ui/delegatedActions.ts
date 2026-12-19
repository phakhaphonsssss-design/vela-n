// Delegated click/change handlers on document.body for re-rendered controls:
// section collapse, onboarding chips, day jumps, tracker +/-/hit/input, task toggle/edit/delete,
// mood/photo delete, photo lightbox, preset trackers. The if-chain order matters (first match returns).
import type { AppCtx } from '../appContext';
import { CURATED_PRESET_TRACKERS } from '../data/presets';
import { renderTodayHubFast } from '../render';
import { applySectionCollapsePrefs } from '../views/today';
import { renderMoodAtlasView } from '../views/mood';
import { renderDailyPhotoMemories } from '../views/journal';
import { openWeeklyReviewModal } from './weeklyReview';
import { handleOnboardToggleClick, handleOnboardChange } from './onboarding';
import { openTaskModal } from './taskModal';
import { buzz } from './haptics';
import { openTrackerModal } from './trackerModal';
import { toggleTaskCompletion, deleteTaskItem } from './taskActions';
import { handleOpenLightboxClick } from './lightbox';
import { saveUndoSnapshot } from './toast';
import { openSafetyConfirm } from './confirmModal';

let ctx: AppCtx;

export function initDelegatedActions(appCtx: AppCtx) {
  ctx = appCtx;
}

export function bindDelegatedEvents() {
  // Delegated Clicks for Dynamic Elements (Trackers, Heatmaps, Emotions, Tasks, Collapsible Sections, Onboarding)
  document.body.addEventListener('click', (e: MouseEvent & { target: HTMLElement }) => {
    const toggleSecBtn = e.target.closest('[data-toggle-section]');
    if (toggleSecBtn) {
      const key = toggleSecBtn.getAttribute('data-toggle-section');
      if (!ctx.state.sectionPrefs) ctx.state.sectionPrefs = {};
      ctx.state.sectionPrefs[key] = !ctx.state.sectionPrefs[key];
      applySectionCollapsePrefs();
      ctx.saveState(false, { syncRoot: true });
      return;
    }

    if (e.target.closest('[data-open-weekly-review]')) {
      openWeeklyReviewModal();
      return;
    }

    if (handleOnboardToggleClick(e.target)) return;

    const jumpBtn = e.target.closest('[data-jumpdate]');
    if (jumpBtn) {
      const targetDate = jumpBtn.getAttribute('data-jumpdate');
      ctx.selectDateAndInspect(targetDate, false);
      ctx.showToast(`เลือกดูข้อมูลวันที่ ${targetDate}`);
      return;
    }

    const jumpHubBtn = e.target.closest('[data-jumpdate-hub]');
    if (jumpHubBtn) {
      const targetDate = jumpHubBtn.getAttribute('data-jumpdate-hub');
      ctx.selectDateAndInspect(targetDate, true);
      document.getElementById('mainViewTitle').focus({ preventScroll: true }); // the pressed day is hidden now
      ctx.showToast(`เปิดดูรายละเอียดของวันที่ ${targetDate}`);
      return;
    }

    const hitBtn = e.target.closest('[data-trk-hit]');
    if (hitBtn) {
      const trId = hitBtn.getAttribute('data-trk-hit');
      const tr = ctx.state.trackers.find(t => t.id === trId);
      if (tr) {
        if (!ctx.state.logs[ctx.state.selectedDate]) ctx.state.logs[ctx.state.selectedDate] = {};
        const cur = Number(ctx.state.logs[ctx.state.selectedDate][trId] || 0);
        ctx.state.logs[ctx.state.selectedDate][trId] = cur >= tr.target ? 0 : tr.target;
        ctx.saveState(false, { dirtyDate: ctx.state.selectedDate, syncRoot: false });
        renderTodayHubFast();
        if (ctx.state.logs[ctx.state.selectedDate][trId] >= tr.target) {
          buzz();
          ctx.showToast(`ทำเป้าหมาย "${tr.name}" ครบ ${tr.target} ${tr.unit} แล้ว!`);
        }
      }
      return;
    }

    const editTaskBtn = e.target.closest('[data-edit-task]');
    if (editTaskBtn) {
      const tId = editTaskBtn.getAttribute('data-edit-task');
      const isRt = editTaskBtn.getAttribute('data-is-routine') === 'true';
      const found = isRt
        ? ctx.state.routines.find(r => r.id === tId)
        : ctx.state.todos.find(t => t.id === tId);
      if (found) {
        openTaskModal(ctx.state.selectedDate, isRt ? found.recurrence : 'once', { ...found, isRoutine: isRt });
      }
      return;
    }

    const incBtn = e.target.closest('[data-trk-inc]');
    if (incBtn) {
      const trId = incBtn.getAttribute('data-trk-inc');
      const tr = ctx.state.trackers.find(t => t.id === trId);
      if (tr) {
        if (!ctx.state.logs[ctx.state.selectedDate]) ctx.state.logs[ctx.state.selectedDate] = {};
        const cur = Number(ctx.state.logs[ctx.state.selectedDate][trId] || 0);
        ctx.state.logs[ctx.state.selectedDate][trId] = +(cur + (tr.step || 1)).toFixed(1);
        buzz();
        ctx.saveState(false, { dirtyDate: ctx.state.selectedDate, syncRoot: false });
        renderTodayHubFast();
      }
      return;
    }

    const decBtn = e.target.closest('[data-trk-dec]');
    if (decBtn) {
      const trId = decBtn.getAttribute('data-trk-dec');
      const tr = ctx.state.trackers.find(t => t.id === trId);
      if (tr) {
        if (!ctx.state.logs[ctx.state.selectedDate]) ctx.state.logs[ctx.state.selectedDate] = {};
        const cur = Number(ctx.state.logs[ctx.state.selectedDate][trId] || 0);
        ctx.state.logs[ctx.state.selectedDate][trId] = Math.max(0, +(cur - (tr.step || 1)).toFixed(1));
        ctx.saveState(false, { dirtyDate: ctx.state.selectedDate, syncRoot: false });
        renderTodayHubFast();
      }
      return;
    }

    const editTrkBtn = e.target.closest('[data-edit-tracker]');
    if (editTrkBtn) {
      openTrackerModal(editTrkBtn.getAttribute('data-edit-tracker'));
      return;
    }

    const delTrkBtn = e.target.closest('[data-del-tracker]');
    if (delTrkBtn) {
      const trId = delTrkBtn.getAttribute('data-del-tracker');
      if (ctx.state.trackers.length <= 1) {
        ctx.showToast('ต้องมีหัวข้อแทร็กอย่างน้อย 1 หัวข้อ', 'error');
        return;
      }
      const trObj = ctx.state.trackers.find(t => t.id === trId);
      const trName = trObj ? trObj.name : 'หัวข้อนี้';
      openSafetyConfirm({
        title: `ยืนยันการลบหัวข้อ "${trName}"?`,
        message: 'เมื่อลบแล้ว ตาราง Heatmap ของหัวข้อนี้จะถูกนำออกจากหน้าแสดงผล (สามารถกดเรียกคืนได้ทันทีหากกดผิด)',
        confirmText: 'ลบหัวข้อแทร็ก',
        requireCheckbox: false,
        onConfirm: () => {
          saveUndoSnapshot();
          ctx.state.trackers = ctx.state.trackers.filter(t => t.id !== trId);
          ctx.saveState();
          ctx.renderAll();
          ctx.showToast(`ลบหัวข้อ "${trName}" แล้ว`, 'info', true);
        }
      });
      return;
    }

    const pickEmotionBtn = e.target.closest('[data-pick-emotion]');
    if (pickEmotionBtn) {
      ctx.state.selectedEmotionDraft = pickEmotionBtn.getAttribute('data-pick-emotion');
      renderMoodAtlasView();
      return;
    }

    const toggleTaskBtn = e.target.closest('[data-toggle-task]');
    if (toggleTaskBtn) {
      const taskId = toggleTaskBtn.getAttribute('data-toggle-task');
      const isRoutine = toggleTaskBtn.getAttribute('data-is-routine') === 'true';
      const taskDate = toggleTaskBtn.getAttribute('data-task-date') || ctx.state.selectedDate;
      toggleTaskCompletion(taskId, isRoutine, taskDate);
      return;
    }

    const delTaskBtn = e.target.closest('[data-del-task]');
    if (delTaskBtn) {
      const taskId = delTaskBtn.getAttribute('data-del-task');
      const isRoutine = delTaskBtn.getAttribute('data-is-routine') === 'true';
      deleteTaskItem(taskId, isRoutine);
      return;
    }

    const addTaskDateBtn = e.target.closest('[data-add-task-date]');
    if (addTaskDateBtn) {
      openTaskModal(addTaskDateBtn.getAttribute('data-add-task-date'), 'once');
      return;
    }

    if (e.target.id === 'btnAddRoutineDirect') {
      openTaskModal(ctx.state.selectedDate, 'daily');
      return;
    }

    if (e.target.closest('#dropzoneEmptyPhoto') || e.target.closest('#btnAddMorePhotoTile')) {
      document.getElementById('inputPhotoUpload').click();
      return;
    }

    const delMoodBtn = e.target.closest('[data-del-mood-idx]');
    if (delMoodBtn) {
      e.stopPropagation();
      const mIdx = Number(delMoodBtn.getAttribute('data-del-mood-idx'));
      const mDate = delMoodBtn.getAttribute('data-del-mood-date') || ctx.state.selectedDate;
      if (ctx.state.moods && ctx.state.moods[mDate] && ctx.state.moods[mDate][mIdx] !== undefined) {
        saveUndoSnapshot();
        ctx.state.moods[mDate].splice(mIdx, 1);
        ctx.saveState();
        ctx.renderAll();
        ctx.showToast('ลบบันทึกอารมณ์รายการนี้แล้ว', 'info', true);
      }
      return;
    }

    const delPhotoBtn = e.target.closest('[data-del-photo]');
    if (delPhotoBtn) {
      e.stopPropagation();
      const pId = delPhotoBtn.getAttribute('data-del-photo');
      const dStr = ctx.state.selectedDate;
      openSafetyConfirm({
        title: 'ยืนยันการลบรูปภาพนี้?',
        message: `รูปภาพนี้จะถูกลบออกจากอัลบั้มของวันที่ ${dStr}`,
        confirmText: 'ลบรูปภาพ',
        requireCheckbox: false,
        onConfirm: () => {
          saveUndoSnapshot();
          if (ctx.state.photos && ctx.state.photos[dStr]) {
            ctx.state.photos[dStr] = ctx.state.photos[dStr].filter(p => p.id !== pId);
            ctx.saveState(false, { deletedPhotoId: pId, photosChanged: true, syncRoot: false });
            renderDailyPhotoMemories();
            ctx.showToast('ลบรูปภาพแล้ว', 'info', true);
          }
        }
      });
      return;
    }

    if (handleOpenLightboxClick(e.target)) return;

    const presetBtn = e.target.closest('[data-add-preset]');
    if (presetBtn) {
      const presetId = presetBtn.getAttribute('data-add-preset');
      const found = CURATED_PRESET_TRACKERS.find(p => p.id === presetId);
      if (found && !ctx.state.trackers.some(t => t.id === found.id)) {
        ctx.state.trackers.push({
          id: found.id,
          name: found.name,
          icon: found.icon,
          unit: found.unit,
          target: found.target,
          step: found.step,
          weeklyGoal: 5,
          color: found.color
        });
        ctx.saveState(false, { syncRoot: true });
        ctx.renderAll();
        ctx.showToast(`เพิ่มหัวข้อ "${found.name}" เข้าตารางและ Spider Graph แล้ว!`);
      }
    }
  });

  // Direct numeric input change for trackers & onboarding step 2 controls
  document.body.addEventListener('change', (e: Event & { target: HTMLElement }) => {
    if (handleOnboardChange(e.target)) return;
    const trkInput = e.target.closest('[data-trk-input]');
    if (trkInput) {
      const trId = trkInput.getAttribute('data-trk-input');
      const val = Math.max(0, Number((trkInput as HTMLInputElement).value) || 0);
      if (!ctx.state.logs[ctx.state.selectedDate]) ctx.state.logs[ctx.state.selectedDate] = {};
      ctx.state.logs[ctx.state.selectedDate][trId] = val;
      ctx.saveState(false, { dirtyDate: ctx.state.selectedDate, syncRoot: false });
      renderTodayHubFast();
    }
  });
}
