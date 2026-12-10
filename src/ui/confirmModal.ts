// Safety confirmation modal (delete / clear-all), with an optional "I understand" checkbox.

let pendingConfirmCallback: (() => void) | null = null;

export function openSafetyConfirm({ title, message, confirmText = 'ยืนยันการลบ', requireCheckbox = false, onConfirm }: {
  title?: string;
  message?: string;
  confirmText?: string;
  requireCheckbox?: boolean;
  onConfirm: () => void;
}) {
  const modal = document.getElementById('modalConfirmAction');
  const titleEl = document.getElementById('confirmModalTitle');
  const msgEl = document.getElementById('confirmModalMessage');
  const execBtn = document.getElementById('btnExecuteConfirmModal') as HTMLButtonElement;
  const chkWrapper = document.getElementById('confirmSafetyCheckWrapper');
  const chkInput = document.getElementById('chkConfirmWipeUnderstand') as HTMLInputElement;

  titleEl.textContent = title || 'ยืนยันการทำรายการ';
  msgEl.textContent = message || 'คุณแน่ใจหรือไม่ว่าต้องการดำเนินการนี้?';
  execBtn.textContent = confirmText;
  pendingConfirmCallback = onConfirm;

  if (requireCheckbox) {
    chkWrapper.classList.remove('hidden');
    chkWrapper.classList.add('flex');
    chkInput.checked = false;
    execBtn.disabled = true;
  } else {
    chkWrapper.classList.add('hidden');
    chkWrapper.classList.remove('flex');
    execBtn.disabled = false;
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

export function closeSafetyConfirm() {
  const modal = document.getElementById('modalConfirmAction');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  pendingConfirmCallback = null;
}

export function bindConfirmModalEvents() {
  document.getElementById('btnCancelConfirmModal').addEventListener('click', closeSafetyConfirm);
  document.getElementById('chkConfirmWipeUnderstand').addEventListener('change', e => {
    (document.getElementById('btnExecuteConfirmModal') as HTMLButtonElement).disabled = !(e.target as HTMLInputElement).checked;
  });
  document.getElementById('btnExecuteConfirmModal').addEventListener('click', () => {
    if (typeof pendingConfirmCallback === 'function') {
      const fn = pendingConfirmCallback;
      closeSafetyConfirm();
      fn();
    } else {
      closeSafetyConfirm();
    }
  });
}
