export const SAFE_READONLY_ACTION_IDS = [
  'accounts.load_snapshot',
  'billing.load_snapshot',
  'businesses.load_snapshot',
  'pages.load_snapshot',
  'diagnostics.load_snapshot',
  'ads.load_snapshot'
];

export const MUTATING_ACTION_IDS = [
  'accounts.rename'
];

export const STARTUP_READONLY_ACTION_IDS = [
  'accounts.load_snapshot',
  'billing.load_snapshot'
];

export const buildPhase3Policy = ({
  phase3ActionsEnabled = false,
  phase3MutatingActionsEnabled = false
} = {}) => {
  const allowedActionIds = phase3ActionsEnabled
    ? [...SAFE_READONLY_ACTION_IDS]
    : [];

  if (phase3ActionsEnabled && phase3MutatingActionsEnabled) {
    allowedActionIds.push(...MUTATING_ACTION_IDS);
  }

  return {
    phase3ActionsEnabled: Boolean(phase3ActionsEnabled),
    allowMutatingActions: Boolean(phase3MutatingActionsEnabled),
    allowHighRiskActions: false,
    allowedActionIds
  };
};
