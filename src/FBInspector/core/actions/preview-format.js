export const formatActionPreviewMessage = (actionId, preview) => {
  if (!preview) {
    return 'Подтвердите выполнение действия.';
  }

  if (actionId === 'accounts.rename') {
    if (!preview.willChange) {
      return `Название уже совпадает: «${preview.currentName}». Подтверждение не отправит запрос.`;
    }

    return [
      'Будет выполнено переименование ad account:',
      `ID: ${preview.accountId}`,
      `Текущее: «${preview.currentName}»`,
      `Новое: «${preview.newName}»`
    ].join('\n');
  }

  return JSON.stringify(preview, null, 2);
};
