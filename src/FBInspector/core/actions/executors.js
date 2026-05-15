export const createActionExecutors = ({ modules, accessToken, context, logDebug }) => {
  const {
    accountsModule,
    billingModule,
    businessesModule,
    pagesModule,
    adsModule,
    diagnosticsModule
  } = modules;

  return {
    'accounts.load_snapshot': async () => accountsModule.load({ accessToken }),
    'accounts.rename': async (_action, actionContext, { dryRun = false } = {}) => {
      const input = actionContext.actionInput || {};
      if (dryRun) {
        const preview = await accountsModule.previewRename({
          accessToken,
          context: actionContext,
          actionInput: input
        });
        return {
          ok: true,
          preview,
          rows: [preview],
          message: 'Preview переименования подготовлен.'
        };
      }

      const preview = await accountsModule.previewRename({
        accessToken,
        context: actionContext,
        actionInput: input
      });

      if (!preview.willChange) {
        return {
          ok: true,
          rows: [preview],
          warnings: ['Название совпадает с текущим, запрос к API не отправлялся.'],
          message: 'Изменений нет: название уже совпадает.'
        };
      }

      const result = await accountsModule.renameAccount({
        accessToken,
        context: actionContext,
        actionInput: { ...input, previousName: preview.currentName }
      });

      return {
        ok: true,
        rows: [result],
        message: `Ad account переименован: «${preview.currentName}» → «${result.name}».`
      };
    },
    'billing.load_snapshot': async () => billingModule.load({ accessToken, context, logDebug }),
    'businesses.load_snapshot': async () => businessesModule.load({ accessToken }),
    'pages.load_snapshot': async () => pagesModule.load({ accessToken }),
    'ads.load_snapshot': async () => adsModule.load({ accessToken, context, logDebug }),
    'diagnostics.load_snapshot': async () => diagnosticsModule.load({ accessToken })
  };
};

export const runActionExecutor = async ({
  actionId,
  executors = {},
  action = null,
  context = {},
  dryRun = false
} = {}) => {
  const executeHandler = executors[actionId];
  if (typeof executeHandler !== 'function') {
    return {
      ok: false,
      rows: [],
      warnings: ['Для действия отсутствует execution handler.']
    };
  }

  const result = await executeHandler(action, context, { dryRun });

  if (result && typeof result === 'object' && 'ok' in result) {
    return result;
  }

  const rows = Array.isArray(result) ? result : [];
  return {
    ok: true,
    rows
  };
};
