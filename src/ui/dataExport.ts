// Data export: CSV report (Excel / Google Sheets) and JSON backup download.
import type { AppCtx } from '../appContext';
import { EMOTION_BY_ID } from '../data/emotions';
import { getTodayISO } from '../utils/dates';

let ctx: AppCtx;

export function initDataExport(appCtx: AppCtx) {
  ctx = appCtx;
}

export function exportCsvReport() {
  const allDatesSet = new Set([
    ...Object.keys(ctx.state.logs || {}),
    ...Object.keys(ctx.state.moods || {}),
    ...Object.keys(ctx.state.reflections || {})
  ]);
  const sortedDates = [...allDatesSet].sort();
  if (sortedDates.length === 0) {
    sortedDates.push(ctx.state.selectedDate || getTodayISO());
  }

  const headers = ['Date', 'Emotion_TH', 'Emotion_EN', ...ctx.state.trackers.map(t => `${t.name} (${t.unit})`), 'Daily_Win', 'Gratitude', 'Factors'];
  const rows = [headers.join(',')];

  sortedDates.forEach(d => {
    const mList = ctx.state.moods[d] || [];
    const latestMood = mList.length ? EMOTION_BY_ID[mList[mList.length - 1].emotionId] : null;
    const dLog = ctx.state.logs[d] || {};
    const ref = (ctx.state.reflections && ctx.state.reflections[d]) || {};
    const cols = [
      d,
      `"${latestMood ? latestMood.th : ''}"`,
      `"${latestMood ? latestMood.en : ''}"`,
      ...ctx.state.trackers.map(t => Number(dLog[t.id] || 0)),
      `"${(ref.win || '').replace(/"/g, '""')}"`,
      `"${(ref.gratitude || '').replace(/"/g, '""')}"`,
      `"${(ref.factors || []).join('; ')}"`
    ];
    rows.push(cols.join(','));
  });

  const csvContent = '\uFEFF' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vela-life-report-${getTodayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  ctx.showToast('ส่งออกไฟล์ตาราง CSV สำหรับ Excel / Google Sheets สำเร็จ!');
}

export function bindDataExportEvents() {
  document.getElementById('btnExportCsvReport').addEventListener('click', exportCsvReport);

  const exportJsonBackup = () => {
    const blob = new Blob([JSON.stringify(ctx.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vela-backup-${getTodayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    ctx.showToast('ดาวน์โหลดไฟล์ Backup สำเร็จ');
  };
  // Desktop sidebar + account/settings modal (the only place on mobile).
  document.getElementById('btnExportJsonBackup').addEventListener('click', exportJsonBackup);
  document.getElementById('btnExportJsonBackupAuth')?.addEventListener('click', exportJsonBackup);
}
