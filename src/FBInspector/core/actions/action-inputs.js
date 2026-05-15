export const MUTATING_ACTION_INPUTS = {
  'accounts.rename': {
    fields: [
      {
        key: 'newName',
        label: 'Новое название ad account',
        placeholder: 'Введите новое название',
        required: true
      }
    ]
  }
};

export const getActionInputSchema = (actionId) => MUTATING_ACTION_INPUTS[actionId] || null;

export const validateActionInput = (actionId, actionInput = {}) => {
  const schema = getActionInputSchema(actionId);
  if (!schema) {
    return { ok: true, value: actionInput };
  }

  const value = { ...actionInput };
  const missing = schema.fields
    .filter((field) => field.required)
    .filter((field) => !String(value[field.key] ?? '').trim())
    .map((field) => field.label);

  if (missing.length) {
    return {
      ok: false,
      reason: `Заполните обязательные поля: ${missing.join(', ')}.`
    };
  }

  if (actionId === 'accounts.rename') {
    value.newName = String(value.newName).trim();
    if (value.newName.length < 2) {
      return { ok: false, reason: 'Название должно содержать минимум 2 символа.' };
    }
  }

  return { ok: true, value };
};
