import {
  FBINSPECTOR_INSTANCE_KEY,
  FBINSPECTOR_ROOT_ID,
  FBINSPECTOR_STYLE_ID
} from './core/config.js';
import { authService } from './core/auth.js';
import { fbApi } from './core/api.js';
import { logger } from './core/logger.js';
import { storage } from './core/storage.js';
import { safeRemoveNode } from './core/utils.js';
import { baseStyles } from './ui/styles.js';
import { createShell } from './ui/shell.js';
import { accountsModule } from './modules/accounts.js';
import { businessesModule } from './modules/businesses.js';
import { pagesModule } from './modules/pages.js';
import { billingModule } from './modules/billing.js';
import { adsModule } from './modules/ads.js';
import { diagnosticsModule } from './modules/diagnostics.js';
import { actionsRegistry } from './core/actions/registry.js';
import { actionPipeline } from './core/actions/pipeline.js';
import { createActionExecutors, runActionExecutor } from './core/actions/executors.js';
import { summarizePolicy } from './core/actions/policy.js';
import { buildPhase3Policy, STARTUP_READONLY_ACTION_IDS } from './core/actions/phase3-config.js';
import { formatActionPreviewMessage } from './core/actions/preview-format.js';

const phase2Modules = [
  accountsModule,
  businessesModule,
  pagesModule,
  billingModule,
  adsModule,
  diagnosticsModule
];

const STORAGE_KEYS = {
  selectedTab: 'selected_tab',
  selectedContext: 'selected_context',
  actionsEnabled: 'actions_enabled',
  mutatingActionsEnabled: 'mutating_actions_enabled'
};

const buildRuntimePolicy = (shell) => buildPhase3Policy({
  phase3ActionsEnabled: shell.isActionsEnabled(),
  phase3MutatingActionsEnabled: shell.isMutatingActionsEnabled()
});

const mountStyles = () => {
  const style = document.createElement('style');
  style.id = FBINSPECTOR_STYLE_ID;
  style.textContent = baseStyles;
  document.head.appendChild(style);
  return style;
};

const mountRoot = () => {
  const root = document.createElement('div');
  root.id = FBINSPECTOR_ROOT_ID;
  document.body.appendChild(root);
  return root;
};

const buildActionResult = ({ mode = 'read_only', rows = [], warnings = [], message = '', startedAt = 0 }) => ({
  mode,
  rows: Array.isArray(rows) ? rows : [],
  loadedItems: Array.isArray(rows) ? rows.length : 0,
  durationMs: startedAt ? Math.max(0, Date.now() - startedAt) : 0,
  warnings,
  message
});

const applyPipelineResult = (shell, result, moduleId = 'default') => {
  shell.hideActionConfirm();
  const viewContext = shell.getContext();

  if (!result.ok) {
    shell.appendLog(logger.warning(`Action pipeline: ${result.reason}`));
    shell.setActionState(`Controlled Actions: ${result.reason}`, 'warning');

    if (result.reasonCode !== 'CONFIRMATION_REQUIRED') {
      shell.renderRows([], { moduleId, context: viewContext });
    }
    return false;
  }

  const payload = result.result || {};
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  const count = payload.loadedItems ?? rows.length;
  const stateMessage = payload.message || `Загружено записей: ${count}`;

  shell.renderRows(rows, { moduleId, context: viewContext });
  shell.appendLog(logger.info(`Action pipeline duration: ${result.durationMs}ms`));
  shell.appendLog(logger.success(payload.message || 'Pipeline завершён успешно.'));

  if (!rows.length) {
    shell.appendLog(logger.warning('Данные не найдены, API вернул пустой список без ошибки'));
    shell.setActionState(`Controlled Actions: ${stateMessage} (пусто)`, 'warning');
  } else {
    shell.setActionState(`Controlled Actions: ${stateMessage} (${count})`, 'info');
  }

  if (Array.isArray(payload.warnings) && payload.warnings.length) {
    payload.warnings.forEach((warning) => {
      shell.appendLog(logger.warning(warning));
    });
  }

  return true;
};

const selectStartupActionId = (context = {}, enabledActions = []) => {
  const startupActions = enabledActions.filter((action) => (
    STARTUP_READONLY_ACTION_IDS.includes(action.id) && !action.mutating
  ));

  if (!startupActions.length) {
    return null;
  }

  if (context.selectedAdAccountId && startupActions.some((action) => action.id === 'billing.load_snapshot')) {
    return 'billing.load_snapshot';
  }

  if (startupActions.some((action) => action.id === 'accounts.load_snapshot')) {
    return 'accounts.load_snapshot';
  }

  return startupActions[0].id;
};

