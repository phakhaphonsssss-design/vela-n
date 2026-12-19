// Day task list (routines + dated to-dos) and the toggle / delete actions on it.
import type { AppCtx } from '../appContext';
import { doesRoutineApplyOnDate } from '../utils/routines';
import { saveUndoSnapshot } from './toast';
import { openSafetyConfirm } from './confirmModal';
import { buzz } from './haptics';

let ctx: AppCtx;

export function initTaskActions(appCtx: AppCtx) {
  ctx = appCtx;
}

export function getCombinedTasksForDate(dateStr) {
  const list = [];
  // 1. Recurring routines applicable to this day
  ctx.state.routines.forEach(rt => {
    if (doesRoutineApplyOnDate(rt, dateStr)) {
      list.push({
        id: rt.id,
        isRoutine: true,
        title: rt.title,
        priority: Number(rt.priority) || 3,
        category: rt.category || 'personal',
        time: rt.time || '09:00',
        duration: rt.duration || 30,
        recurrence: rt.recurrence,
        completed: Boolean(rt.completedDates && rt.completedDates[dateStr])
      });
    }
  });
  // 2. Date-specific todos
  ctx.state.todos.forEach(td => {
    if (td.date === dateStr) {
      list.push({
        id: td.id,
        isRoutine: false,
        title: td.title,
        priority: Number(td.priority) || 3,
        category: td.category || 'personal',
        time: td.time || '10:00',
        duration: td.duration || 30,
        recurrence: 'once',
        completed: Boolean(td.completed)
      });
    }
  });

  // Sort by Priority (P1 -> P4) then by Time
  list.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return (a.time || '').localeCompare(b.time || '');
  });
  return list;
}

export function toggleTaskCompletion(taskId, isRoutine, dateStr) {
  if (isRoutine) {
    const rt = ctx.state.routines.find(r => r.id === taskId);
    if (rt) {
      if (!rt.completedDates) rt.completedDates = {};
      rt.completedDates[dateStr] = !rt.completedDates[dateStr];
      if (rt.completedDates[dateStr]) buzz();
    }
  } else {
    const td = ctx.state.todos.find(t => t.id === taskId);
    if (td) {
      td.completed = !td.completed;
      if (td.completed) buzz();
    }
  }
  ctx.saveState();
  ctx.renderAll();
}

export function deleteTaskItem(taskId, isRoutine) {
  const itemObj = isRoutine
    ? ctx.state.routines.find(r => r.id === taskId)
    : ctx.state.todos.find(t => t.id === taskId);
  const itemTitle = itemObj ? itemObj.title : 'รายการนี้';

  openSafetyConfirm({
    title: isRoutine ? `ลบกิจวัตร / วันสำคัญ "${itemTitle}"?` : `ลบงาน "${itemTitle}"?`,
    message: isRoutine
      ? 'รายการที่ทำซ้ำนี้จะถูกลบออกจากตารางทุกวัน (คุณสามารถกดเรียกคืนได้ทันทีหากลบผิด)'
      : 'รายการนี้จะถูกลบออกจากรายการของวันดังกล่าว',
    confirmText: 'ลบรายการ',
    requireCheckbox: false,
    onConfirm: () => {
      saveUndoSnapshot();
      if (isRoutine) {
        ctx.state.routines = ctx.state.routines.filter(r => r.id !== taskId);
      } else {
        ctx.state.todos = ctx.state.todos.filter(t => t.id !== taskId);
      }
      ctx.saveState();
      ctx.renderAll();
      ctx.showToast(`ลบ "${itemTitle}" แล้ว`, 'info', true);
    }
  });
}
