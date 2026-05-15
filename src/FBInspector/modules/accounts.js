import { fbApi } from '../core/api.js';

const toActPath = (adAccountId) => {
  const raw = String(adAccountId || '').trim().replace(/^act_/i, '');
  if (!raw) {
    throw { code: 'AD_ACCOUNT_REQUIRED', message: 'Укажите ID рекламного аккаунта в контексте.' };
  }
  return `act_${raw}`;
};

export const accountsModule = {
  id: 'accounts',
  title: 'Аккаунты',

  async load({ accessToken }) {
    const data = await fbApi.get('me/adaccounts', {
      fields: 'id,name,account_status,currency,timezone_name,business',
      limit: 50
    }, { accessToken, retries: 1 });
    return data.data || [];
  },

  async previewRename({ accessToken, context = {}, actionInput = {} }) {
    const actPath = toActPath(context.selectedAdAccountId);
    const newName = String(actionInput.newName || '').trim();
    const current = await fbApi.get(actPath, { fields: 'id,name' }, { accessToken, retries: 1 });

    return {
      accountId: current.id,
      currentName: current.name || '—',
      newName,
      willChange: String(current.name || '') !== newName,
      endpoint: actPath,
      mode: 'dry_run'
    };
  },

  async renameAccount({ accessToken, context = {}, actionInput = {} }) {
    const actPath = toActPath(context.selectedAdAccountId);
    const newName = String(actionInput.newName || '').trim();
    const updated = await fbApi.post(actPath, { name: newName }, { accessToken, retries: 1 });

    return {
      id: updated.id || actPath,
      name: updated.name || newName,
      previousName: actionInput.previousName || null,
      mode: 'mutating'
    };
  }
};