const getAllowedActionsForPolicy = (enabledActions = [], policy = {}) => {
  if (!policy.allowedActionIds?.length) {
    return [];
  }
  return enabledActions.filter((action) => policy.allowedActionIds.includes(action.id));
};

const getActionMetadata = (action) => ({
  id: action.id,
  module: action.module,
  enabled: action.enabled,
  requiresAdAccount: action.requiresAdAccount,
  mutating: action.mutating,
  destructive: action.destructive,
  riskLevel: action.riskLevel
});

const formatActionStateMessage = ({ policySummary, startupActionId, enabledActions }) => {
  if (!policySummary.phase3ActionsEnabled) {
    return {
      tone: 'warning',
      text: `Controlled Actions отключены (safe mode). Enabled в реестре: ${enabledActions.length}.`
    };
  }

  if (!startupActionId) {
    return {
      tone: 'warning',
      text: 'Controlled Actions включены, но нет доступного startup action (проверьте enabled/allowlist).'
    };
  }

  return {
    tone: 'info',
    text: `Controlled Actions готовы: startup action ${startupActionId}.`
  };
};

const createInstance = () => {
  const style = mountStyles();
  const root = mountRoot();
  const token = authService.getAccessToken();
  const initialAdAccountId = authService.getCurrentAdAccountId();
  const storedContext = storage.get(STORAGE_KEYS.selectedContext, {});
  const storedTab = storage.get(STORAGE_KEYS.selectedTab, null);
  const storedActionsEnabled = storage.get(STORAGE_KEYS.actionsEnabled, false);
  const storedMutatingActionsEnabled = storage.get(STORAGE_KEYS.mutatingActionsEnabled, false);

  const loadModule = async (shell, moduleId) => {
    const selectedModule = phase2Modules.find((item) => item.id === moduleId);
    if (!selectedModule) {
      shell.appendLog(logger.warning(`Модуль ${moduleId} не найден`));
      return;
    }

    if (!token) {
      shell.appendLog(logger.error('Токен доступа не найден. Запустите скрипт в Ads Manager.'));
      shell.renderRows([], { moduleId, context: shell.getContext() });
      return;
    }

    const context = shell.getContext();
    shell.appendLog(logger.info(`Загрузка вкладки: ${selectedModule.title}`));
    shell.appendLog(logger.info(`Контекст: adAccount=${context.selectedAdAccountId || 'не выбран'}, business=${context.selectedBusinessId || 'не выбран'}`));

    if (selectedModule.requiresAccountContext && !context.selectedAdAccountId) {
      shell.appendLog(logger.warning('Требуется выбрать ad account для загрузки этой вкладки.'));
      shell.renderRows([], { moduleId, context });
      return;
    }

    const logDebug = (message, meta = {}) => {
      shell.appendLog(logger.info(`${message}: ${JSON.stringify(meta)}`));
    };

    try {
      const rows = await selectedModule.load({ accessToken: token, context, logDebug });
      shell.renderRows(rows, { moduleId, context });
      if (!rows.length) {
        shell.appendLog(logger.warning('Данные не найдены, API вернул пустой список без ошибки'));
      } else {
        shell.appendLog(logger.success(`Загружено записей: ${rows.length}`));
      }
    } catch (error) {
      const normalized = fbApi.normalizeError(error);
      shell.appendLog(logger.error(`Ошибка загрузки ${selectedModule.title}: ${normalized.message}`));
      shell.appendLog(logger.error(`Объект ошибки: ${JSON.stringify(normalized.raw || error)}`));
      shell.renderRows([], { moduleId, context });
    }
  };

  const runControlledAction = async (shell, actionId, phase3Policy, { confirmed = false } = {}) => {
    const actionMeta = actionsRegistry.getById(actionId);
    if (!token) {
      shell.appendLog(logger.error('Токен доступа не найден. Запустите скрипт в Ads Manager.'));
      shell.renderRows([], { moduleId: actionMeta?.module || 'default', context: shell.getContext() });
      return false;
    }

    const context = {
      ...shell.getContext(),
      actionInput: shell.getActionInput(actionId),
      confirmed: Boolean(confirmed)
    };
    shell.setActionRunnerState({ disabled: true, label: 'Обработка...' });

    try {
      const result = await actionPipeline.run({
        actionId,
        context,
        policy: phase3Policy,
        logger: (auditEntry) => shell.appendLog(logger.info(`Action audit: ${JSON.stringify(auditEntry)}`)),
        execute: async (action, actionContext, { dryRun = false } = {}) => {
          const logDebug = (message, meta = {}) => {
            shell.appendLog(logger.info(`${message}: ${JSON.stringify(meta)}`));
          };
          const startedAt = Date.now();
          const actionExecutors = createActionExecutors({
            modules: {
              accountsModule,
              billingModule,
              businessesModule,
              pagesModule,
              adsModule,
              diagnosticsModule
            },
            accessToken: token,
            context: actionContext,
            logDebug
          });
          const execution = await runActionExecutor({
            actionId: action.id,
            executors: actionExecutors,
            action,
            context: actionContext,
            dryRun
          });
          if (execution.ok) {
            return buildActionResult({
              mode: dryRun ? 'dry_run' : 'mutating',
              rows: execution.rows,
              warnings: execution.warnings,
              message: execution.message || `${action.title || action.id} выполнен.`,
              startedAt,
              preview: execution.preview
            });
          }
          return buildActionResult({
            mode: 'dry_run',
            rows: execution.rows,
            warnings: execution.warnings,
            message: 'Execution handler не найден.',
            startedAt
          });
        }
      });

      if (!result.ok && result.reasonCode === 'CONFIRMATION_REQUIRED') {
        const previewPayload = result.preview?.preview || result.preview;
        shell.appendLog(logger.info(`Action preview: ${JSON.stringify(previewPayload)}`));
        if (previewPayload) {
          shell.renderRows([previewPayload], { moduleId: actionMeta?.module, context });
        }
        shell.showActionConfirm({
          title: 'Подтвердите изменение',
          message: formatActionPreviewMessage(actionId, previewPayload),
          confirmLabel: 'Подтвердить и выполнить',
          cancelLabel: 'Отмена',
          onConfirm: () => runControlledAction(shell, actionId, phase3Policy, { confirmed: true }),
          onCancel: () => shell.appendLog(logger.warning('Mutating action отменено оператором.'))
        });
        shell.setActionState('Controlled Actions: ожидает подтверждения (preview готов).', 'warning');
        return false;
      }

      return applyPipelineResult(shell, result, actionMeta?.module);
    } finally {
      shell.setActionRunnerState({ disabled: false, label: 'Запустить' });
    }
  };

  const executeAllControlledActions = async (shell, actionIds = []) => {
    if (!actionIds.length) {
      shell.appendLog(logger.warning('Нет доступных действий для batch запуска.'));
      return;
    }

    shell.appendLog(logger.info(`Batch запуск safe actions: ${actionIds.length}`));
    for (const actionId of actionIds) {
      shell.appendLog(logger.info(`Batch action start: ${actionId}`));
      await runControlledAction(shell, actionId, buildRuntimePolicy(shell));
    }
    shell.appendLog(logger.success('Batch запуск safe actions завершён.'));
  };

  let refreshActionOptions = () => {};

  const shell = createShell({
    root,
    tabs: phase2Modules,
    initialContext: {
      selectedAdAccountId: storedContext?.selectedAdAccountId || '',
      selectedBusinessId: storedContext?.selectedBusinessId || ''
    },
    initialTabId: storedTab,
    onPolicyChange: () => refreshActionOptions(),
    onContextChange: (nextContext) => {
      storage.set(STORAGE_KEYS.selectedContext, {
        selectedAdAccountId: nextContext.selectedAdAccountId,
        selectedBusinessId: nextContext.selectedBusinessId
      });
      if (typeof nextContext.phase3ActionsEnabled === 'boolean') {
        storage.set(STORAGE_KEYS.actionsEnabled, nextContext.phase3ActionsEnabled);
      }
      if (typeof nextContext.phase3MutatingActionsEnabled === 'boolean') {
        storage.set(STORAGE_KEYS.mutatingActionsEnabled, nextContext.phase3MutatingActionsEnabled);
      }
    },
    onSelect: (moduleId) => {
      storage.set(STORAGE_KEYS.selectedTab, moduleId);
      loadModule(shell, moduleId);
    }
  });

  shell.appendLog(logger.info('Shell смонтирован'));
  if (!storedContext?.selectedAdAccountId && initialAdAccountId) {
    shell.appendLog(logger.info('Автоподстановка ad account отключена: выберите аккаунт вручную при необходимости.'));
  }
  shell.setActionsEnabled(Boolean(storedActionsEnabled));
  shell.setMutatingActionsEnabled(Boolean(storedMutatingActionsEnabled));
  shell.syncActionInputPanel();

  const phase3Policy = buildRuntimePolicy(shell);
  const registeredActions = actionsRegistry.list();
  const enabledActions = actionsRegistry.listEnabled();
  const readonlyEnabledActions = actionsRegistry.listReadonlyEnabled();
  const summaryByModule = actionsRegistry.summarizeEnabledByModule();
  const summaryByRisk = actionsRegistry.summarizeEnabledByRisk();
  shell.appendLog(logger.info(`Phase 3 foundation: зарегистрировано действий ${registeredActions.length}`));
  shell.appendLog(logger.info(`Phase 3 foundation: enabled действий ${enabledActions.length}`));
  shell.appendLog(logger.info(`Phase 3 foundation: read-only enabled действий ${readonlyEnabledActions.length}`));
  shell.appendLog(logger.info(`Phase 3 foundation: mutating enabled действий ${actionsRegistry.listMutatingEnabled().length}`));
  shell.appendLog(logger.info(`Phase 3 foundation: summary by module ${JSON.stringify(summaryByModule)}`));
  shell.appendLog(logger.info(`Phase 3 foundation: summary by risk ${JSON.stringify(summaryByRisk)}`));
  shell.appendLog(logger.info(`Phase 3 foundation: policy summary ${JSON.stringify(summarizePolicy(phase3Policy))}`));
  shell.appendLog(logger.info(`Phase 3 foundation: action catalog ${JSON.stringify(enabledActions.map(getActionMetadata))}`));
  const startupContext = shell.getContext();
  const allowedActions = getAllowedActionsForPolicy(enabledActions, phase3Policy);
  const startupActionId = selectStartupActionId(startupContext, allowedActions);
  const policySummary = summarizePolicy(phase3Policy);
  const actionState = formatActionStateMessage({ policySummary, startupActionId, enabledActions });
  shell.setActionState(actionState.text, actionState.tone);

  refreshActionOptions = () => {
    const runtimePolicy = buildRuntimePolicy(shell);
    const allowed = getAllowedActionsForPolicy(enabledActions, runtimePolicy);
    shell.setActionOptions(allowed.map((item) => ({ id: item.id, title: item.title })));
    shell.syncActionInputPanel();
  };

  refreshActionOptions();
  shell.setActionRunner(() => {
    const selectedActionId = shell.getSelectedActionId();
    if (!selectedActionId) {
      shell.appendLog(logger.warning('Не выбрано действие для запуска.'));
      return;
    }
    runControlledAction(shell, selectedActionId, buildRuntimePolicy(shell));
  });

  shell.setRunAllActionsRunner(() => {
    const runtimePolicy = buildRuntimePolicy(shell);
    const batchActionIds = getAllowedActionsForPolicy(enabledActions, runtimePolicy)
      .filter((item) => !item.destructive && !item.mutating)
      .map((item) => item.id);
    executeAllControlledActions(shell, batchActionIds);
  });

  const initialTabId = shell.initialTabId || phase2Modules[0].id;

  const bootstrap = async () => {
    let skipInitialTabLoad = false;

    if (!phase3Policy.phase3ActionsEnabled) {
      shell.appendLog(logger.warning('Controlled actions отключены по умолчанию. Для запуска включите policy flag phase3ActionsEnabled.'));
    } else if (startupActionId) {
      skipInitialTabLoad = await runControlledAction(shell, startupActionId, phase3Policy);
    } else {
      shell.appendLog(logger.warning('Нет доступных enabled controlled actions для startup pipeline.'));
      shell.setActionState('Controlled Actions: нет доступных startup action.', 'warning');
    }

    if (!skipInitialTabLoad) {
      await loadModule(shell, initialTabId);
    }
  };

  bootstrap();

  return {
    destroy() {
      shell.appendLog(logger.warning('Destroy вызван, выполняю cleanup'));
      shell.destroy();
      safeRemoveNode(root);
      safeRemoveNode(style);
      if (window[FBINSPECTOR_INSTANCE_KEY] === this) {
        delete window[FBINSPECTOR_INSTANCE_KEY];
      }
    }
  };
};

const launch = () => {
  const existing = window[FBINSPECTOR_INSTANCE_KEY];
  if (existing && typeof existing.destroy === 'function') {
    existing.destroy();
  }

  const instance = createInstance();
  window[FBINSPECTOR_INSTANCE_KEY] = instance;
  return instance;
};

launch();
