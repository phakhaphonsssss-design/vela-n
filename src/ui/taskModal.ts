// Task / routine builder modal (create & edit).
import type { AppCtx } from '../appContext';

let ctx: AppCtx;

export function initTaskModal(appCtx: AppCtx) {
  ctx = appCtx;
}

let modalTask: HTMLElement | null = null;

export function openTaskModal(defaultDate = ctx.state.selectedDate, defaultRecurrence = 'once', editTaskObj = null) {
  const editIdInput = document.getElementById('inputModalTaskEditId') as HTMLInputElement;
  const editIsRoutineInput = document.getElementById('inputModalTaskEditIsRoutine') as HTMLInputElement;
  if (editTaskObj) {
    editIdInput.value = editTaskObj.id;
    editIsRoutineInput.value = editTaskObj.isRoutine ? 'true' : 'false';
    (document.getElementById('inputModalTaskTitle') as HTMLInputElement).value = editTaskObj.title || '';
    (document.getElementById('selectModalTaskPriority') as HTMLInputElement).value = String(editTaskObj.priority || 3);
    (document.getElementById('selectModalTaskCategory') as HTMLInputElement).value = editTaskObj.category || 'work';
    (document.getElementById('inputModalTaskTime') as HTMLInputElement).value = editTaskObj.time || '10:00';
    (document.getElementById('inputModalTaskDuration') as HTMLInputElement).value = editTaskObj.duration || 45;
    (document.getElementById('selectModalTaskRecurrence') as HTMLInputElement).value = editTaskObj.isRoutine ? (editTaskObj.recurrence || 'daily') : 'once';
    (document.getElementById('inputModalTaskDate') as HTMLInputElement).value = editTaskObj.date || editTaskObj.anchorDate || ctx.state.selectedDate;
  } else {
    editIdInput.value = '';
    editIsRoutineInput.value = 'false';
    (document.getElementById('formModalTask') as HTMLFormElement).reset();
    (document.getElementById('inputModalTaskDate') as HTMLInputElement).value = defaultDate;
    (document.getElementById('selectModalTaskRecurrence') as HTMLInputElement).value = defaultRecurrence;
  }
  modalTask.classList.remove('hidden');
  modalTask.classList.add('flex');
}

export function closeTaskModal() {
  modalTask.classList.add('hidden');
  modalTask.classList.remove('flex');
}

export function bindTaskModalEvents() {
  modalTask = document.getElementById('modalTaskBuilder');
  document.getElementById('btnQuickAddTask')?.addEventListener('click', () => openTaskModal(ctx.state.selectedDate, 'once'));
  document.getElementById('btnOpenNewTaskModal')?.addEventListener('click', () => openTaskModal(ctx.state.selectedDate, 'once'));
  document.getElementById('btnCloseTaskModal')?.addEventListener('click', closeTaskModal);
  document.getElementById('btnCancelTaskModal')?.addEventListener('click', closeTaskModal);

  document.getElementById('formModalTask').addEventListener('submit', e => {
    e.preventDefault();
    const editId = (document.getElementById('inputModalTaskEditId') as HTMLInputElement).value;
    const wasRoutine = (document.getElementById('inputModalTaskEditIsRoutine') as HTMLInputElement).value === 'true';
    const title = (document.getElementById('inputModalTaskTitle') as HTMLInputElement).value.trim();
    if (!title) return;
    const priority = Number((document.getElementById('selectModalTaskPriority') as HTMLInputElement).value) || 3;
    const category = (document.getElementById('selectModalTaskCategory') as HTMLInputElement).value || 'work';
    const time = (document.getElementById('inputModalTaskTime') as HTMLInputElement).value || '10:00';
    const duration = Number((document.getElementById('inputModalTaskDuration') as HTMLInputElement).value) || 45;
    const recurrence = (document.getElementById('selectModalTaskRecurrence') as HTMLInputElement).value || 'once';
    const date = (document.getElementById('inputModalTaskDate') as HTMLInputElement).value || ctx.state.selectedDate;

    // If editing an existing item, remove old entry first
    if (editId) {
      if (wasRoutine) {
        ctx.state.routines = ctx.state.routines.filter(r => r.id !== editId);
      } else {
        ctx.state.todos = ctx.state.todos.filter(t => t.id !== editId);
      }
    }

    if (recurrence === 'once') {
      ctx.state.todos.push({
        id: editId || ('td_' + Date.now()),
        title,
        priority,
        category,
        time,
        duration,
        date,
        completed: false
      });
      ctx.showToast(editId ? `อัปเดตงาน "${title}" เรียบร้อยแล้ว` : `บันทึกงาน "${title}" ลงวันที่ ${date} แล้ว`);
    } else {
      ctx.state.routines.push({
        id: editId || ('rt_' + Date.now()),
        title,
        priority: recurrence === 'yearly' ? 1 : priority,
        category: recurrence === 'yearly' ? 'anniversary' : category,
        time,
        duration,
        recurrence,
        anchorDate: date,
        monthDay: date.slice(5, 10),
        completedDates: {}
      });
      ctx.showToast(recurrence === 'yearly' ? `บันทึกวันสำคัญประจำปี "${title}" แล้ว!` : `บันทึกกิจวัตร "${title}" เรียบร้อยแล้ว`);
    }
    (document.getElementById('formModalTask') as HTMLFormElement).reset();
    ctx.saveState();
    closeTaskModal();
    ctx.renderAll();
  });
}
