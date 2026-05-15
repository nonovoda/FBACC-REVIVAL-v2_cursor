export const ACTION_RISK_LEVELS = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high'
};

const registry = [
  {
    id: 'accounts.load_snapshot',
    title: 'Загрузить snapshot аккаунтов',
    module: 'accounts',
    requiresAdAccount: false,
    mutating: false,
    destructive: false,
    supportsDryRun: false,
    enabled: true,
    riskLevel: ACTION_RISK_LEVELS.LOW
  },
  {
    id: 'accounts.rename',
    title: 'Переименовать ad account',
    module: 'accounts',
    requiresAdAccount: true,
    mutating: true,
    destructive: false,
    supportsDryRun: true,
    enabled: true,
    riskLevel: ACTION_RISK_LEVELS.MEDIUM
  },
  {
    id: 'ads.load_snapshot',
    title: 'Загрузить snapshot объявлений',
    module: 'ads',
    requiresAdAccount: true,
    mutating: false,
    destructive: false,
    supportsDryRun: false,
    enabled: true,
    riskLevel: ACTION_RISK_LEVELS.LOW
  },
  {
    id: 'ads.refresh_snapshot',
    title: 'Обновить snapshot объявлений',
    module: 'ads',
    requiresAdAccount: true,
    destructive: false,
    enabled: false,
    riskLevel: ACTION_RISK_LEVELS.LOW
  },
  {
    id: 'billing.refresh_snapshot',
    title: 'Обновить snapshot биллинга',
    module: 'billing',
    requiresAdAccount: true,
    destructive: false,
    enabled: false,
    riskLevel: ACTION_RISK_LEVELS.LOW
  },
  {
    id: 'billing.load_snapshot',
    title: 'Загрузить snapshot биллинга',
    module: 'billing',
    requiresAdAccount: true,
    destructive: false,
    enabled: true,
    riskLevel: ACTION_RISK_LEVELS.LOW
  },
  {
    id: 'businesses.load_snapshot',
    title: 'Загрузить snapshot бизнесов',
    module: 'businesses',
    requiresAdAccount: false,
    destructive: false,
    enabled: true,
    riskLevel: ACTION_RISK_LEVELS.LOW
  },
  {
    id: 'pages.load_snapshot',
    title: 'Загрузить snapshot страниц',
    module: 'pages',
    requiresAdAccount: false,
    destructive: false,
    enabled: true,
    riskLevel: ACTION_RISK_LEVELS.LOW
  },
  {
    id: 'diagnostics.load_snapshot',
    title: 'Загрузить snapshot диагностики',
    module: 'diagnostics',
    requiresAdAccount: false,
    destructive: false,
    enabled: true,
    riskLevel: ACTION_RISK_LEVELS.LOW
  }
];

export const actionsRegistry = {
  list() {
    return registry.map((action) => ({ ...action }));
  },
  listEnabled() {
    return registry.filter((action) => action.enabled).map((action) => ({ ...action }));
  },
  getById(actionId) {
    return registry.find((action) => action.id === actionId) ?? null;
  },
  listByModule(moduleId) {
    return registry.filter((action) => action.module === moduleId).map((action) => ({ ...action }));
  },
  summarizeEnabledByModule() {
    return registry.reduce((acc, action) => {
      const key = action.module || 'unknown';
      if (!acc[key]) {
        acc[key] = { total: 0, enabled: 0 };
      }
      acc[key].total += 1;
      if (action.enabled) {
        acc[key].enabled += 1;
      }
      return acc;
    }, {});
  },
  listReadonlyEnabled() {
    return registry
      .filter((action) => action.enabled && !action.destructive && !action.mutating)
      .map((action) => ({ ...action }));
  },
  listMutatingEnabled() {
    return registry
      .filter((action) => action.enabled && action.mutating)
      .map((action) => ({ ...action }));
  },
  summarizeEnabledByRisk() {
    return registry.reduce((acc, action) => {
      if (!action.enabled) {
        return acc;
      }
      const risk = action.riskLevel || 'unknown';
      if (!acc[risk]) {
        acc[risk] = 0;
      }
      acc[risk] += 1;
      return acc;
    }, {});
  }
};
