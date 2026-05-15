import { actionsRegistry } from './registry.js';
import { actionPolicy, requiresExplicitConfirmation } from './policy.js';
import { actionAudit } from './audit.js';
import { validateActionInput } from './action-inputs.js';

const needsConfirmation = (action, context = {}) => {
  if (!requiresExplicitConfirmation(action)) {
    return false;
  }
  return !context.confirmed;
};

export const actionPipeline = {
  async run({ actionId, context = {}, policy, logger, execute }) {
    const startedAt = Date.now();
    const action = actionsRegistry.getById(actionId);

    logger(actionAudit.createEntry({
      stage: 'resolve',
      actionId,
      status: action ? 'ok' : 'error',
      context,
      details: { found: Boolean(action) }
    }));

    const decision = actionPolicy.evaluate(action, context, policy);
    logger(actionAudit.createEntry({
      stage: 'policy',
      actionId,
      status: decision.allowed ? 'ok' : 'blocked',
      context,
      details: decision
    }));

    if (!decision.allowed) {
      return {
        ok: false,
        stage: 'policy',
        reasonCode: decision.reasonCode,
        reason: decision.reason
      };
    }

    const precheck = {
      enabled: Boolean(action?.enabled),
      reason: action?.enabled ? 'Action помечен как enabled.' : 'Action отключён в registry.'
    };
    logger(actionAudit.createEntry({
      stage: 'precheck',
      actionId,
      status: precheck.enabled ? 'ok' : 'blocked',
      context,
      details: precheck
    }));

    if (!precheck.enabled) {
      return {
        ok: false,
        stage: 'precheck',
        reasonCode: 'ACTION_DISABLED',
        reason: 'Действие отключено в registry.'
      };
    }

    const inputValidation = validateActionInput(actionId, context.actionInput || {});
    logger(actionAudit.createEntry({
      stage: 'input',
      actionId,
      status: inputValidation.ok ? 'ok' : 'blocked',
      context,
      details: inputValidation
    }));

    if (!inputValidation.ok) {
      return {
        ok: false,
        stage: 'input',
        reasonCode: 'INVALID_ACTION_INPUT',
        reason: inputValidation.reason
      };
    }

    const normalizedContext = {
      ...context,
      actionInput: inputValidation.value
    };

    const shouldDryRun = Boolean(action?.supportsDryRun || action?.mutating) && needsConfirmation(action, normalizedContext);
    let dryRunResult = null;

    if (shouldDryRun) {
      try {
        if (typeof execute === 'function') {
          dryRunResult = await execute(action, normalizedContext, { dryRun: true });
        } else {
          dryRunResult = {
            mode: 'dry_run',
            message: 'Preview недоступен: execution handler не передан.'
          };
        }
      } catch (error) {
        logger(actionAudit.createEntry({
          stage: 'dry_run',
          actionId,
          status: 'error',
          context: normalizedContext,
          details: {
            message: error?.message || 'Ошибка dry-run',
            raw: error
          }
        }));

        return {
          ok: false,
          stage: 'dry_run',
          reasonCode: 'DRY_RUN_ERROR',
          reason: error?.message || 'Ошибка предпросмотра действия'
        };
      }

      logger(actionAudit.createEntry({
        stage: 'dry_run',
        actionId,
        status: 'ok',
        context: normalizedContext,
        details: dryRunResult
      }));
    }

    const confirmRequired = needsConfirmation(action, normalizedContext);
    const confirmResult = {
      required: confirmRequired,
      confirmed: !confirmRequired,
      mode: confirmRequired ? 'manual_required' : (shouldDryRun ? 'auto_after_dry_run' : 'auto_confirm_read_only')
    };

    logger(actionAudit.createEntry({
      stage: 'confirm',
      actionId,
      status: confirmResult.confirmed ? 'ok' : 'blocked',
      context: normalizedContext,
      details: confirmResult
    }));

    if (!confirmResult.confirmed) {
      return {
        ok: false,
        stage: 'confirm',
        reasonCode: 'CONFIRMATION_REQUIRED',
        reason: 'Для этого действия требуется явное подтверждение после preview.',
        preview: dryRunResult?.preview || dryRunResult || null
      };
    }

    let executionResult = null;
    try {
      if (typeof execute === 'function') {
        executionResult = await execute(action, normalizedContext, { dryRun: false });
      } else {
        executionResult = {
          mode: 'dry_run',
          message: 'Execution handler не передан. Выполнен dry-run.'
        };
      }
    } catch (error) {
      logger(actionAudit.createEntry({
        stage: 'execution',
        actionId,
        status: 'error',
        context: normalizedContext,
        details: {
          message: error?.message || 'Ошибка execution handler',
          raw: error
        }
      }));

      return {
        ok: false,
        stage: 'execution',
        reasonCode: 'EXECUTION_ERROR',
        reason: error?.message || 'Ошибка выполнения действия'
      };
    }

    logger(actionAudit.createEntry({
      stage: 'execution',
      actionId,
      status: 'ok',
      context: normalizedContext,
      details: executionResult
    }));

    return {
      ok: true,
      stage: 'execution',
      message: executionResult?.message || 'Pipeline завершён успешно.',
      durationMs: Math.max(0, Date.now() - startedAt),
      result: executionResult
    };
  }
};
