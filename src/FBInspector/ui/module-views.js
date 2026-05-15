import { links } from '../core/links.js';

const formatCell = (value) => {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (typeof value === 'object') {
    return value.name || value.id || JSON.stringify(value);
  }
  return String(value);
};

const joinSearchParts = (parts = []) => parts
  .filter((item) => item !== null && item !== undefined && item !== '')
  .map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item)))
  .join(' ')
  .toLowerCase();

export const getModuleView = (moduleId) => moduleViews[moduleId] || moduleViews.default;

export const moduleViews = {
  default: {
    columns: [{ key: '_raw', label: 'Данные', format: (row) => JSON.stringify(row) }],
    getRowId: (row, index) => row?.id || `row-${index}`,
    getStatus: () => null,
    getBusinessId: () => null,
    getSearchText: (row) => joinSearchParts([JSON.stringify(row)]),
    rowActions: []
  },

  accounts: {
    columns: [
      { key: 'id', label: 'ID', format: (row) => formatCell(row.id) },
      { key: 'name', label: 'Название', format: (row) => formatCell(row.name) },
      { key: 'account_status', label: 'Статус', format: (row) => formatCell(row.account_status) },
      { key: 'currency', label: 'Валюта', format: (row) => formatCell(row.currency) },
      { key: 'timezone_name', label: 'Часовой пояс', format: (row) => formatCell(row.timezone_name) }
    ],
    getRowId: (row) => row.id,
    getStatus: (row) => row.account_status,
    getBusinessId: (row) => row.business?.id || row.business,
    getSearchText: (row) => joinSearchParts([row.id, row.name, row.account_status, row.currency, row.business?.name, row.business?.id]),
    rowActions: [
      { id: 'copy_id', label: 'ID', type: 'copy', getValue: (row) => row.id },
      { id: 'open_ads', label: 'Ads', type: 'link', getUrl: (row) => links.adAccountAdsManager(row.id) },
      { id: 'open_billing', label: 'Billing', type: 'link', getUrl: (row) => links.adAccountBilling(row.id) },
      { id: 'open_settings', label: 'Настройки', type: 'link', getUrl: (row) => links.adAccountSettings(row.id) },
      { id: 'open_quality', label: 'Quality', type: 'link', getUrl: (row) => links.adAccountQuality(row.id) }
    ]
  },

  businesses: {
    columns: [
      { key: 'id', label: 'ID', format: (row) => formatCell(row.id) },
      { key: 'name', label: 'Название', format: (row) => formatCell(row.name) },
      { key: 'verification_status', label: 'Верификация', format: (row) => formatCell(row.verification_status) }
    ],
    getRowId: (row) => row.id,
    getStatus: (row) => row.verification_status,
    getBusinessId: (row) => row.id,
    getSearchText: (row) => joinSearchParts([row.id, row.name, row.verification_status]),
    rowActions: [
      { id: 'copy_id', label: 'ID', type: 'copy', getValue: (row) => row.id },
      { id: 'open_bm', label: 'BM', type: 'link', getUrl: (row) => links.businessHome(row.id) },
      { id: 'open_settings', label: 'Настройки', type: 'link', getUrl: (row) => links.businessSettings(row.id) }
    ]
  },

  pages: {
    columns: [
      { key: 'id', label: 'ID', format: (row) => formatCell(row.id) },
      { key: 'name', label: 'Название', format: (row) => formatCell(row.name) },
      { key: 'category', label: 'Категория', format: (row) => formatCell(row.category) }
    ],
    getRowId: (row) => row.id,
    getStatus: (row) => row.category,
    getBusinessId: () => null,
    getSearchText: (row) => joinSearchParts([row.id, row.name, row.category]),
    rowActions: [
      { id: 'copy_id', label: 'ID', type: 'copy', getValue: (row) => row.id },
      { id: 'open_page', label: 'Страница', type: 'link', getUrl: (row) => links.page(row.id) }
    ]
  },

  billing: {
    columns: [
      { key: 'account_id', label: 'Account ID', format: (row) => formatCell(row.account_id) },
      { key: 'account_name', label: 'Account', format: (row) => formatCell(row.account_name) },
      { key: 'type', label: 'Тип', format: (row) => formatCell(row.type) },
      { key: 'display_string', label: 'Источник', format: (row) => formatCell(row.display_string) },
      { key: 'billing_status', label: 'Billing status', format: (row) => formatCell(row.billing_status) },
      { key: 'balance', label: 'Баланс', format: (row) => formatCell(row.balance) },
      { key: 'currency', label: 'Валюта', format: (row) => formatCell(row.currency) }
    ],
    getRowId: (row, index) => row.id || row.account_id || `billing-${index}`,
    getStatus: (row) => row.billing_status || row.account_status,
    getBusinessId: () => null,
    getSearchText: (row) => joinSearchParts([
      row.account_id,
      row.account_name,
      row.type,
      row.display_string,
      row.billing_status,
      row.balance,
      row.currency
    ]),
    rowActions: [
      { id: 'copy_account', label: 'Account ID', type: 'copy', getValue: (row, ctx) => row.account_id || ctx?.selectedAdAccountId },
      { id: 'open_billing', label: 'Billing', type: 'link', getUrl: (row, ctx) => links.adAccountBilling(row.account_id || ctx?.selectedAdAccountId) }
    ]
  },

  ads: {
    columns: [
      { key: 'id', label: 'ID', format: (row) => formatCell(row.id) },
      { key: 'name', label: 'Название', format: (row) => formatCell(row.name) },
      { key: 'status', label: 'Статус', format: (row) => formatCell(row.status) },
      { key: 'effective_status', label: 'Effective', format: (row) => formatCell(row.effective_status) },
      { key: 'campaign_id', label: 'Campaign', format: (row) => formatCell(row.campaign_id) }
    ],
    getRowId: (row) => row.id,
    getStatus: (row) => row.effective_status || row.status,
    getBusinessId: () => null,
    getSearchText: (row) => joinSearchParts([row.id, row.name, row.status, row.effective_status, row.campaign_id, row.adset_id]),
    rowActions: [
      { id: 'copy_id', label: 'ID', type: 'copy', getValue: (row) => row.id },
      { id: 'open_ad', label: 'Ad', type: 'link', getUrl: (row, ctx) => links.adInAdsManager(ctx?.selectedAdAccountId, row.id) }
    ]
  },

  diagnostics: {
    columns: [
      { key: 'id', label: 'User ID', format: (row) => formatCell(row.id) },
      { key: 'name', label: 'Имя', format: (row) => formatCell(row.name) }
    ],
    getRowId: (row) => row.id,
    getStatus: () => null,
    getBusinessId: () => null,
    getSearchText: (row) => joinSearchParts([row.id, row.name]),
    rowActions: [
      { id: 'copy_id', label: 'ID', type: 'copy', getValue: (row) => row.id }
    ]
  }
};
