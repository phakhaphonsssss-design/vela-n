// Command palette & global search (Ctrl+K / Cmd+K): menu shortcuts, tasks, routines, reflections.
import type { AppCtx } from '../appContext';
import { toggleDarkMode } from './theme';
import { exportCsvReport } from './dataExport';
import { renderTodosView } from '../views/todos';

let ctx: AppCtx;

export function initCommandPalette(appCtx: AppCtx) {
  ctx = appCtx;
}

let modalCmd: HTMLElement | null = null;
let inputCmd: HTMLInputElement | null = null;
let resultsCmd: HTMLElement | null = null;

export function renderCommandPaletteResults(query = '') {
  const q = query.trim().toLowerCase();
  const items = [
    { icon: '📅', title: 'ไปที่หน้า ภาพรวมรายวัน', sub: 'ทางลัดเมนู', action: () => ctx.switchView('today') },
    { icon: '🟩', title: 'ไปที่หน้า แทร็กเกอร์ & Heatmap', sub: 'ทางลัดเมนู', action: () => ctx.switchView('habits') },
    { icon: '🎭', title: 'ไปที่หน้า บันทึกอารมณ์', sub: 'ทางลัดเมนู', action: () => ctx.switchView('mood') },
    { icon: '✅', title: 'ไปที่หน้า งาน & กิจวัตร', sub: 'ทางลัดเมนู', action: () => ctx.switchView('todos') },
    { icon: '🗓️', title: 'ไปที่หน้า ปฏิทิน', sub: 'ทางลัดเมนู', action: () => ctx.switchView('calendar') },
    { icon: '🕸️', title: 'ไปที่หน้า สถิติ & กราฟใยแมงมุม', sub: 'ทางลัดเมนู', action: () => ctx.switchView('analytics') },
    { icon: '🌗', title: 'สลับโหมดสี สว่าง / มืด', sub: 'การแสดงผล', action: toggleDarkMode },
    { icon: '📊', title: 'ส่งออกรายงานตาราง CSV', sub: 'ส่งออกข้อมูล', action: exportCsvReport }
  ];

  // Search user's tasks, routines, reflections, and photo captions
  ctx.state.todos.forEach(td => {
    items.push({
      icon: td.completed ? '☑️' : '📌',
      title: td.title,
      sub: `งานวันที่ ${td.date} · เวลา ${td.time}`,
      action: () => ctx.selectDateAndInspect(td.date, true)
    });
  });
  ctx.state.routines.forEach(rt => {
    items.push({
      icon: rt.recurrence === 'yearly' ? '🎂' : '🔁',
      title: rt.title,
      sub: rt.recurrence === 'yearly' ? `วันสำคัญประจำปี (${rt.monthDay})` : `กิจวัตรซ้ำ · เวลา ${rt.time}`,
      action: () => { ctx.switchView('todos'); ctx.state.todoSubTab = 'routines'; renderTodosView(); }
    });
  });
  Object.entries(ctx.state.reflections || {}).forEach(([dStr, ref]: [string, any]) => {
    if (ref.win || ref.gratitude) {
      items.push({
        icon: '📝',
        title: `${ref.win || ''} ${ref.gratitude || ''}`.trim(),
        sub: `บันทึกประจำวันที่ ${dStr}`,
        action: () => ctx.selectDateAndInspect(dStr, true)
      });
    }
  });

  const filtered = items.filter(it => !q || it.title.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q)).slice(0, 12);
  resultsCmd.innerHTML = filtered.map((it, idx) => `
    <button type="button" data-cmd-idx="${idx}" class="w-full p-2.5 rounded-2xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-3 text-left transition">
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-sm shrink-0">${it.icon}</span>
        <span class="text-xs font-semibold truncate">${it.title}</span>
      </div>
      <span class="text-[10px] font-mono text-zinc-400 shrink-0">${it.sub}</span>
    </button>
  `).join('') || '<p class="text-xs text-zinc-400 py-6 text-center">ไม่พบรายการที่ค้นหา</p>';

  resultsCmd.querySelectorAll('[data-cmd-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = filtered[Number(btn.getAttribute('data-cmd-idx'))];
      closeCommandPalette();
      if (item && item.action) item.action();
    });
  });
}

export function openCommandPalette() {
  modalCmd.classList.remove('hidden');
  modalCmd.classList.add('flex');
  inputCmd.value = '';
  renderCommandPaletteResults('');
  setTimeout(() => inputCmd.focus(), 50);
}

export function closeCommandPalette() {
  modalCmd.classList.add('hidden');
  modalCmd.classList.remove('flex');
}

/** Looks up the palette elements and wires the open buttons (original position in setupEventListeners). */
export function bindCommandPaletteEvents() {
  modalCmd = document.getElementById('modalCommandPalette');
  inputCmd = document.getElementById('inputCommandSearch') as HTMLInputElement;
  resultsCmd = document.getElementById('commandPaletteResults');
  document.getElementById('btnOpenCommandPalette').addEventListener('click', openCommandPalette);
  const btnCmdMob = document.getElementById('btnOpenCommandMobile');
  if (btnCmdMob) btnCmdMob.addEventListener('click', openCommandPalette);
}

/** Close button, live search and Ctrl+K / Escape keys (registered after the shared backdrop handler, as before). */
export function bindCommandPaletteKeyEvents() {
  document.getElementById('btnCloseCommandPalette').addEventListener('click', closeCommandPalette);
  inputCmd.addEventListener('input', e => renderCommandPaletteResults((e.target as HTMLInputElement).value));

  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
    } else if (e.key === 'Escape') {
      closeCommandPalette();
    }
  });
}
