// Focus (pomodoro) timer and 1-minute box-breathing exercise. Both log mindfulness minutes.
import type { AppCtx } from '../appContext';

let ctx: AppCtx;

export function initWellbeingTools(appCtx: AppCtx) {
  ctx = appCtx;
}

export function bindFocusTimerEvents() {
  // Built-in Focus / Pomodoro Timer Logic
  let focusTimerSeconds = 25 * 60;
  let focusTimerInitialMinutes = 25;
  let focusTimerInterval = null;

  function updateFocusTimerDisplay() {
    const mins = String(Math.floor(focusTimerSeconds / 60)).padStart(2, '0');
    const secs = String(focusTimerSeconds % 60).padStart(2, '0');
    const el = document.getElementById('focusTimerDisplay');
    if (el) el.textContent = `${mins}:${secs}`;
  }

  document.querySelectorAll('.timer-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (focusTimerInterval) {
        clearInterval(focusTimerInterval);
        focusTimerInterval = null;
        document.getElementById('btnToggleFocusTimer').textContent = 'เริ่ม';
      }
      focusTimerInitialMinutes = Number(btn.getAttribute('data-timer-preset') || 25);
      focusTimerSeconds = focusTimerInitialMinutes * 60;
      document.querySelectorAll('.timer-preset-btn').forEach(b => {
        b.className = b === btn
          ? 'timer-preset-btn px-1.5 py-0.5 rounded text-[10px] font-mono bg-zinc-200 dark:bg-zinc-700 font-bold'
          : 'timer-preset-btn px-1.5 py-0.5 rounded text-[10px] font-mono text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800';
      });
      updateFocusTimerDisplay();
    });
  });

  document.getElementById('btnToggleFocusTimer').addEventListener('click', () => {
    const btn = document.getElementById('btnToggleFocusTimer');
    if (focusTimerInterval) {
      clearInterval(focusTimerInterval);
      focusTimerInterval = null;
      btn.textContent = 'ทำต่อ';
    } else {
      btn.textContent = 'หยุดพัก';
      focusTimerInterval = setInterval(() => {
        if (focusTimerSeconds > 0) {
          focusTimerSeconds--;
          updateFocusTimerDisplay();
        } else {
          clearInterval(focusTimerInterval);
          focusTimerInterval = null;
          btn.textContent = 'เริ่ม';
          // Automatically log completed focus minutes
          if (!ctx.state.logs[ctx.state.selectedDate]) ctx.state.logs[ctx.state.selectedDate] = {};
          const curFocus = Number(ctx.state.logs[ctx.state.selectedDate].mindfulness || 0);
          ctx.state.logs[ctx.state.selectedDate].mindfulness = curFocus + focusTimerInitialMinutes;
          ctx.saveState();
          ctx.renderAll();
          ctx.showToast(`🎉 โฟกัสครบ ${focusTimerInitialMinutes} นาที! บันทึกเข้าตารางวันนี้แล้ว`);
          focusTimerSeconds = focusTimerInitialMinutes * 60;
          updateFocusTimerDisplay();
        }
      }, 1000);
    }
  });

  document.getElementById('btnResetFocusTimer').addEventListener('click', () => {
    if (focusTimerInterval) {
      clearInterval(focusTimerInterval);
      focusTimerInterval = null;
    }
    document.getElementById('btnToggleFocusTimer').textContent = 'เริ่ม';
    focusTimerSeconds = focusTimerInitialMinutes * 60;
    updateFocusTimerDisplay();
  });

  document.getElementById('btnLogFocusMinutesNow').addEventListener('click', () => {
    const elapsedMins = Math.max(5, Math.round((focusTimerInitialMinutes * 60 - focusTimerSeconds) / 60) || focusTimerInitialMinutes);
    if (!ctx.state.logs[ctx.state.selectedDate]) ctx.state.logs[ctx.state.selectedDate] = {};
    const curFocus = Number(ctx.state.logs[ctx.state.selectedDate].mindfulness || 0);
    ctx.state.logs[ctx.state.selectedDate].mindfulness = curFocus + elapsedMins;
    ctx.saveState();
    ctx.renderAll();
    ctx.showToast(`+ บันทึกเวลาโฟกัส ${elapsedMins} นาทีเข้าตารางวันนี้แล้ว`);
  });
}

export function bindBreathingEvents() {
  // Interactive Box Breathing Exercise (How We Feel Regulation Station)
  let breathingInterval = null;
  let breathingSecondsLeft = 60;

  function stopBreathingSession(completed = false) {
    if (breathingInterval) {
      clearInterval(breathingInterval);
      breathingInterval = null;
    }
    document.getElementById('breathingVisualizerBox').classList.add('hidden');
    document.getElementById('breathingVisualizerBox').classList.remove('flex');
    document.getElementById('btnStartBreathing').classList.remove('hidden');
    document.getElementById('btnStopBreathing').classList.add('hidden');
    if (completed) {
      if (!ctx.state.logs[ctx.state.selectedDate]) ctx.state.logs[ctx.state.selectedDate] = {};
      ctx.state.logs[ctx.state.selectedDate].mindfulness = Number(ctx.state.logs[ctx.state.selectedDate].mindfulness || 0) + 1;
      ctx.saveState();
      ctx.renderAll();
      ctx.showToast('🌿 ฝึกหายใจครบ 1 นาทีแล้ว! บันทึกเวลาสมาธิเพิ่มให้เรียบร้อย');
    }
  }

  document.getElementById('btnStartBreathing').addEventListener('click', () => {
    breathingSecondsLeft = 60;
    const box = document.getElementById('breathingVisualizerBox');
    const circle = document.getElementById('breathingCircle');
    const label = document.getElementById('breathingInstructionLabel');
    const timerEl = document.getElementById('breathingTimerRemaining');

    box.classList.remove('hidden');
    box.classList.add('flex');
    document.getElementById('btnStartBreathing').classList.add('hidden');
    document.getElementById('btnStopBreathing').classList.remove('hidden');

    function runBreathStep() {
      const cycleSec = (60 - breathingSecondsLeft) % 12;
      if (cycleSec < 4) {
        circle.textContent = 'หายใจเข้า';
        circle.style.transform = 'scale(1.25)';
        label.textContent = 'สูดลมหายใจเข้าลึกๆ ช้าๆ (4 วินาที)...';
      } else if (cycleSec < 8) {
        circle.textContent = 'กลั้นไว้';
        circle.style.transform = 'scale(1.25)';
        label.textContent = 'ค้างลมหายใจไว้เบาๆ (4 วินาที)...';
      } else {
        circle.textContent = 'ผ่อนออก';
        circle.style.transform = 'scale(0.92)';
        label.textContent = 'ผ่อนลมหายใจออกทางปากช้าๆ (4 วินาที)...';
      }
      timerEl.textContent = `เหลือเวลา ${breathingSecondsLeft} วินาที`;
    }

    runBreathStep();
    breathingInterval = setInterval(() => {
      breathingSecondsLeft--;
      if (breathingSecondsLeft <= 0) {
        stopBreathingSession(true);
      } else {
        runBreathStep();
      }
    }, 1000);
  });

  document.getElementById('btnStopBreathing').addEventListener('click', () => stopBreathingSession(false));
}
