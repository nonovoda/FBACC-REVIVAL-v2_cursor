import { createTabs } from './tabs.js';
import { createTable } from './table.js';
import { createConfirmDialog } from './confirm-dialog.js';
import { logger } from '../core/logger.js';
import { getActionInputSchema } from '../core/actions/action-inputs.js';

export const createShell = ({
  root,
  tabs,
  onSelect,
  initialContext = {},
  initialTabId,
  onContextChange,
  onPolicyChange
}) => {
  const container = document.createElement('div');
  container.innerHTML = `
    <\u0064iv data-role="panel" style="background:#0f1715;border:1px solid #2b433a;border-radius:14px;padding:14px;min-width:320px;max-width:min(720px,calc(100vw - 24px));position:relative;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div>
          <div style="font-size:20px;font-weight:800;color:#4dff8f;line-height:1.05;">FBInspector</div>
          <\u0064iv style="font-size:11px;color:#99b3a6;">Read-only Inspector · поиск · фильтры · экспорт</\u0064iv>
        </div>
      </div>
      <div data-role="tabs"></div>
      <div data-role="action-state" style="margin-bottom:8px;background:#0b1210;border:1px solid #22372f;border-radius:10px;padding:8px;font-size:11px;color:#c7e0d2;">Controlled Actions: ожидание инициализации...</div>
      <div data-role="action-controls" style="display:flex;gap:8px;margin-bottom:8px;align-items:end;">
        <label style="display:flex;flex-direction:column;gap:4px;flex:1;font-size:11px;color:#c7e0d2;">
          Действие
          <select data-role="action-select" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;"></select>
        </label>
        <button data-role="run-action-btn" type="button" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px 10px;color:#e8fff0;font-size:12px;cursor:pointer;">Запустить</button>
        <button data-role="run-all-actions-btn" type="button" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px 10px;color:#e8fff0;font-size:12px;cursor:pointer;">Запустить все</button>
      </div>
      <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#c7e0d2;margin-bottom:6px;">
        <input data-role="actions-enabled-toggle" type="checkbox" />
        Включить controlled actions (read-only)
      </label>
      <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#c7e0d2;margin-bottom:8px;">
        <input data-role="mutating-actions-enabled-toggle" type="checkbox" />
        Включить mutating actions (preview + подтверждение)
      </label>
      <div data-role="action-input-panel" hidden style="margin-bottom:8px;">
        <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
          <span data-role="action-input-label-text">Параметры действия</span>
          <input data-role="action-input-field" placeholder="Введите значение" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;" />
        </label>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
          ID рекламного аккаунта
          <input data-role="ad-account-input" placeholder="например, 123456789" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;" />
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
          ID бизнеса
          <input data-role="business-input" placeholder="необязательно" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;" />
        </label>
      </div>
      <button data-role="clear-context-btn" type="button" style="margin-bottom:8px;background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px 10px;color:#e8fff0;font-size:12px;cursor:pointer;">Сбросить контекст</button>
      <div data-role="table"></div>
      <div style="margin-top:10px;font-size:12px;color:#c7e0d2;">Лог инициализации</div>
      <pre data-role="log" style="margin-top:6px;background:#0b1210;border:1px solid #22372f;border-radius:10px;padding:8px;min-height:100px;max-height:180px;overflow:auto;font-size:12px;color:#e8fff0;"></pre>
    </div>
  `;

  root.appendChild(container);
  const logEl = container.querySelector('[data-role="log"]');
  const adAccountInput = container.querySelector('[data-role="ad-account-input"]');
  const businessInput = container.querySelector('[data-role="business-input"]');
  const actionStateEl = container.querySelector('[data-role="action-state"]');
  const actionSelectEl = container.querySelector('[data-role="action-select"]');
  const runActionBtnEl = container.querySelector('[data-role="run-action-btn"]');
  const runAllActionBtnEl = container.querySelector('[data-role="run-all-actions-btn"]');
  const actionsEnabledToggleEl = container.querySelector('[data-role="actions-enabled-toggle"]');
  const mutatingActionsToggleEl = container.querySelector('[data-role="mutating-actions-enabled-toggle"]');
  const actionInputPanelEl = container.querySelector('[data-role="action-input-panel"]');
  const actionInputLabelTextEl = container.querySelector('[data-role="action-input-label-text"]');
  const actionInputFieldEl = container.querySelector('[data-role="action-input-field"]');
  const clearContextBtnEl = container.querySelector('[data-role="clear-context-btn"]');
  const tabsRoot = container.querySelector('[data-role="tabs"]');
  const tableRoot = container.querySelector('[data-role="table"]');
  const panelEl = container.querySelector('[data-role="panel"]');

  const confirmDialog = createConfirmDialog({
    root: panelEl,
    onConfirm: (meta) => {
      if (typeof meta?.onConfirm === 'function') {
        meta.onConfirm();
      }
    },
    onCancel: (meta) => {
      if (typeof meta?.onCancel === 'function') {
        meta.onCancel();
      }
    }
  });

  const appendLogEntry = (level, message) => {
    const levelMap = {
      info: logger.info,
      success: logger.success,
      warning: logger.warning,
      error: logger.error
    };
    const entry = (levelMap[level] || logger.info)(message);
    const line = `[${entry.ts}] [${entry.level}] ${entry.message}`;
    logEl.textContent += `${line}\n`;
    logEl.scrollTop = logEl.scrollHeight;
  };

  const tabsUi = createTabs({ root: tabsRoot, tabs, onSelect, initialActiveTabId: initialTabId });
  const tableUi = createTable({ root: tableRoot, onLog: appendLogEntry });
  adAccountInput.value = initialContext.selectedAdAccountId || '';
  businessInput.value = initialContext.selectedBusinessId || '';

  const emitContext = () => {
    if (typeof onContextChange === 'function') {
      onContextChange({
        selectedAdAccountId: adAccountInput.value.trim(),
        selectedBusinessId: businessInput.value.trim()
      });
    }
  };

  adAccountInput.addEventListener('change', emitContext);
  businessInput.addEventListener('change', emitContext);

  const emitPolicyToggles = () => {
    if (typeof onContextChange === 'function') {
      onContextChange({
        selectedAdAccountId: adAccountInput.value.trim(),
        selectedBusinessId: businessInput.value.trim(),
        phase3ActionsEnabled: Boolean(actionsEnabledToggleEl.checked),
        phase3MutatingActionsEnabled: Boolean(mutatingActionsToggleEl.checked)
      });
    }
    if (typeof onPolicyChange === 'function') {
      onPolicyChange();
    }
  };

  const syncActionInputPanel = () => {
    const actionId = actionSelectEl.value;
    const schema = getActionInputSchema(actionId);
    if (!schema || !schema.fields?.length) {
      actionInputPanelEl.hidden = true;
      actionInputFieldEl.value = '';
      return;
    }

    const field = schema.fields[0];
    actionInputPanelEl.hidden = false;
    actionInputLabelTextEl.textContent = field.label;
    actionInputFieldEl.placeholder = field.placeholder || '';
  };

  actionsEnabledToggleEl.addEventListener('change', emitPolicyToggles);
  mutatingActionsToggleEl.addEventListener('change', emitPolicyToggles);
  actionSelectEl.addEventListener('change', syncActionInputPanel);

  const clearContext = () => {
    adAccountInput.value = '';
    businessInput.value = '';
    emitContext();
  };

  clearContextBtnEl.addEventListener('click', clearContext);

  return {
    appendLog(entry) {
      const line = `[${entry.ts}] [${entry.level}] ${entry.message}`;
      logEl.textContent += `${line}\n`;
      logEl.scrollTop = logEl.scrollHeight;
    },
    renderRows(rows, { moduleId = 'default', context } = {}) {
      tableUi.setData(rows, moduleId, context || {
        selectedAdAccountId: adAccountInput.value.trim(),
        selectedBusinessId: businessInput.value.trim()
      });
    },
    getContext() {
      return {
        selectedAdAccountId: adAccountInput.value.trim(),
        selectedBusinessId: businessInput.value.trim()
      };
    },
    setActionState(text, tone = 'info') {
      actionStateEl.textContent = text;
      actionStateEl.style.color = tone === 'warning' ? '#ffd27d' : tone === 'error' ? '#ff8f8f' : '#c7e0d2';
      actionStateEl.style.borderColor = tone === 'warning' ? '#5a4620' : tone === 'error' ? '#5a2020' : '#22372f';
    },
    setActionOptions(options = []) {
      actionSelectEl.innerHTML = '';
      options.forEach((option) => {
        const item = document.createElement('option');
        item.value = option.id;
        item.textContent = option.title;
        actionSelectEl.appendChild(item);
      });
      if (!options.length) {
        const empty = document.createElement('option');
        empty.value = '';
        empty.textContent = 'Нет доступных действий';
        actionSelectEl.appendChild(empty);
      }
      syncActionInputPanel();
    },
    getSelectedActionId() {
      return actionSelectEl.value;
    },
    setActionRunner(handler) {
      runActionBtnEl.onclick = () => {
        if (typeof handler === 'function') {
          handler();
        }
      };
    },
    setRunAllActionsRunner(handler) {
      runAllActionBtnEl.onclick = () => {
        if (typeof handler === 'function') {
          handler();
        }
      };
    },
    setActionRunnerState({ disabled = false, label = 'Запустить' } = {}) {
      runActionBtnEl.disabled = disabled || !actionsEnabledToggleEl.checked;
      runActionBtnEl.textContent = label;
      runActionBtnEl.style.opacity = disabled ? '0.7' : '1';
      runActionBtnEl.style.cursor = disabled ? 'not-allowed' : 'pointer';
      runAllActionBtnEl.disabled = disabled || !actionsEnabledToggleEl.checked;
      runAllActionBtnEl.textContent = disabled ? 'Обработка...' : 'Запустить все';
      runAllActionBtnEl.style.opacity = disabled ? '0.7' : '1';
      runAllActionBtnEl.style.cursor = disabled ? 'not-allowed' : 'pointer';
    },
    setActionsEnabled(value) {
      actionsEnabledToggleEl.checked = Boolean(value);
      runActionBtnEl.disabled = !actionsEnabledToggleEl.checked;
      runAllActionBtnEl.disabled = !actionsEnabledToggleEl.checked;
    },
    isActionsEnabled() {
      return Boolean(actionsEnabledToggleEl.checked);
    },
    isMutatingActionsEnabled() {
      return Boolean(mutatingActionsToggleEl.checked);
    },
    setMutatingActionsEnabled(value) {
      mutatingActionsToggleEl.checked = Boolean(value);
    },
    getActionInput(actionId = actionSelectEl.value) {
      const schema = getActionInputSchema(actionId);
      if (!schema?.fields?.length) {
        return {};
      }
      const field = schema.fields[0];
      return {
        [field.key]: actionInputFieldEl.value.trim()
      };
    },
    syncActionInputPanel,
    showActionConfirm({ title, message, confirmLabel, cancelLabel, onConfirm, onCancel } = {}) {
      confirmDialog.show({
        title,
        message,
        confirmLabel,
        cancelLabel,
        meta: { onConfirm, onCancel }
      });
    },
    hideActionConfirm() {
      confirmDialog.hide();
    },
    destroy() {
      adAccountInput.removeEventListener('change', emitContext);
      businessInput.removeEventListener('change', emitContext);
      actionsEnabledToggleEl.removeEventListener('change', emitPolicyToggles);
      mutatingActionsToggleEl.removeEventListener('change', emitPolicyToggles);
      actionSelectEl.removeEventListener('change', syncActionInputPanel);
      clearContextBtnEl.removeEventListener('click', clearContext);
      confirmDialog.destroy();
      tabsUi.destroy();
      tableUi.destroy();
      if (container.parentNode === root) {
        root.removeChild(container);
      }
    },
    initialTabId: tabsUi.initialTabId
  };
};
