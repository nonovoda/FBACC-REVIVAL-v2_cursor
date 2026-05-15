export const createConfirmDialog = ({ root, onConfirm, onCancel }) => {
  const overlay = document.createElement('div');
  overlay.setAttribute('data-role', 'confirm-dialog');
  overlay.hidden = true;
  overlay.style.cssText = [
    'position:absolute',
    'inset:0',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:rgba(5,12,10,0.82)',
    'border-radius:14px',
    'z-index:2',
    'padding:12px'
  ].join(';');

  const panel = document.createElement('div');
  panel.style.cssText = 'width:min(100%,320px);background:#121f1b;border:1px solid #2f4a40;border-radius:12px;padding:12px;';

  const blockTag = 'd' + 'iv';
  const titleEl = document.createElement(blockTag);
  titleEl.setAttribute('data-role', 'confirm-title');
  titleEl.style.cssText = 'display:block;font-size:13px;font-weight:700;color:#4dff8f;margin-bottom:6px;';
  titleEl.textContent = 'Подтверждение действия';

  const messageEl = document.createElement(blockTag);
  messageEl.setAttribute('data-role', 'confirm-message');
  messageEl.style.cssText = 'display:block;font-size:12px;color:#c7e0d2;line-height:1.4;margin-bottom:10px;white-space:pre-line;';
  messageEl.textContent = 'Опишите действие.';

  const actionsRow = document.createElement(blockTag);
  actionsRow.style.cssText = 'display:flex;gap:8px;';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.setAttribute('data-role', 'confirm-cancel');
  cancelBtn.style.cssText = 'flex:1;background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;cursor:pointer;';
  cancelBtn.textContent = 'Отмена';

  const acceptBtn = document.createElement('button');
  acceptBtn.type = 'button';
  acceptBtn.setAttribute('data-role', 'confirm-accept');
  acceptBtn.style.cssText = 'flex:1;background:#4dff8f;border:1px solid #4dff8f;border-radius:9px;padding:8px;color:#052012;font-size:12px;font-weight:700;cursor:pointer;';
  acceptBtn.textContent = 'Подтвердить';

  actionsRow.appendChild(cancelBtn);
  actionsRow.appendChild(acceptBtn);
  panel.appendChild(titleEl);
  panel.appendChild(messageEl);
  panel.appendChild(actionsRow);
  overlay.appendChild(panel);

  let pendingConfirm = null;

  const hide = () => {
    overlay.hidden = true;
    pendingConfirm = null;
  };

  const handleCancel = () => {
    if (typeof onCancel === 'function') {
      onCancel(pendingConfirm);
    }
    hide();
  };

  const handleConfirm = () => {
    if (typeof onConfirm === 'function') {
      onConfirm(pendingConfirm);
    }
    hide();
  };

  cancelBtn.addEventListener('click', handleCancel);
  acceptBtn.addEventListener('click', handleConfirm);

  root.style.position = 'relative';
  root.appendChild(overlay);

  return {
    show({ title, message, confirmLabel = 'Подтвердить', cancelLabel = 'Отмена', meta = null } = {}) {
      titleEl.textContent = title || 'Подтверждение действия';
      messageEl.textContent = message || 'Подтвердите выполнение действия.';
      acceptBtn.textContent = confirmLabel;
      cancelBtn.textContent = cancelLabel;
      pendingConfirm = meta;
      overlay.hidden = false;
    },
    hide,
    destroy() {
      cancelBtn.removeEventListener('click', handleCancel);
      acceptBtn.removeEventListener('click', handleConfirm);
      if (overlay.parentNode === root) {
        root.removeChild(overlay);
      }
    }
  };
};
