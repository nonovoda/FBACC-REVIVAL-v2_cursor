(() => {
  // src/FBInspector/core/config.js
  var GRAPH_API_VERSION = "v25.0";
  var GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}/`;
  var FBINSPECTOR_ROOT_ID = "fbinspector-root";
  var FBINSPECTOR_STYLE_ID = "fbinspector-styles";
  var FBINSPECTOR_INSTANCE_KEY = "__FBINSPECTOR_INSTANCE__";

  // src/FBInspector/core/auth.js
  var getFromAdsContext = () => {
    const candidate = window?.require?.("AdsPEMainAppState")?.getState?.();
    if (!candidate) {
      return null;
    }
    return {
      accessToken: candidate.accessToken ?? null,
      userId: candidate.viewer?.id ?? null,
      adAccountId: candidate.selectedAccountID ?? null
    };
  };
  var safeDomTokenScan = () => {
    const scripts = document.querySelectorAll("script");
    for (const script of scripts) {
      const text = script.textContent || "";
      const match = text.match(/EA[A-Za-z0-9]{20,}/);
      if (match) {
        return match[0];
      }
    }
    return null;
  };
  var authService = {
    getAccessToken() {
      if (typeof window.__accessToken === "string" && window.__accessToken.length > 20) {
        return window.__accessToken;
      }
      const adsContext = getFromAdsContext();
      if (adsContext?.accessToken) {
        return adsContext.accessToken;
      }
      return safeDomTokenScan();
    },
    getCurrentUserId() {
      const adsContext = getFromAdsContext();
      return window?.CurrentUserInitialData?.USER_ID ?? adsContext?.userId ?? null;
    },
    getCurrentAdAccountId() {
      const adsContext = getFromAdsContext();
      return adsContext?.adAccountId ?? null;
    },
    getDtsg() {
      return window?.DTSGInitialData?.token ?? null;
    },
    getSiteData() {
      return window?.SiteData ?? null;
    }
  };

  // src/FBInspector/core/api.js
  var buildUrl = (path, params = {}) => {
    const cleanPath = String(path || "").replace(/^\/+/, "");
    const url = new URL(cleanPath, GRAPH_API_BASE);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== void 0 && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });
    return url;
  };
  var normalizeError = (error) => ({
    message: error?.message || "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430 API",
    code: error?.code || "API_ERROR",
    raw: error
  });
  var withRetry = async (fn, options = {}) => {
    const retries = options.retries ?? 2;
    const delayMs = options.delayMs ?? 400;
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        return await fn(attempt);
      } catch (error) {
        lastError = error;
        if (attempt === retries) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
      }
    }
    throw lastError;
  };
  var request = async (method, path, { params = {}, body, accessToken, retries } = {}) => {
    if (!accessToken) {
      throw { message: "Access token \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D", code: "AUTH_TOKEN_MISSING" };
    }
    return withRetry(async () => {
      const url = buildUrl(path, { ...params, access_token: accessToken });
      const response = await fetch(url, {
        method,
        credentials: "include",
        headers: body ? { "Content-Type": "application/json" } : void 0,
        body: body ? JSON.stringify(body) : void 0
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error) {
        throw data.error || { message: `HTTP ${response.status}`, code: "HTTP_ERROR" };
      }
      return data;
    }, { retries });
  };
  var getAllPages = async (path, { params = {}, accessToken, retries } = {}) => {
    const rows = [];
    let nextPath = path;
    let nextParams = { ...params };
    while (nextPath) {
      const payload = await request("GET", nextPath, { params: nextParams, accessToken, retries });
      if (Array.isArray(payload.data)) {
        rows.push(...payload.data);
      }
      if (!payload.paging?.next) {
        nextPath = null;
        continue;
      }
      const nextUrl = new URL(payload.paging.next);
      nextPath = `${nextUrl.pathname}${nextUrl.search}`;
      nextParams = {};
    }
    return rows;
  };
  var fbApi = {
    get: (path, params, options = {}) => request("GET", path, { ...options, params }),
    post: (path, body, options = {}) => request("POST", path, {
      ...options,
      params: { ...options.params || {}, ...body || {} },
      body: void 0
    }),
    delete: (path, params, options = {}) => request("DELETE", path, { ...options, params }),
    getAllPages,
    withRetry,
    normalizeError
  };

  // src/FBInspector/core/logger.js
  var timestamp = () => (/* @__PURE__ */ new Date()).toLocaleTimeString("ru-RU", { hour12: false });
  var emit = (level, message, meta = {}) => ({
    level,
    message,
    meta,
    ts: timestamp()
  });
  var logger = {
    info: (message, meta) => emit("info", message, meta),
    success: (message, meta) => emit("success", message, meta),
    warning: (message, meta) => emit("warning", message, meta),
    error: (message, meta) => emit("error", message, meta)
  };

  // src/FBInspector/core/storage.js
  var KEY_PREFIX = "fbinspector:";
  var buildKey = (key) => `${KEY_PREFIX}${key}`;
  var safeParse = (value, fallback = null) => {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  };
  var storage = {
    get(key, fallback = null) {
      const raw = window.localStorage.getItem(buildKey(key));
      if (raw === null) {
        return fallback;
      }
      return safeParse(raw, fallback);
    },
    set(key, value) {
      window.localStorage.setItem(buildKey(key), JSON.stringify(value));
    },
    remove(key) {
      window.localStorage.removeItem(buildKey(key));
    },
    clear() {
      Object.keys(window.localStorage).filter((key) => key.startsWith(KEY_PREFIX)).forEach((key) => window.localStorage.removeItem(key));
    }
  };

  // src/FBInspector/core/utils.js
  var safeRemoveNode = (node) => {
    if (node && node.parentNode) {
      node.parentNode.removeChild(node);
    }
  };
  var copyToClipboard = async (text) => {
    const value = String(text ?? "");
    if (!value) {
      return false;
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "readonly");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  };

  // src/FBInspector/ui/styles.js
  var baseStyles = `
  #fbinspector-root {
    all: initial;
    position: fixed;
    top: 20px;
    right: 20px;
    z-index: 2147483647;
    font-family: Inter, "Segoe UI", Arial, sans-serif;
    color: #e8fff0;
  }
`;

  // src/FBInspector/ui/tabs.js
  var createTabs = ({ root, tabs, onSelect, initialActiveTabId }) => {
    const wrapper = document.createElement("div");
    wrapper.style.display = "flex";
    wrapper.style.gap = "6px";
    wrapper.style.marginTop = "10px";
    wrapper.style.marginBottom = "10px";
    const buttons = /* @__PURE__ */ new Map();
    const setActiveTab = (id) => {
      buttons.forEach((button, tabId) => {
        button.style.borderColor = tabId === id ? "#4dff8f" : "#2f4a40";
        button.style.color = tabId === id ? "#4dff8f" : "#c7e0d2";
      });
    };
    let defaultActiveId = tabs[0]?.id ?? null;
    tabs.forEach((tab) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = tab.title;
      button.style.background = "#121f1b";
      button.style.border = "1px solid #2f4a40";
      button.style.borderRadius = "8px";
      button.style.padding = "6px 8px";
      button.style.fontSize = "12px";
      button.style.cursor = "pointer";
      button.onclick = () => {
        setActiveTab(tab.id);
        onSelect(tab.id);
      };
      buttons.set(tab.id, button);
      wrapper.appendChild(button);
      if (!defaultActiveId) {
        defaultActiveId = tab.id;
      }
    });
    const initialTabId = tabs.some((tab) => tab.id === initialActiveTabId) ? initialActiveTabId : defaultActiveId;
    if (initialTabId) {
      setActiveTab(initialTabId);
    }
    root.appendChild(wrapper);
    return { destroy: () => root.removeChild(wrapper), setActiveTab, initialTabId };
  };

  // src/FBInspector/core/links.js
  var stripActPrefix = (value) => String(value || "").replace(/^act_/i, "");
  var links = {
    normalizeActId: stripActPrefix,
    adAccountAdsManager(actId) {
      const act = stripActPrefix(actId);
      return act ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${act}` : null;
    },
    adAccountBilling(actId) {
      const act = stripActPrefix(actId);
      return act ? `https://www.facebook.com/ads/manager/account_settings/account_billing/?act=${act}` : null;
    },
    adAccountSettings(actId) {
      const act = stripActPrefix(actId);
      return act ? `https://www.facebook.com/ads/manager/account_settings/?act=${act}` : null;
    },
    adAccountQuality(actId) {
      const act = stripActPrefix(actId);
      return act ? `https://www.facebook.com/accountquality/advertiser/${act}/` : null;
    },
    businessSettings(businessId) {
      return businessId ? `https://business.facebook.com/latest/settings/business_info?business_id=${businessId}` : null;
    },
    businessHome(businessId) {
      return businessId ? `https://business.facebook.com/home?business_id=${businessId}` : null;
    },
    page(pageId) {
      return pageId ? `https://www.facebook.com/${pageId}` : null;
    },
    adInAdsManager(actId, adId) {
      const act = stripActPrefix(actId);
      return act && adId ? `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${act}&selected_ad_ids=${adId}` : null;
    }
  };

  // src/FBInspector/ui/module-views.js
  var formatCell = (value) => {
    if (value === null || value === void 0 || value === "") {
      return "\u2014";
    }
    if (typeof value === "object") {
      return value.name || value.id || JSON.stringify(value);
    }
    return String(value);
  };
  var joinSearchParts = (parts = []) => parts.filter((item) => item !== null && item !== void 0 && item !== "").map((item) => typeof item === "object" ? JSON.stringify(item) : String(item)).join(" ").toLowerCase();
  var getModuleView = (moduleId) => moduleViews[moduleId] || moduleViews.default;
  var moduleViews = {
    default: {
      columns: [{ key: "_raw", label: "\u0414\u0430\u043D\u043D\u044B\u0435", format: (row) => JSON.stringify(row) }],
      getRowId: (row, index) => row?.id || `row-${index}`,
      getStatus: () => null,
      getBusinessId: () => null,
      getSearchText: (row) => joinSearchParts([JSON.stringify(row)]),
      rowActions: []
    },
    accounts: {
      columns: [
        { key: "id", label: "ID", format: (row) => formatCell(row.id) },
        { key: "name", label: "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", format: (row) => formatCell(row.name) },
        { key: "account_status", label: "\u0421\u0442\u0430\u0442\u0443\u0441", format: (row) => formatCell(row.account_status) },
        { key: "currency", label: "\u0412\u0430\u043B\u044E\u0442\u0430", format: (row) => formatCell(row.currency) },
        { key: "timezone_name", label: "\u0427\u0430\u0441\u043E\u0432\u043E\u0439 \u043F\u043E\u044F\u0441", format: (row) => formatCell(row.timezone_name) }
      ],
      getRowId: (row) => row.id,
      getStatus: (row) => row.account_status,
      getBusinessId: (row) => row.business?.id || row.business,
      getSearchText: (row) => joinSearchParts([row.id, row.name, row.account_status, row.currency, row.business?.name, row.business?.id]),
      rowActions: [
        { id: "copy_id", label: "ID", type: "copy", getValue: (row) => row.id },
        { id: "open_ads", label: "Ads", type: "link", getUrl: (row) => links.adAccountAdsManager(row.id) },
        { id: "open_billing", label: "Billing", type: "link", getUrl: (row) => links.adAccountBilling(row.id) },
        { id: "open_settings", label: "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438", type: "link", getUrl: (row) => links.adAccountSettings(row.id) },
        { id: "open_quality", label: "Quality", type: "link", getUrl: (row) => links.adAccountQuality(row.id) }
      ]
    },
    businesses: {
      columns: [
        { key: "id", label: "ID", format: (row) => formatCell(row.id) },
        { key: "name", label: "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", format: (row) => formatCell(row.name) },
        { key: "verification_status", label: "\u0412\u0435\u0440\u0438\u0444\u0438\u043A\u0430\u0446\u0438\u044F", format: (row) => formatCell(row.verification_status) }
      ],
      getRowId: (row) => row.id,
      getStatus: (row) => row.verification_status,
      getBusinessId: (row) => row.id,
      getSearchText: (row) => joinSearchParts([row.id, row.name, row.verification_status]),
      rowActions: [
        { id: "copy_id", label: "ID", type: "copy", getValue: (row) => row.id },
        { id: "open_bm", label: "BM", type: "link", getUrl: (row) => links.businessHome(row.id) },
        { id: "open_settings", label: "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438", type: "link", getUrl: (row) => links.businessSettings(row.id) }
      ]
    },
    pages: {
      columns: [
        { key: "id", label: "ID", format: (row) => formatCell(row.id) },
        { key: "name", label: "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", format: (row) => formatCell(row.name) },
        { key: "category", label: "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F", format: (row) => formatCell(row.category) }
      ],
      getRowId: (row) => row.id,
      getStatus: (row) => row.category,
      getBusinessId: () => null,
      getSearchText: (row) => joinSearchParts([row.id, row.name, row.category]),
      rowActions: [
        { id: "copy_id", label: "ID", type: "copy", getValue: (row) => row.id },
        { id: "open_page", label: "\u0421\u0442\u0440\u0430\u043D\u0438\u0446\u0430", type: "link", getUrl: (row) => links.page(row.id) }
      ]
    },
    billing: {
      columns: [
        { key: "account_id", label: "Account ID", format: (row) => formatCell(row.account_id) },
        { key: "account_name", label: "Account", format: (row) => formatCell(row.account_name) },
        { key: "type", label: "\u0422\u0438\u043F", format: (row) => formatCell(row.type) },
        { key: "display_string", label: "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A", format: (row) => formatCell(row.display_string) },
        { key: "billing_status", label: "Billing status", format: (row) => formatCell(row.billing_status) },
        { key: "balance", label: "\u0411\u0430\u043B\u0430\u043D\u0441", format: (row) => formatCell(row.balance) },
        { key: "currency", label: "\u0412\u0430\u043B\u044E\u0442\u0430", format: (row) => formatCell(row.currency) }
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
        { id: "copy_account", label: "Account ID", type: "copy", getValue: (row, ctx) => row.account_id || ctx?.selectedAdAccountId },
        { id: "open_billing", label: "Billing", type: "link", getUrl: (row, ctx) => links.adAccountBilling(row.account_id || ctx?.selectedAdAccountId) }
      ]
    },
    ads: {
      columns: [
        { key: "id", label: "ID", format: (row) => formatCell(row.id) },
        { key: "name", label: "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", format: (row) => formatCell(row.name) },
        { key: "status", label: "\u0421\u0442\u0430\u0442\u0443\u0441", format: (row) => formatCell(row.status) },
        { key: "effective_status", label: "Effective", format: (row) => formatCell(row.effective_status) },
        { key: "campaign_id", label: "Campaign", format: (row) => formatCell(row.campaign_id) }
      ],
      getRowId: (row) => row.id,
      getStatus: (row) => row.effective_status || row.status,
      getBusinessId: () => null,
      getSearchText: (row) => joinSearchParts([row.id, row.name, row.status, row.effective_status, row.campaign_id, row.adset_id]),
      rowActions: [
        { id: "copy_id", label: "ID", type: "copy", getValue: (row) => row.id },
        { id: "open_ad", label: "Ad", type: "link", getUrl: (row, ctx) => links.adInAdsManager(ctx?.selectedAdAccountId, row.id) }
      ]
    },
    diagnostics: {
      columns: [
        { key: "id", label: "User ID", format: (row) => formatCell(row.id) },
        { key: "name", label: "\u0418\u043C\u044F", format: (row) => formatCell(row.name) }
      ],
      getRowId: (row) => row.id,
      getStatus: () => null,
      getBusinessId: () => null,
      getSearchText: (row) => joinSearchParts([row.id, row.name]),
      rowActions: [
        { id: "copy_id", label: "ID", type: "copy", getValue: (row) => row.id }
      ]
    }
  };

  // src/FBInspector/ui/data-filters.js
  var collectFilterOptions = (rows = [], view) => {
    const statuses = /* @__PURE__ */ new Set();
    const businesses = /* @__PURE__ */ new Map();
    rows.forEach((row) => {
      const status = view.getStatus?.(row);
      if (status !== null && status !== void 0 && status !== "") {
        statuses.add(String(status));
      }
      const businessId = view.getBusinessId?.(row);
      if (businessId) {
        const label = String(businessId);
        businesses.set(label, label);
      }
    });
    return {
      statuses: [...statuses].sort(),
      businesses: [...businesses.entries()].map(([id, label]) => ({ id, label }))
    };
  };
  var applyDataFilters = (rows = [], view, filterState = {}, context = {}) => {
    const query = String(filterState.search || "").trim().toLowerCase();
    const status = filterState.status || "all";
    const businessId = filterState.businessId || "all";
    return rows.filter((row) => {
      if (query && !view.getSearchText(row, context).includes(query)) {
        return false;
      }
      if (status !== "all") {
        const rowStatus = view.getStatus?.(row);
        if (String(rowStatus ?? "") !== status) {
          return false;
        }
      }
      if (businessId !== "all") {
        const rowBusinessId = view.getBusinessId?.(row);
        if (String(rowBusinessId ?? "") !== businessId) {
          return false;
        }
      }
      return true;
    });
  };

  // src/FBInspector/ui/data-toolbar.js
  var fieldStyle = "background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;";
  var secondaryBtnStyle = "background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px 10px;color:#e8fff0;font-size:12px;cursor:pointer;";
  var createDataToolbar = ({ root, onChange, onExportJson, onExportCsv, onToggleJsonView }) => {
    const wrapper = document.createElement("div");
    wrapper.setAttribute("data-role", "data-toolbar");
    wrapper.style.cssText = "display:flex;flex-direction:column;gap:8px;margin-bottom:8px;";
    wrapper.innerHTML = `
    <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
      \u041F\u043E\u0438\u0441\u043A
      <input data-role="search-input" type="search" placeholder="ID, \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435, \u0441\u0442\u0430\u0442\u0443\u0441..." style="${fieldStyle}" />
    </label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
        \u0421\u0442\u0430\u0442\u0443\u0441
        <select data-role="status-filter" style="${fieldStyle}"></select>
      </label>
      <label data-role="bm-filter-wrap" style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
        BM
        <select data-role="bm-filter" style="${fieldStyle}"></select>
      </label>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;">
      <button data-role="export-json-btn" type="button" style="${secondaryBtnStyle}">\u042D\u043A\u0441\u043F\u043E\u0440\u0442 JSON</button>
      <button data-role="export-csv-btn" type="button" style="${secondaryBtnStyle}">\u042D\u043A\u0441\u043F\u043E\u0440\u0442 CSV</button>
      <button data-role="toggle-json-btn" type="button" style="${secondaryBtnStyle}">\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C JSON</button>
    </div>
    <div data-role="filter-summary" style="font-size:11px;color:#99b3a6;"></div>
  `;
    const searchInput = wrapper.querySelector('[data-role="search-input"]');
    const statusSelect = wrapper.querySelector('[data-role="status-filter"]');
    const bmSelect = wrapper.querySelector('[data-role="bm-filter"]');
    const bmWrap = wrapper.querySelector('[data-role="bm-filter-wrap"]');
    const summaryEl = wrapper.querySelector('[data-role="filter-summary"]');
    const exportJsonBtn = wrapper.querySelector('[data-role="export-json-btn"]');
    const exportCsvBtn = wrapper.querySelector('[data-role="export-csv-btn"]');
    const toggleJsonBtn = wrapper.querySelector('[data-role="toggle-json-btn"]');
    let jsonViewEnabled = false;
    const emitChange = () => {
      if (typeof onChange === "function") {
        onChange(getFilterState());
      }
    };
    const getFilterState = () => ({
      search: searchInput.value.trim(),
      status: statusSelect.value,
      businessId: bmSelect.value
    });
    const setFilterOptions = ({ statuses = [], businesses = [] } = {}) => {
      statusSelect.innerHTML = '<option value="all">\u0412\u0441\u0435 \u0441\u0442\u0430\u0442\u0443\u0441\u044B</option>';
      statuses.forEach((status) => {
        const option = document.createElement("option");
        option.value = status;
        option.textContent = status;
        statusSelect.appendChild(option);
      });
      bmSelect.innerHTML = '<option value="all">\u0412\u0441\u0435 BM</option>';
      businesses.forEach((item) => {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = item.label;
        bmSelect.appendChild(option);
      });
      bmWrap.style.display = businesses.length ? "flex" : "none";
    };
    const resetFilters = () => {
      searchInput.value = "";
      statusSelect.value = "all";
      bmSelect.value = "all";
      emitChange();
    };
    const setSummary = ({ visible = 0, total = 0 } = {}) => {
      summaryEl.textContent = `\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u043E: ${visible} \u0438\u0437 ${total}`;
    };
    const setJsonViewEnabled = (value) => {
      jsonViewEnabled = Boolean(value);
      toggleJsonBtn.textContent = jsonViewEnabled ? "\u0421\u043A\u0440\u044B\u0442\u044C JSON" : "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C JSON";
    };
    searchInput.addEventListener("input", emitChange);
    statusSelect.addEventListener("change", emitChange);
    bmSelect.addEventListener("change", emitChange);
    exportJsonBtn.addEventListener("click", () => {
      if (typeof onExportJson === "function") {
        onExportJson();
      }
    });
    exportCsvBtn.addEventListener("click", () => {
      if (typeof onExportCsv === "function") {
        onExportCsv();
      }
    });
    toggleJsonBtn.addEventListener("click", () => {
      jsonViewEnabled = !jsonViewEnabled;
      setJsonViewEnabled(jsonViewEnabled);
      if (typeof onToggleJsonView === "function") {
        onToggleJsonView(jsonViewEnabled);
      }
    });
    root.appendChild(wrapper);
    return {
      getFilterState,
      setFilterOptions,
      resetFilters,
      setSummary,
      setJsonViewEnabled,
      isJsonViewEnabled: () => jsonViewEnabled,
      destroy() {
        if (wrapper.parentNode === root) {
          root.removeChild(wrapper);
        }
      }
    };
  };

  // src/FBInspector/core/export.js
  var escapeCsvCell = (value) => {
    const text = value === null || value === void 0 ? "" : String(value);
    if (/[",\n\r]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };
  var rowsToCsv = (rows = [], columns = []) => {
    const header = columns.map((column) => escapeCsvCell(column.label)).join(",");
    const body = rows.map((row) => columns.map((column) => escapeCsvCell(column.format ? column.format(row) : row[column.key])).join(","));
    return [header, ...body].join("\n");
  };
  var rowsToJson = (rows = []) => JSON.stringify(rows, null, 2);
  var downloadTextFile = ({ filename, content, mimeType = "text/plain;charset=utf-8" }) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  // src/FBInspector/ui/data-view.js
  var blockTag = "div";
  var createDataView = ({ root, onLog }) => {
    const container = document.createElement(blockTag);
    container.setAttribute("data-role", "data-view");
    root.appendChild(container);
    const toolbarRoot = document.createElement(blockTag);
    const tableRoot = document.createElement(blockTag);
    const jsonRoot = document.createElement("pre");
    jsonRoot.hidden = true;
    jsonRoot.style.cssText = [
      "margin-top:8px",
      "background:#0b1210",
      "border:1px solid #22372f",
      "border-radius:10px",
      "padding:8px",
      "min-height:80px",
      "max-height:200px",
      "overflow:auto",
      "font-size:12px",
      "color:#e8fff0",
      "font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace"
    ].join(";");
    container.appendChild(toolbarRoot);
    container.appendChild(tableRoot);
    container.appendChild(jsonRoot);
    let allRows = [];
    let filteredRows = [];
    let moduleId = "default";
    let context = {};
    const tableWrap = document.createElement(blockTag);
    tableWrap.style.cssText = "overflow:auto;max-height:260px;border:1px solid #22372f;border-radius:10px;background:#0b1210;";
    const tableEl = document.createElement("table");
    tableEl.style.cssText = "width:100%;border-collapse:collapse;font-size:12px;color:#e8fff0;";
    tableWrap.appendChild(tableEl);
    tableRoot.appendChild(tableWrap);
    const emptyEl = document.createElement(blockTag);
    emptyEl.style.cssText = "padding:10px;font-size:12px;color:#99b3a6;";
    emptyEl.textContent = "\u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 \u0434\u043B\u044F \u043E\u0442\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F";
    tableRoot.appendChild(emptyEl);
    const log = (level, message) => {
      if (typeof onLog === "function") {
        onLog(level, message);
      }
    };
    const getView = () => getModuleView(moduleId);
    const refreshFilterOptions = () => {
      const view = getView();
      toolbar.setFilterOptions(collectFilterOptions(allRows, view));
    };
    const applyFilters = () => {
      const view = getView();
      filteredRows = applyDataFilters(allRows, view, toolbar.getFilterState(), context);
      toolbar.setSummary({ visible: filteredRows.length, total: allRows.length });
      renderTable();
      renderJson();
    };
    const toolbar = createDataToolbar({
      root: toolbarRoot,
      onChange: applyFilters,
      onExportJson: () => {
        if (!filteredRows.length) {
          log("warning", "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 JSON: \u043D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 \u043F\u043E\u0441\u043B\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u0430\u0446\u0438\u0438.");
          return;
        }
        downloadTextFile({
          filename: `fbinspector-${moduleId}.json`,
          content: rowsToJson(filteredRows),
          mimeType: "application/json;charset=utf-8"
        });
        log("success", `\u042D\u043A\u0441\u043F\u043E\u0440\u0442 JSON: ${filteredRows.length} \u0437\u0430\u043F\u0438\u0441\u0435\u0439.`);
      },
      onExportCsv: () => {
        const view = getView();
        if (!filteredRows.length) {
          log("warning", "\u042D\u043A\u0441\u043F\u043E\u0440\u0442 CSV: \u043D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 \u043F\u043E\u0441\u043B\u0435 \u0444\u0438\u043B\u044C\u0442\u0440\u0430\u0446\u0438\u0438.");
          return;
        }
        downloadTextFile({
          filename: `fbinspector-${moduleId}.csv`,
          content: rowsToCsv(filteredRows, view.columns),
          mimeType: "text/csv;charset=utf-8"
        });
        log("success", `\u042D\u043A\u0441\u043F\u043E\u0440\u0442 CSV: ${filteredRows.length} \u0437\u0430\u043F\u0438\u0441\u0435\u0439.`);
      },
      onToggleJsonView: (enabled) => {
        jsonRoot.hidden = !enabled;
        renderJson();
      }
    });
    const renderJson = () => {
      if (jsonRoot.hidden) {
        return;
      }
      jsonRoot.textContent = rowsToJson(filteredRows);
    };
    const renderActionCell = (row, rowIndex, view) => {
      const td = document.createElement("td");
      td.style.cssText = "padding:6px;border-bottom:1px solid #22372f;vertical-align:top;";
      const actionsWrap = document.createElement(blockTag);
      actionsWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;";
      view.rowActions.forEach((action) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = action.label;
        btn.style.cssText = "background:#121f1b;border:1px solid #2f4a40;border-radius:6px;padding:3px 6px;color:#c7e0d2;font-size:11px;cursor:pointer;";
        btn.addEventListener("click", async () => {
          if (action.type === "copy") {
            const value = action.getValue(row, context);
            const ok = await copyToClipboard(value);
            log(ok ? "success" : "warning", ok ? `\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E: ${value}` : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435.");
            return;
          }
          if (action.type === "link") {
            const url = action.getUrl(row, context);
            if (!url) {
              log("warning", "\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u0434\u043B\u044F \u044D\u0442\u043E\u0439 \u0437\u0430\u043F\u0438\u0441\u0438.");
              return;
            }
            window.open(url, "_blank", "noopener");
            log("info", `\u041E\u0442\u043A\u0440\u044B\u0442\u0430 \u0441\u0441\u044B\u043B\u043A\u0430: ${url}`);
          }
        });
        actionsWrap.appendChild(btn);
      });
      td.appendChild(actionsWrap);
      return td;
    };
    const renderTable = () => {
      tableEl.innerHTML = "";
      const view = getView();
      const hasRows = filteredRows.length > 0;
      tableWrap.hidden = !hasRows;
      emptyEl.hidden = hasRows;
      emptyEl.textContent = allRows.length ? "\u041D\u0435\u0442 \u0437\u0430\u043F\u0438\u0441\u0435\u0439 \u043F\u043E \u0442\u0435\u043A\u0443\u0449\u0438\u043C \u0444\u0438\u043B\u044C\u0442\u0440\u0430\u043C" : "\u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 \u0434\u043B\u044F \u043E\u0442\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F";
      if (!hasRows) {
        return;
      }
      const thead = document.createElement("thead");
      const headRow = document.createElement("tr");
      view.columns.forEach((column) => {
        const th = document.createElement("th");
        th.textContent = column.label;
        th.style.cssText = "text-align:left;padding:6px;border-bottom:1px solid #2f4a40;color:#c7e0d2;font-weight:600;position:sticky;top:0;background:#0b1210;";
        headRow.appendChild(th);
      });
      if (view.rowActions?.length) {
        const th = document.createElement("th");
        th.textContent = "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F";
        th.style.cssText = "text-align:left;padding:6px;border-bottom:1px solid #2f4a40;color:#c7e0d2;font-weight:600;position:sticky;top:0;background:#0b1210;";
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);
      tableEl.appendChild(thead);
      const tbody = document.createElement("tbody");
      filteredRows.forEach((row, index) => {
        const tr = document.createElement("tr");
        view.columns.forEach((column) => {
          const td = document.createElement("td");
          td.textContent = column.format ? column.format(row, context) : row[column.key] ?? "\u2014";
          td.style.cssText = "padding:6px;border-bottom:1px solid #22372f;vertical-align:top;";
          tr.appendChild(td);
        });
        if (view.rowActions?.length) {
          tr.appendChild(renderActionCell(row, index, view));
        }
        tbody.appendChild(tr);
      });
      tableEl.appendChild(tbody);
    };
    return {
      setData(rows = [], nextModuleId = "default", nextContext = {}) {
        allRows = Array.isArray(rows) ? rows : [];
        moduleId = nextModuleId || "default";
        context = nextContext || {};
        toolbar.resetFilters();
        refreshFilterOptions();
        applyFilters();
      },
      getFilteredRows() {
        return filteredRows;
      },
      destroy() {
        toolbar.destroy();
        if (container.parentNode === root) {
          root.removeChild(container);
        }
      }
    };
  };

  // src/FBInspector/ui/table.js
  var createTable = ({ root, onLog }) => createDataView({ root, onLog });

  // src/FBInspector/ui/confirm-dialog.js
  var createConfirmDialog = ({ root, onConfirm, onCancel }) => {
    const overlay = document.createElement("div");
    overlay.setAttribute("data-role", "confirm-dialog");
    overlay.hidden = true;
    overlay.style.cssText = [
      "position:absolute",
      "inset:0",
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "background:rgba(5,12,10,0.82)",
      "border-radius:14px",
      "z-index:2",
      "padding:12px"
    ].join(";");
    const panel = document.createElement("div");
    panel.style.cssText = "width:min(100%,320px);background:#121f1b;border:1px solid #2f4a40;border-radius:12px;padding:12px;";
    const blockTag2 = "div";
    const titleEl = document.createElement(blockTag2);
    titleEl.setAttribute("data-role", "confirm-title");
    titleEl.style.cssText = "display:block;font-size:13px;font-weight:700;color:#4dff8f;margin-bottom:6px;";
    titleEl.textContent = "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F";
    const messageEl = document.createElement(blockTag2);
    messageEl.setAttribute("data-role", "confirm-message");
    messageEl.style.cssText = "display:block;font-size:12px;color:#c7e0d2;line-height:1.4;margin-bottom:10px;white-space:pre-line;";
    messageEl.textContent = "\u041E\u043F\u0438\u0448\u0438\u0442\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435.";
    const actionsRow = document.createElement(blockTag2);
    actionsRow.style.cssText = "display:flex;gap:8px;";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.setAttribute("data-role", "confirm-cancel");
    cancelBtn.style.cssText = "flex:1;background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;cursor:pointer;";
    cancelBtn.textContent = "\u041E\u0442\u043C\u0435\u043D\u0430";
    const acceptBtn = document.createElement("button");
    acceptBtn.type = "button";
    acceptBtn.setAttribute("data-role", "confirm-accept");
    acceptBtn.style.cssText = "flex:1;background:#4dff8f;border:1px solid #4dff8f;border-radius:9px;padding:8px;color:#052012;font-size:12px;font-weight:700;cursor:pointer;";
    acceptBtn.textContent = "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C";
    actionsRow.appendChild(cancelBtn);
    actionsRow.appendChild(acceptBtn);
    panel.appendChild(titleEl);
    panel.appendChild(messageEl);
    panel.appendChild(actionsRow);
    overlay.appendChild(panel);
    let pendingConfirm = null;
    const hide = () => {
      overlay.hidden = true;
      pendingConfirm = null;
    };
    const handleCancel = () => {
      if (typeof onCancel === "function") {
        onCancel(pendingConfirm);
      }
      hide();
    };
    const handleConfirm = () => {
      if (typeof onConfirm === "function") {
        onConfirm(pendingConfirm);
      }
      hide();
    };
    cancelBtn.addEventListener("click", handleCancel);
    acceptBtn.addEventListener("click", handleConfirm);
    root.style.position = "relative";
    root.appendChild(overlay);
    return {
      show({ title, message, confirmLabel = "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C", cancelLabel = "\u041E\u0442\u043C\u0435\u043D\u0430", meta = null } = {}) {
        titleEl.textContent = title || "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F";
        messageEl.textContent = message || "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F.";
        acceptBtn.textContent = confirmLabel;
        cancelBtn.textContent = cancelLabel;
        pendingConfirm = meta;
        overlay.hidden = false;
      },
      hide,
      destroy() {
        cancelBtn.removeEventListener("click", handleCancel);
        acceptBtn.removeEventListener("click", handleConfirm);
        if (overlay.parentNode === root) {
          root.removeChild(overlay);
        }
      }
    };
  };

  // src/FBInspector/core/actions/action-inputs.js
  var MUTATING_ACTION_INPUTS = {
    "accounts.rename": {
      fields: [
        {
          key: "newName",
          label: "\u041D\u043E\u0432\u043E\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 ad account",
          placeholder: "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u043E\u0432\u043E\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435",
          required: true
        }
      ]
    }
  };
  var getActionInputSchema = (actionId) => MUTATING_ACTION_INPUTS[actionId] || null;
  var validateActionInput = (actionId, actionInput = {}) => {
    const schema = getActionInputSchema(actionId);
    if (!schema) {
      return { ok: true, value: actionInput };
    }
    const value = { ...actionInput };
    const missing = schema.fields.filter((field) => field.required).filter((field) => !String(value[field.key] ?? "").trim()).map((field) => field.label);
    if (missing.length) {
      return {
        ok: false,
        reason: `\u0417\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435 \u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u043F\u043E\u043B\u044F: ${missing.join(", ")}.`
      };
    }
    if (actionId === "accounts.rename") {
      value.newName = String(value.newName).trim();
      if (value.newName.length < 2) {
        return { ok: false, reason: "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u043B\u0436\u043D\u043E \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043C\u0438\u043D\u0438\u043C\u0443\u043C 2 \u0441\u0438\u043C\u0432\u043E\u043B\u0430." };
      }
    }
    return { ok: true, value };
  };

  // src/FBInspector/ui/shell.js
  var createShell = ({
    root,
    tabs,
    onSelect,
    initialContext = {},
    initialTabId,
    onContextChange,
    onPolicyChange
  }) => {
    const container = document.createElement("div");
    container.innerHTML = `
    <div data-role="panel" style="background:#0f1715;border:1px solid #2b433a;border-radius:14px;padding:14px;min-width:320px;max-width:min(720px,calc(100vw - 24px));position:relative;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div>
          <div style="font-size:20px;font-weight:800;color:#4dff8f;line-height:1.05;">FBInspector</div>
          <div style="font-size:11px;color:#99b3a6;">Read-only Inspector \xB7 \u043F\u043E\u0438\u0441\u043A \xB7 \u0444\u0438\u043B\u044C\u0442\u0440\u044B \xB7 \u044D\u043A\u0441\u043F\u043E\u0440\u0442</div>
        </div>
      </div>
      <div data-role="tabs"></div>
      <div data-role="action-state" style="margin-bottom:8px;background:#0b1210;border:1px solid #22372f;border-radius:10px;padding:8px;font-size:11px;color:#c7e0d2;">Controlled Actions: \u043E\u0436\u0438\u0434\u0430\u043D\u0438\u0435 \u0438\u043D\u0438\u0446\u0438\u0430\u043B\u0438\u0437\u0430\u0446\u0438\u0438...</div>
      <div data-role="action-controls" style="display:flex;gap:8px;margin-bottom:8px;align-items:end;">
        <label style="display:flex;flex-direction:column;gap:4px;flex:1;font-size:11px;color:#c7e0d2;">
          \u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435
          <select data-role="action-select" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;"></select>
        </label>
        <button data-role="run-action-btn" type="button" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px 10px;color:#e8fff0;font-size:12px;cursor:pointer;">\u0417\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C</button>
        <button data-role="run-all-actions-btn" type="button" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px 10px;color:#e8fff0;font-size:12px;cursor:pointer;">\u0417\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C \u0432\u0441\u0435</button>
      </div>
      <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#c7e0d2;margin-bottom:6px;">
        <input data-role="actions-enabled-toggle" type="checkbox" />
        \u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C controlled actions (read-only)
      </label>
      <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#c7e0d2;margin-bottom:8px;">
        <input data-role="mutating-actions-enabled-toggle" type="checkbox" />
        \u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C mutating actions (preview + \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u0435)
      </label>
      <div data-role="action-input-panel" hidden style="margin-bottom:8px;">
        <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
          <span data-role="action-input-label-text">\u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F</span>
          <input data-role="action-input-field" placeholder="\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;" />
        </label>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
          ID \u0440\u0435\u043A\u043B\u0430\u043C\u043D\u043E\u0433\u043E \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430
          <input data-role="ad-account-input" placeholder="\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440, 123456789" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;" />
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
          ID \u0431\u0438\u0437\u043D\u0435\u0441\u0430
          <input data-role="business-input" placeholder="\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E" style="background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;" />
        </label>
      </div>
      <button data-role="clear-context-btn" type="button" style="margin-bottom:8px;background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px 10px;color:#e8fff0;font-size:12px;cursor:pointer;">\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u043A\u043E\u043D\u0442\u0435\u043A\u0441\u0442</button>
      <div data-role="table"></div>
      <div style="margin-top:10px;font-size:12px;color:#c7e0d2;">\u041B\u043E\u0433 \u0438\u043D\u0438\u0446\u0438\u0430\u043B\u0438\u0437\u0430\u0446\u0438\u0438</div>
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
        if (typeof meta?.onConfirm === "function") {
          meta.onConfirm();
        }
      },
      onCancel: (meta) => {
        if (typeof meta?.onCancel === "function") {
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
      logEl.textContent += `${line}
`;
      logEl.scrollTop = logEl.scrollHeight;
    };
    const tabsUi = createTabs({ root: tabsRoot, tabs, onSelect, initialActiveTabId: initialTabId });
    const tableUi = createTable({ root: tableRoot, onLog: appendLogEntry });
    adAccountInput.value = initialContext.selectedAdAccountId || "";
    businessInput.value = initialContext.selectedBusinessId || "";
    const emitContext = () => {
      if (typeof onContextChange === "function") {
        onContextChange({
          selectedAdAccountId: adAccountInput.value.trim(),
          selectedBusinessId: businessInput.value.trim()
        });
      }
    };
    adAccountInput.addEventListener("change", emitContext);
    businessInput.addEventListener("change", emitContext);
    const emitPolicyToggles = () => {
      if (typeof onContextChange === "function") {
        onContextChange({
          selectedAdAccountId: adAccountInput.value.trim(),
          selectedBusinessId: businessInput.value.trim(),
          phase3ActionsEnabled: Boolean(actionsEnabledToggleEl.checked),
          phase3MutatingActionsEnabled: Boolean(mutatingActionsToggleEl.checked)
        });
      }
      if (typeof onPolicyChange === "function") {
        onPolicyChange();
      }
    };
    const syncActionInputPanel = () => {
      const actionId = actionSelectEl.value;
      const schema = getActionInputSchema(actionId);
      if (!schema || !schema.fields?.length) {
        actionInputPanelEl.hidden = true;
        actionInputFieldEl.value = "";
        return;
      }
      const field = schema.fields[0];
      actionInputPanelEl.hidden = false;
      actionInputLabelTextEl.textContent = field.label;
      actionInputFieldEl.placeholder = field.placeholder || "";
    };
    actionsEnabledToggleEl.addEventListener("change", emitPolicyToggles);
    mutatingActionsToggleEl.addEventListener("change", emitPolicyToggles);
    actionSelectEl.addEventListener("change", syncActionInputPanel);
    const clearContext = () => {
      adAccountInput.value = "";
      businessInput.value = "";
      emitContext();
    };
    clearContextBtnEl.addEventListener("click", clearContext);
    return {
      appendLog(entry) {
        const line = `[${entry.ts}] [${entry.level}] ${entry.message}`;
        logEl.textContent += `${line}
`;
        logEl.scrollTop = logEl.scrollHeight;
      },
      renderRows(rows, { moduleId = "default", context } = {}) {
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
      setActionState(text, tone = "info") {
        actionStateEl.textContent = text;
        actionStateEl.style.color = tone === "warning" ? "#ffd27d" : tone === "error" ? "#ff8f8f" : "#c7e0d2";
        actionStateEl.style.borderColor = tone === "warning" ? "#5a4620" : tone === "error" ? "#5a2020" : "#22372f";
      },
      setActionOptions(options = []) {
        actionSelectEl.innerHTML = "";
        options.forEach((option) => {
          const item = document.createElement("option");
          item.value = option.id;
          item.textContent = option.title;
          actionSelectEl.appendChild(item);
        });
        if (!options.length) {
          const empty = document.createElement("option");
          empty.value = "";
          empty.textContent = "\u041D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0445 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439";
          actionSelectEl.appendChild(empty);
        }
        syncActionInputPanel();
      },
      getSelectedActionId() {
        return actionSelectEl.value;
      },
      setActionRunner(handler) {
        runActionBtnEl.onclick = () => {
          if (typeof handler === "function") {
            handler();
          }
        };
      },
      setRunAllActionsRunner(handler) {
        runAllActionBtnEl.onclick = () => {
          if (typeof handler === "function") {
            handler();
          }
        };
      },
      setActionRunnerState({ disabled = false, label = "\u0417\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C" } = {}) {
        runActionBtnEl.disabled = disabled || !actionsEnabledToggleEl.checked;
        runActionBtnEl.textContent = label;
        runActionBtnEl.style.opacity = disabled ? "0.7" : "1";
        runActionBtnEl.style.cursor = disabled ? "not-allowed" : "pointer";
        runAllActionBtnEl.disabled = disabled || !actionsEnabledToggleEl.checked;
        runAllActionBtnEl.textContent = disabled ? "\u041E\u0431\u0440\u0430\u0431\u043E\u0442\u043A\u0430..." : "\u0417\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C \u0432\u0441\u0435";
        runAllActionBtnEl.style.opacity = disabled ? "0.7" : "1";
        runAllActionBtnEl.style.cursor = disabled ? "not-allowed" : "pointer";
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
        adAccountInput.removeEventListener("change", emitContext);
        businessInput.removeEventListener("change", emitContext);
        actionsEnabledToggleEl.removeEventListener("change", emitPolicyToggles);
        mutatingActionsToggleEl.removeEventListener("change", emitPolicyToggles);
        actionSelectEl.removeEventListener("change", syncActionInputPanel);
        clearContextBtnEl.removeEventListener("click", clearContext);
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

  // src/FBInspector/modules/accounts.js
  var toActPath = (adAccountId) => {
    const raw = String(adAccountId || "").trim().replace(/^act_/i, "");
    if (!raw) {
      throw { code: "AD_ACCOUNT_REQUIRED", message: "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 ID \u0440\u0435\u043A\u043B\u0430\u043C\u043D\u043E\u0433\u043E \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 \u0432 \u043A\u043E\u043D\u0442\u0435\u043A\u0441\u0442\u0435." };
    }
    return `act_${raw}`;
  };
  var accountsModule = {
    id: "accounts",
    title: "\u0410\u043A\u043A\u0430\u0443\u043D\u0442\u044B",
    async load({ accessToken }) {
      const data = await fbApi.get("me/adaccounts", {
        fields: "id,name,account_status,currency,timezone_name,business",
        limit: 50
      }, { accessToken, retries: 1 });
      return data.data || [];
    },
    async previewRename({ accessToken, context = {}, actionInput = {} }) {
      const actPath = toActPath(context.selectedAdAccountId);
      const newName = String(actionInput.newName || "").trim();
      const current = await fbApi.get(actPath, { fields: "id,name" }, { accessToken, retries: 1 });
      return {
        accountId: current.id,
        currentName: current.name || "\u2014",
        newName,
        willChange: String(current.name || "") !== newName,
        endpoint: actPath,
        mode: "dry_run"
      };
    },
    async renameAccount({ accessToken, context = {}, actionInput = {} }) {
      const actPath = toActPath(context.selectedAdAccountId);
      const newName = String(actionInput.newName || "").trim();
      const updated = await fbApi.post(actPath, { name: newName }, { accessToken, retries: 1 });
      return {
        id: updated.id || actPath,
        name: updated.name || newName,
        previousName: actionInput.previousName || null,
        mode: "mutating"
      };
    }
  };

  // src/FBInspector/modules/businesses.js
  var businessesModule = {
    id: "businesses",
    title: "\u0411\u0438\u0437\u043D\u0435\u0441\u044B",
    async load({ accessToken }) {
      const data = await fbApi.get("me/businesses", {
        fields: "id,name,verification_status",
        limit: 50
      }, { accessToken, retries: 1 });
      return data.data || [];
    }
  };

  // src/FBInspector/modules/pages.js
  var pagesModule = {
    id: "pages",
    title: "\u0421\u0442\u0440\u0430\u043D\u0438\u0446\u044B",
    async load({ accessToken }) {
      const data = await fbApi.get("me/accounts", {
        fields: "id,name,category",
        limit: 50
      }, { accessToken, retries: 1 });
      return data.data || [];
    }
  };

  // src/FBInspector/modules/billing.js
  var normalizeFundingSource = (item = {}) => ({
    id: item.id ?? null,
    type: item.type ?? null,
    display_string: item.display_string ?? null,
    billing_status: item.billing_status ?? null
  });
  var extractMissingFieldFromError = (error) => {
    const message = error?.message || "";
    const match = message.match(/nonexisting field \(([^)]+)\)/i);
    return match?.[1] ?? null;
  };
  var billingModule = {
    id: "billing",
    title: "\u0411\u0438\u043B\u043B\u0438\u043D\u0433",
    requiresAccountContext: true,
    async load({ accessToken, context = {}, logDebug }) {
      const adAccountId = context.selectedAdAccountId;
      if (!adAccountId) {
        throw {
          code: "BILLING_ACCOUNT_CONTEXT_REQUIRED",
          message: "\u0414\u043B\u044F \u0432\u043A\u043B\u0430\u0434\u043A\u0438 \xAB\u0411\u0438\u043B\u043B\u0438\u043D\u0433\xBB \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 ad account \u0432 \u043F\u043E\u043B\u0435 \u043A\u043E\u043D\u0442\u0435\u043A\u0441\u0442\u0430."
        };
      }
      const endpoint = `act_${adAccountId}`;
      const baseFields = "id,name,account_status,amount_spent,balance,currency";
      const requestedFundingFields = ["type", "display_string", "billing_status"];
      let activeFundingFields = [...requestedFundingFields];
      const createParams = () => ({
        fields: `${baseFields},funding_source_details{${activeFundingFields.join(",")}}`
      });
      let params = createParams();
      logDebug("Billing: \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043A\u0430 \u0437\u0430\u043F\u0440\u043E\u0441\u0430", { endpoint, params, context });
      let payload;
      try {
        payload = await fbApi.get(endpoint, params, { accessToken, retries: 1 });
      } catch (error) {
        const missingField = extractMissingFieldFromError(error);
        if (error?.code === 100 && missingField && activeFundingFields.includes(missingField)) {
          activeFundingFields = activeFundingFields.filter((field) => field !== missingField);
          params = createParams();
          logDebug("Billing: \u043F\u0440\u0435\u0434\u0443\u043F\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u0435", {
            message: "\u0427\u0430\u0441\u0442\u044C \u043F\u043E\u043B\u0435\u0439 billing \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430, \u0432\u044B\u043F\u043E\u043B\u043D\u044F\u044E \u043F\u043E\u0432\u0442\u043E\u0440\u043D\u044B\u0439 \u0437\u0430\u043F\u0440\u043E\u0441 \u0431\u0435\u0437 \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u043D\u043E\u0433\u043E \u043F\u043E\u043B\u044F",
            unavailableFields: [missingField],
            errorObject: error,
            retryParams: params
          });
          payload = await fbApi.get(endpoint, params, { accessToken, retries: 1 });
        } else {
          throw error;
        }
      }
      const rawFunding = payload?.funding_source_details;
      const rawItems = Array.isArray(rawFunding) ? rawFunding : rawFunding ? [rawFunding] : [];
      const normalizedItems = rawItems.map((item) => normalizeFundingSource(item));
      logDebug("Billing: \u0441\u0432\u043E\u0434\u043A\u0430 \u043E\u0442\u0432\u0435\u0442\u0430 API", {
        endpoint,
        rawSummary: {
          accountId: payload?.id ?? null,
          accountName: payload?.name ?? null,
          hasFundingSourceDetails: Boolean(rawFunding),
          fundingSourceType: Array.isArray(rawFunding) ? "array" : typeof rawFunding,
          requestedFundingFields,
          activeFundingFields,
          unavailableFundingFields: requestedFundingFields.filter((field) => !activeFundingFields.includes(field))
        },
        itemsBeforeNormalize: rawItems.length,
        itemsAfterNormalize: normalizedItems.length
      });
      if (!normalizedItems.length) {
        return [{
          account_id: payload?.id ?? null,
          account_name: payload?.name ?? null,
          billing_status: payload?.account_status ?? null,
          amount_spent: payload?.amount_spent ?? null,
          balance: payload?.balance ?? null,
          currency: payload?.currency ?? null
        }];
      }
      return normalizedItems;
    }
  };

  // src/FBInspector/modules/ads.js
  var normalizeAdsRows = (items = []) => items.map((item) => ({
    id: item.id ?? null,
    name: item.name ?? "\u0411\u0435\u0437 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044F",
    status: item.status ?? null,
    effective_status: item.effective_status ?? null,
    campaign_id: item.campaign_id ?? null,
    adset_id: item.adset_id ?? null,
    creative_id: item.creative?.id ?? null
  }));
  var adsModule = {
    id: "ads",
    title: "\u041E\u0431\u044A\u044F\u0432\u043B\u0435\u043D\u0438\u044F",
    requiresAccountContext: true,
    async load({ accessToken, context = {}, logDebug }) {
      const adAccountId = context.selectedAdAccountId;
      if (!adAccountId) {
        throw {
          code: "ADS_ACCOUNT_CONTEXT_REQUIRED",
          message: "\u0414\u043B\u044F \u0432\u043A\u043B\u0430\u0434\u043A\u0438 \xAB\u041E\u0431\u044A\u044F\u0432\u043B\u0435\u043D\u0438\u044F\xBB \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 ad account \u0432 \u043F\u043E\u043B\u0435 \u043A\u043E\u043D\u0442\u0435\u043A\u0441\u0442\u0430."
        };
      }
      const endpoint = `act_${adAccountId}/ads`;
      const params = {
        fields: "id,name,status,effective_status,campaign_id,adset_id,creative{id}",
        limit: 100
      };
      logDebug("Ads: \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043A\u0430 \u0437\u0430\u043F\u0440\u043E\u0441\u0430", { endpoint, params, context });
      const payload = await fbApi.get(endpoint, params, { accessToken, retries: 1 });
      const rawItems = Array.isArray(payload?.data) ? payload.data : [];
      const normalizedItems = normalizeAdsRows(rawItems);
      logDebug("Ads: \u0441\u0432\u043E\u0434\u043A\u0430 \u043E\u0442\u0432\u0435\u0442\u0430 API", {
        endpoint,
        rawSummary: {
          hasDataArray: Array.isArray(payload?.data),
          dataLength: rawItems.length,
          pagingNext: Boolean(payload?.paging?.next)
        },
        itemsBeforeNormalize: rawItems.length,
        itemsAfterNormalize: normalizedItems.length
      });
      return normalizedItems;
    }
  };

  // src/FBInspector/modules/diagnostics.js
  var diagnosticsModule = {
    id: "diagnostics",
    title: "\u0414\u0438\u0430\u0433\u043D\u043E\u0441\u0442\u0438\u043A\u0430",
    async load({ accessToken }) {
      const me = await fbApi.get("me", { fields: "id,name" }, { accessToken, retries: 1 });
      return [me];
    }
  };

  // src/FBInspector/core/actions/registry.js
  var ACTION_RISK_LEVELS = {
    LOW: "low",
    MEDIUM: "medium",
    HIGH: "high"
  };
  var registry = [
    {
      id: "accounts.load_snapshot",
      title: "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C snapshot \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u043E\u0432",
      module: "accounts",
      requiresAdAccount: false,
      mutating: false,
      destructive: false,
      supportsDryRun: false,
      enabled: true,
      riskLevel: ACTION_RISK_LEVELS.LOW
    },
    {
      id: "accounts.rename",
      title: "\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C ad account",
      module: "accounts",
      requiresAdAccount: true,
      mutating: true,
      destructive: false,
      supportsDryRun: true,
      enabled: true,
      riskLevel: ACTION_RISK_LEVELS.MEDIUM
    },
    {
      id: "ads.load_snapshot",
      title: "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C snapshot \u043E\u0431\u044A\u044F\u0432\u043B\u0435\u043D\u0438\u0439",
      module: "ads",
      requiresAdAccount: true,
      mutating: false,
      destructive: false,
      supportsDryRun: false,
      enabled: true,
      riskLevel: ACTION_RISK_LEVELS.LOW
    },
    {
      id: "ads.refresh_snapshot",
      title: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C snapshot \u043E\u0431\u044A\u044F\u0432\u043B\u0435\u043D\u0438\u0439",
      module: "ads",
      requiresAdAccount: true,
      destructive: false,
      enabled: false,
      riskLevel: ACTION_RISK_LEVELS.LOW
    },
    {
      id: "billing.refresh_snapshot",
      title: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C snapshot \u0431\u0438\u043B\u043B\u0438\u043D\u0433\u0430",
      module: "billing",
      requiresAdAccount: true,
      destructive: false,
      enabled: false,
      riskLevel: ACTION_RISK_LEVELS.LOW
    },
    {
      id: "billing.load_snapshot",
      title: "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C snapshot \u0431\u0438\u043B\u043B\u0438\u043D\u0433\u0430",
      module: "billing",
      requiresAdAccount: true,
      destructive: false,
      enabled: true,
      riskLevel: ACTION_RISK_LEVELS.LOW
    },
    {
      id: "businesses.load_snapshot",
      title: "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C snapshot \u0431\u0438\u0437\u043D\u0435\u0441\u043E\u0432",
      module: "businesses",
      requiresAdAccount: false,
      destructive: false,
      enabled: true,
      riskLevel: ACTION_RISK_LEVELS.LOW
    },
    {
      id: "pages.load_snapshot",
      title: "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C snapshot \u0441\u0442\u0440\u0430\u043D\u0438\u0446",
      module: "pages",
      requiresAdAccount: false,
      destructive: false,
      enabled: true,
      riskLevel: ACTION_RISK_LEVELS.LOW
    },
    {
      id: "diagnostics.load_snapshot",
      title: "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C snapshot \u0434\u0438\u0430\u0433\u043D\u043E\u0441\u0442\u0438\u043A\u0438",
      module: "diagnostics",
      requiresAdAccount: false,
      destructive: false,
      enabled: true,
      riskLevel: ACTION_RISK_LEVELS.LOW
    }
  ];
  var actionsRegistry = {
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
        const key = action.module || "unknown";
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
      return registry.filter((action) => action.enabled && !action.destructive && !action.mutating).map((action) => ({ ...action }));
    },
    listMutatingEnabled() {
      return registry.filter((action) => action.enabled && action.mutating).map((action) => ({ ...action }));
    },
    summarizeEnabledByRisk() {
      return registry.reduce((acc, action) => {
        if (!action.enabled) {
          return acc;
        }
        const risk = action.riskLevel || "unknown";
        if (!acc[risk]) {
          acc[risk] = 0;
        }
        acc[risk] += 1;
        return acc;
      }, {});
    }
  };

  // src/FBInspector/core/actions/policy.js
  var basePolicy = {
    phase3ActionsEnabled: false,
    allowMutatingActions: false,
    allowHighRiskActions: false,
    allowedActionIds: []
  };
  var buildDenied = (reasonCode, reason) => ({
    allowed: false,
    reasonCode,
    reason
  });
  var actionPolicy = {
    evaluate(action, context = {}, policy = basePolicy) {
      if (!action) {
        return buildDenied("ACTION_NOT_FOUND", "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E \u0432 \u0440\u0435\u0435\u0441\u0442\u0440\u0435.");
      }
      if (!policy.phase3ActionsEnabled) {
        return buildDenied("PHASE3_ACTIONS_DISABLED", "Phase 3 actions \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u043F\u043E\u043B\u0438\u0442\u0438\u043A\u043E\u0439 \u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E\u0441\u0442\u0438.");
      }
      if (Array.isArray(policy.allowedActionIds) && policy.allowedActionIds.length > 0 && !policy.allowedActionIds.includes(action.id)) {
        return buildDenied("ACTION_NOT_ALLOWED", "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u043D\u0435 \u0432\u0445\u043E\u0434\u0438\u0442 \u0432 allowlist \u0442\u0435\u043A\u0443\u0449\u0435\u0439 policy-\u043A\u043E\u043D\u0444\u0438\u0433\u0443\u0440\u0430\u0446\u0438\u0438.");
      }
      if (action.requiresAdAccount && !context.selectedAdAccountId) {
        return buildDenied("AD_ACCOUNT_REQUIRED", "\u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u0432\u044B\u0431\u0440\u0430\u0442\u044C ad account \u043F\u0435\u0440\u0435\u0434 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u0435\u043C \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F.");
      }
      if (action.mutating && !policy.allowMutatingActions) {
        return buildDenied("MUTATING_ACTIONS_DISABLED", "Mutating actions \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u044B. \u0412\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u043F\u0435\u0440\u0435\u043A\u043B\u044E\u0447\u0430\u0442\u0435\u043B\u044C \u0434\u043B\u044F \u0438\u0437\u043C\u0435\u043D\u044F\u044E\u0449\u0438\u0445 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439.");
      }
      if (action.riskLevel === "high" && !policy.allowHighRiskActions) {
        return buildDenied("HIGH_RISK_BLOCKED", "\u0412\u044B\u0441\u043E\u043A\u043E\u0440\u0438\u0441\u043A\u043E\u0432\u044B\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u043F\u043E\u043B\u0438\u0442\u0438\u043A\u043E\u0439 \u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E\u0441\u0442\u0438.");
      }
      return {
        allowed: true,
        reasonCode: "ALLOWED",
        reason: "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u043E \u043F\u043E\u043B\u0438\u0442\u0438\u043A\u043E\u0439."
      };
    }
  };
  var summarizePolicy = (policy = basePolicy) => ({
    phase3ActionsEnabled: Boolean(policy.phase3ActionsEnabled),
    allowMutatingActions: Boolean(policy.allowMutatingActions),
    allowHighRiskActions: Boolean(policy.allowHighRiskActions),
    allowlistSize: Array.isArray(policy.allowedActionIds) ? policy.allowedActionIds.length : 0
  });
  var requiresExplicitConfirmation = (action) => Boolean(action?.mutating || action?.destructive);

  // src/FBInspector/core/actions/audit.js
  var nowIso = () => (/* @__PURE__ */ new Date()).toISOString();
  var summarizeContext = (context = {}) => ({
    selectedAdAccountId: context.selectedAdAccountId || null,
    selectedBusinessId: context.selectedBusinessId || null
  });
  var actionAudit = {
    createEntry({ stage, actionId, status, context = {}, details = {} }) {
      return {
        ts: nowIso(),
        stage,
        actionId,
        status,
        context: summarizeContext(context),
        details
      };
    }
  };

  // src/FBInspector/core/actions/pipeline.js
  var needsConfirmation = (action, context = {}) => {
    if (!requiresExplicitConfirmation(action)) {
      return false;
    }
    return !context.confirmed;
  };
  var actionPipeline = {
    async run({ actionId, context = {}, policy, logger: logger2, execute }) {
      const startedAt = Date.now();
      const action = actionsRegistry.getById(actionId);
      logger2(actionAudit.createEntry({
        stage: "resolve",
        actionId,
        status: action ? "ok" : "error",
        context,
        details: { found: Boolean(action) }
      }));
      const decision = actionPolicy.evaluate(action, context, policy);
      logger2(actionAudit.createEntry({
        stage: "policy",
        actionId,
        status: decision.allowed ? "ok" : "blocked",
        context,
        details: decision
      }));
      if (!decision.allowed) {
        return {
          ok: false,
          stage: "policy",
          reasonCode: decision.reasonCode,
          reason: decision.reason
        };
      }
      const precheck = {
        enabled: Boolean(action?.enabled),
        reason: action?.enabled ? "Action \u043F\u043E\u043C\u0435\u0447\u0435\u043D \u043A\u0430\u043A enabled." : "Action \u043E\u0442\u043A\u043B\u044E\u0447\u0451\u043D \u0432 registry."
      };
      logger2(actionAudit.createEntry({
        stage: "precheck",
        actionId,
        status: precheck.enabled ? "ok" : "blocked",
        context,
        details: precheck
      }));
      if (!precheck.enabled) {
        return {
          ok: false,
          stage: "precheck",
          reasonCode: "ACTION_DISABLED",
          reason: "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u043E \u0432 registry."
        };
      }
      const inputValidation = validateActionInput(actionId, context.actionInput || {});
      logger2(actionAudit.createEntry({
        stage: "input",
        actionId,
        status: inputValidation.ok ? "ok" : "blocked",
        context,
        details: inputValidation
      }));
      if (!inputValidation.ok) {
        return {
          ok: false,
          stage: "input",
          reasonCode: "INVALID_ACTION_INPUT",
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
          if (typeof execute === "function") {
            dryRunResult = await execute(action, normalizedContext, { dryRun: true });
          } else {
            dryRunResult = {
              mode: "dry_run",
              message: "Preview \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D: execution handler \u043D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u043D."
            };
          }
        } catch (error) {
          logger2(actionAudit.createEntry({
            stage: "dry_run",
            actionId,
            status: "error",
            context: normalizedContext,
            details: {
              message: error?.message || "\u041E\u0448\u0438\u0431\u043A\u0430 dry-run",
              raw: error
            }
          }));
          return {
            ok: false,
            stage: "dry_run",
            reasonCode: "DRY_RUN_ERROR",
            reason: error?.message || "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F"
          };
        }
        logger2(actionAudit.createEntry({
          stage: "dry_run",
          actionId,
          status: "ok",
          context: normalizedContext,
          details: dryRunResult
        }));
      }
      const confirmRequired = needsConfirmation(action, normalizedContext);
      const confirmResult = {
        required: confirmRequired,
        confirmed: !confirmRequired,
        mode: confirmRequired ? "manual_required" : shouldDryRun ? "auto_after_dry_run" : "auto_confirm_read_only"
      };
      logger2(actionAudit.createEntry({
        stage: "confirm",
        actionId,
        status: confirmResult.confirmed ? "ok" : "blocked",
        context: normalizedContext,
        details: confirmResult
      }));
      if (!confirmResult.confirmed) {
        return {
          ok: false,
          stage: "confirm",
          reasonCode: "CONFIRMATION_REQUIRED",
          reason: "\u0414\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u044F\u0432\u043D\u043E\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u0435 \u043F\u043E\u0441\u043B\u0435 preview.",
          preview: dryRunResult?.preview || dryRunResult || null
        };
      }
      let executionResult = null;
      try {
        if (typeof execute === "function") {
          executionResult = await execute(action, normalizedContext, { dryRun: false });
        } else {
          executionResult = {
            mode: "dry_run",
            message: "Execution handler \u043D\u0435 \u043F\u0435\u0440\u0435\u0434\u0430\u043D. \u0412\u044B\u043F\u043E\u043B\u043D\u0435\u043D dry-run."
          };
        }
      } catch (error) {
        logger2(actionAudit.createEntry({
          stage: "execution",
          actionId,
          status: "error",
          context: normalizedContext,
          details: {
            message: error?.message || "\u041E\u0448\u0438\u0431\u043A\u0430 execution handler",
            raw: error
          }
        }));
        return {
          ok: false,
          stage: "execution",
          reasonCode: "EXECUTION_ERROR",
          reason: error?.message || "\u041E\u0448\u0438\u0431\u043A\u0430 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u044F \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F"
        };
      }
      logger2(actionAudit.createEntry({
        stage: "execution",
        actionId,
        status: "ok",
        context: normalizedContext,
        details: executionResult
      }));
      return {
        ok: true,
        stage: "execution",
        message: executionResult?.message || "Pipeline \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D \u0443\u0441\u043F\u0435\u0448\u043D\u043E.",
        durationMs: Math.max(0, Date.now() - startedAt),
        result: executionResult
      };
    }
  };

  // src/FBInspector/core/actions/executors.js
  var createActionExecutors = ({ modules, accessToken, context, logDebug }) => {
    const {
      accountsModule: accountsModule2,
      billingModule: billingModule2,
      businessesModule: businessesModule2,
      pagesModule: pagesModule2,
      adsModule: adsModule2,
      diagnosticsModule: diagnosticsModule2
    } = modules;
    return {
      "accounts.load_snapshot": async () => accountsModule2.load({ accessToken }),
      "accounts.rename": async (_action, actionContext, { dryRun = false } = {}) => {
        const input = actionContext.actionInput || {};
        if (dryRun) {
          const preview2 = await accountsModule2.previewRename({
            accessToken,
            context: actionContext,
            actionInput: input
          });
          return {
            ok: true,
            preview: preview2,
            rows: [preview2],
            message: "Preview \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u043D\u0438\u044F \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043B\u0435\u043D."
          };
        }
        const preview = await accountsModule2.previewRename({
          accessToken,
          context: actionContext,
          actionInput: input
        });
        if (!preview.willChange) {
          return {
            ok: true,
            rows: [preview],
            warnings: ["\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442 \u0441 \u0442\u0435\u043A\u0443\u0449\u0438\u043C, \u0437\u0430\u043F\u0440\u043E\u0441 \u043A API \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u043B\u0441\u044F."],
            message: "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439 \u043D\u0435\u0442: \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0443\u0436\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442."
          };
        }
        const result = await accountsModule2.renameAccount({
          accessToken,
          context: actionContext,
          actionInput: { ...input, previousName: preview.currentName }
        });
        return {
          ok: true,
          rows: [result],
          message: `Ad account \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u043D: \xAB${preview.currentName}\xBB \u2192 \xAB${result.name}\xBB.`
        };
      },
      "billing.load_snapshot": async () => billingModule2.load({ accessToken, context, logDebug }),
      "businesses.load_snapshot": async () => businessesModule2.load({ accessToken }),
      "pages.load_snapshot": async () => pagesModule2.load({ accessToken }),
      "ads.load_snapshot": async () => adsModule2.load({ accessToken, context, logDebug }),
      "diagnostics.load_snapshot": async () => diagnosticsModule2.load({ accessToken })
    };
  };
  var runActionExecutor = async ({
    actionId,
    executors = {},
    action = null,
    context = {},
    dryRun = false
  } = {}) => {
    const executeHandler = executors[actionId];
    if (typeof executeHandler !== "function") {
      return {
        ok: false,
        rows: [],
        warnings: ["\u0414\u043B\u044F \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442 execution handler."]
      };
    }
    const result = await executeHandler(action, context, { dryRun });
    if (result && typeof result === "object" && "ok" in result) {
      return result;
    }
    const rows = Array.isArray(result) ? result : [];
    return {
      ok: true,
      rows
    };
  };

  // src/FBInspector/core/actions/phase3-config.js
  var SAFE_READONLY_ACTION_IDS = [
    "accounts.load_snapshot",
    "billing.load_snapshot",
    "businesses.load_snapshot",
    "pages.load_snapshot",
    "diagnostics.load_snapshot",
    "ads.load_snapshot"
  ];
  var MUTATING_ACTION_IDS = [
    "accounts.rename"
  ];
  var STARTUP_READONLY_ACTION_IDS = [
    "accounts.load_snapshot",
    "billing.load_snapshot"
  ];
  var buildPhase3Policy = ({
    phase3ActionsEnabled = false,
    phase3MutatingActionsEnabled = false
  } = {}) => {
    const allowedActionIds = phase3ActionsEnabled ? [...SAFE_READONLY_ACTION_IDS] : [];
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

  // src/FBInspector/core/actions/preview-format.js
  var formatActionPreviewMessage = (actionId, preview) => {
    if (!preview) {
      return "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F.";
    }
    if (actionId === "accounts.rename") {
      if (!preview.willChange) {
        return `\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0443\u0436\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442: \xAB${preview.currentName}\xBB. \u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u0435 \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442 \u0437\u0430\u043F\u0440\u043E\u0441.`;
      }
      return [
        "\u0411\u0443\u0434\u0435\u0442 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043E \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u043D\u0438\u0435 ad account:",
        `ID: ${preview.accountId}`,
        `\u0422\u0435\u043A\u0443\u0449\u0435\u0435: \xAB${preview.currentName}\xBB`,
        `\u041D\u043E\u0432\u043E\u0435: \xAB${preview.newName}\xBB`
      ].join("\n");
    }
    return JSON.stringify(preview, null, 2);
  };

  // src/FBInspector/index.js
  var phase2Modules = [
    accountsModule,
    businessesModule,
    pagesModule,
    billingModule,
    adsModule,
    diagnosticsModule
  ];
  var STORAGE_KEYS = {
    selectedTab: "selected_tab",
    selectedContext: "selected_context",
    actionsEnabled: "actions_enabled",
    mutatingActionsEnabled: "mutating_actions_enabled"
  };
  var buildRuntimePolicy = (shell) => buildPhase3Policy({
    phase3ActionsEnabled: shell.isActionsEnabled(),
    phase3MutatingActionsEnabled: shell.isMutatingActionsEnabled()
  });
  var mountStyles = () => {
    const style = document.createElement("style");
    style.id = FBINSPECTOR_STYLE_ID;
    style.textContent = baseStyles;
    document.head.appendChild(style);
    return style;
  };
  var mountRoot = () => {
    const root = document.createElement("div");
    root.id = FBINSPECTOR_ROOT_ID;
    document.body.appendChild(root);
    return root;
  };
  var buildActionResult = ({ mode = "read_only", rows = [], warnings = [], message = "", startedAt = 0 }) => ({
    mode,
    rows: Array.isArray(rows) ? rows : [],
    loadedItems: Array.isArray(rows) ? rows.length : 0,
    durationMs: startedAt ? Math.max(0, Date.now() - startedAt) : 0,
    warnings,
    message
  });
  var applyPipelineResult = (shell, result, moduleId = "default") => {
    shell.hideActionConfirm();
    const viewContext = shell.getContext();
    if (!result.ok) {
      shell.appendLog(logger.warning(`Action pipeline: ${result.reason}`));
      shell.setActionState(`Controlled Actions: ${result.reason}`, "warning");
      if (result.reasonCode !== "CONFIRMATION_REQUIRED") {
        shell.renderRows([], { moduleId, context: viewContext });
      }
      return false;
    }
    const payload = result.result || {};
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    const count = payload.loadedItems ?? rows.length;
    const stateMessage = payload.message || `\u0417\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u043E \u0437\u0430\u043F\u0438\u0441\u0435\u0439: ${count}`;
    shell.renderRows(rows, { moduleId, context: viewContext });
    shell.appendLog(logger.info(`Action pipeline duration: ${result.durationMs}ms`));
    shell.appendLog(logger.success(payload.message || "Pipeline \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D \u0443\u0441\u043F\u0435\u0448\u043D\u043E."));
    if (!rows.length) {
      shell.appendLog(logger.warning("\u0414\u0430\u043D\u043D\u044B\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B, API \u0432\u0435\u0440\u043D\u0443\u043B \u043F\u0443\u0441\u0442\u043E\u0439 \u0441\u043F\u0438\u0441\u043E\u043A \u0431\u0435\u0437 \u043E\u0448\u0438\u0431\u043A\u0438"));
      shell.setActionState(`Controlled Actions: ${stateMessage} (\u043F\u0443\u0441\u0442\u043E)`, "warning");
    } else {
      shell.setActionState(`Controlled Actions: ${stateMessage} (${count})`, "info");
    }
    if (Array.isArray(payload.warnings) && payload.warnings.length) {
      payload.warnings.forEach((warning) => {
        shell.appendLog(logger.warning(warning));
      });
    }
    return true;
  };
  var selectStartupActionId = (context = {}, enabledActions = []) => {
    const startupActions = enabledActions.filter((action) => STARTUP_READONLY_ACTION_IDS.includes(action.id) && !action.mutating);
    if (!startupActions.length) {
      return null;
    }
    if (context.selectedAdAccountId && startupActions.some((action) => action.id === "billing.load_snapshot")) {
      return "billing.load_snapshot";
    }
    if (startupActions.some((action) => action.id === "accounts.load_snapshot")) {
      return "accounts.load_snapshot";
    }
    return startupActions[0].id;
  };
  var getAllowedActionsForPolicy = (enabledActions = [], policy = {}) => {
    if (!policy.allowedActionIds?.length) {
      return [];
    }
    return enabledActions.filter((action) => policy.allowedActionIds.includes(action.id));
  };
  var getActionMetadata = (action) => ({
    id: action.id,
    module: action.module,
    enabled: action.enabled,
    requiresAdAccount: action.requiresAdAccount,
    mutating: action.mutating,
    destructive: action.destructive,
    riskLevel: action.riskLevel
  });
  var formatActionStateMessage = ({ policySummary, startupActionId, enabledActions }) => {
    if (!policySummary.phase3ActionsEnabled) {
      return {
        tone: "warning",
        text: `Controlled Actions \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u044B (safe mode). Enabled \u0432 \u0440\u0435\u0435\u0441\u0442\u0440\u0435: ${enabledActions.length}.`
      };
    }
    if (!startupActionId) {
      return {
        tone: "warning",
        text: "Controlled Actions \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u044B, \u043D\u043E \u043D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0433\u043E startup action (\u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 enabled/allowlist)."
      };
    }
    return {
      tone: "info",
      text: `Controlled Actions \u0433\u043E\u0442\u043E\u0432\u044B: startup action ${startupActionId}.`
    };
  };
  var createInstance = () => {
    const style = mountStyles();
    const root = mountRoot();
    const token = authService.getAccessToken();
    const initialAdAccountId = authService.getCurrentAdAccountId();
    const storedContext = storage.get(STORAGE_KEYS.selectedContext, {});
    const storedTab = storage.get(STORAGE_KEYS.selectedTab, null);
    const storedActionsEnabled = storage.get(STORAGE_KEYS.actionsEnabled, false);
    const storedMutatingActionsEnabled = storage.get(STORAGE_KEYS.mutatingActionsEnabled, false);
    const loadModule = async (shell2, moduleId) => {
      const selectedModule = phase2Modules.find((item) => item.id === moduleId);
      if (!selectedModule) {
        shell2.appendLog(logger.warning(`\u041C\u043E\u0434\u0443\u043B\u044C ${moduleId} \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D`));
        return;
      }
      if (!token) {
        shell2.appendLog(logger.error("\u0422\u043E\u043A\u0435\u043D \u0434\u043E\u0441\u0442\u0443\u043F\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D. \u0417\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u0435 \u0441\u043A\u0440\u0438\u043F\u0442 \u0432 Ads Manager."));
        shell2.renderRows([], { moduleId, context: shell2.getContext() });
        return;
      }
      const context = shell2.getContext();
      shell2.appendLog(logger.info(`\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u0432\u043A\u043B\u0430\u0434\u043A\u0438: ${selectedModule.title}`));
      shell2.appendLog(logger.info(`\u041A\u043E\u043D\u0442\u0435\u043A\u0441\u0442: adAccount=${context.selectedAdAccountId || "\u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D"}, business=${context.selectedBusinessId || "\u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D"}`));
      if (selectedModule.requiresAccountContext && !context.selectedAdAccountId) {
        shell2.appendLog(logger.warning("\u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u0432\u044B\u0431\u0440\u0430\u0442\u044C ad account \u0434\u043B\u044F \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438 \u044D\u0442\u043E\u0439 \u0432\u043A\u043B\u0430\u0434\u043A\u0438."));
        shell2.renderRows([], { moduleId, context });
        return;
      }
      const logDebug = (message, meta = {}) => {
        shell2.appendLog(logger.info(`${message}: ${JSON.stringify(meta)}`));
      };
      try {
        const rows = await selectedModule.load({ accessToken: token, context, logDebug });
        shell2.renderRows(rows, { moduleId, context });
        if (!rows.length) {
          shell2.appendLog(logger.warning("\u0414\u0430\u043D\u043D\u044B\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B, API \u0432\u0435\u0440\u043D\u0443\u043B \u043F\u0443\u0441\u0442\u043E\u0439 \u0441\u043F\u0438\u0441\u043E\u043A \u0431\u0435\u0437 \u043E\u0448\u0438\u0431\u043A\u0438"));
        } else {
          shell2.appendLog(logger.success(`\u0417\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u043E \u0437\u0430\u043F\u0438\u0441\u0435\u0439: ${rows.length}`));
        }
      } catch (error) {
        const normalized = fbApi.normalizeError(error);
        shell2.appendLog(logger.error(`\u041E\u0448\u0438\u0431\u043A\u0430 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438 ${selectedModule.title}: ${normalized.message}`));
        shell2.appendLog(logger.error(`\u041E\u0431\u044A\u0435\u043A\u0442 \u043E\u0448\u0438\u0431\u043A\u0438: ${JSON.stringify(normalized.raw || error)}`));
        shell2.renderRows([], { moduleId, context });
      }
    };
    const runControlledAction = async (shell2, actionId, phase3Policy2, { confirmed = false } = {}) => {
      const actionMeta = actionsRegistry.getById(actionId);
      if (!token) {
        shell2.appendLog(logger.error("\u0422\u043E\u043A\u0435\u043D \u0434\u043E\u0441\u0442\u0443\u043F\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D. \u0417\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u0435 \u0441\u043A\u0440\u0438\u043F\u0442 \u0432 Ads Manager."));
        shell2.renderRows([], { moduleId: actionMeta?.module || "default", context: shell2.getContext() });
        return false;
      }
      const context = {
        ...shell2.getContext(),
        actionInput: shell2.getActionInput(actionId),
        confirmed: Boolean(confirmed)
      };
      shell2.setActionRunnerState({ disabled: true, label: "\u041E\u0431\u0440\u0430\u0431\u043E\u0442\u043A\u0430..." });
      try {
        const result = await actionPipeline.run({
          actionId,
          context,
          policy: phase3Policy2,
          logger: (auditEntry) => shell2.appendLog(logger.info(`Action audit: ${JSON.stringify(auditEntry)}`)),
          execute: async (action, actionContext, { dryRun = false } = {}) => {
            const logDebug = (message, meta = {}) => {
              shell2.appendLog(logger.info(`${message}: ${JSON.stringify(meta)}`));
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
                mode: dryRun ? "dry_run" : "mutating",
                rows: execution.rows,
                warnings: execution.warnings,
                message: execution.message || `${action.title || action.id} \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D.`,
                startedAt,
                preview: execution.preview
              });
            }
            return buildActionResult({
              mode: "dry_run",
              rows: execution.rows,
              warnings: execution.warnings,
              message: "Execution handler \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D.",
              startedAt
            });
          }
        });
        if (!result.ok && result.reasonCode === "CONFIRMATION_REQUIRED") {
          const previewPayload = result.preview?.preview || result.preview;
          shell2.appendLog(logger.info(`Action preview: ${JSON.stringify(previewPayload)}`));
          if (previewPayload) {
            shell2.renderRows([previewPayload], { moduleId: actionMeta?.module, context });
          }
          shell2.showActionConfirm({
            title: "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435",
            message: formatActionPreviewMessage(actionId, previewPayload),
            confirmLabel: "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u0438 \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C",
            cancelLabel: "\u041E\u0442\u043C\u0435\u043D\u0430",
            onConfirm: () => runControlledAction(shell2, actionId, phase3Policy2, { confirmed: true }),
            onCancel: () => shell2.appendLog(logger.warning("Mutating action \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u043E \u043E\u043F\u0435\u0440\u0430\u0442\u043E\u0440\u043E\u043C."))
          });
          shell2.setActionState("Controlled Actions: \u043E\u0436\u0438\u0434\u0430\u0435\u0442 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F (preview \u0433\u043E\u0442\u043E\u0432).", "warning");
          return false;
        }
        return applyPipelineResult(shell2, result, actionMeta?.module);
      } finally {
        shell2.setActionRunnerState({ disabled: false, label: "\u0417\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C" });
      }
    };
    const executeAllControlledActions = async (shell2, actionIds = []) => {
      if (!actionIds.length) {
        shell2.appendLog(logger.warning("\u041D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0445 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 \u0434\u043B\u044F batch \u0437\u0430\u043F\u0443\u0441\u043A\u0430."));
        return;
      }
      shell2.appendLog(logger.info(`Batch \u0437\u0430\u043F\u0443\u0441\u043A safe actions: ${actionIds.length}`));
      for (const actionId of actionIds) {
        shell2.appendLog(logger.info(`Batch action start: ${actionId}`));
        await runControlledAction(shell2, actionId, buildRuntimePolicy(shell2));
      }
      shell2.appendLog(logger.success("Batch \u0437\u0430\u043F\u0443\u0441\u043A safe actions \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D."));
    };
    let refreshActionOptions = () => {
    };
    const shell = createShell({
      root,
      tabs: phase2Modules,
      initialContext: {
        selectedAdAccountId: storedContext?.selectedAdAccountId || "",
        selectedBusinessId: storedContext?.selectedBusinessId || ""
      },
      initialTabId: storedTab,
      onPolicyChange: () => refreshActionOptions(),
      onContextChange: (nextContext) => {
        storage.set(STORAGE_KEYS.selectedContext, {
          selectedAdAccountId: nextContext.selectedAdAccountId,
          selectedBusinessId: nextContext.selectedBusinessId
        });
        if (typeof nextContext.phase3ActionsEnabled === "boolean") {
          storage.set(STORAGE_KEYS.actionsEnabled, nextContext.phase3ActionsEnabled);
        }
        if (typeof nextContext.phase3MutatingActionsEnabled === "boolean") {
          storage.set(STORAGE_KEYS.mutatingActionsEnabled, nextContext.phase3MutatingActionsEnabled);
        }
      },
      onSelect: (moduleId) => {
        storage.set(STORAGE_KEYS.selectedTab, moduleId);
        loadModule(shell, moduleId);
      }
    });
    shell.appendLog(logger.info("Shell \u0441\u043C\u043E\u043D\u0442\u0438\u0440\u043E\u0432\u0430\u043D"));
    if (!storedContext?.selectedAdAccountId && initialAdAccountId) {
      shell.appendLog(logger.info("\u0410\u0432\u0442\u043E\u043F\u043E\u0434\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 ad account \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u0430: \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0430\u043A\u043A\u0430\u0443\u043D\u0442 \u0432\u0440\u0443\u0447\u043D\u0443\u044E \u043F\u0440\u0438 \u043D\u0435\u043E\u0431\u0445\u043E\u0434\u0438\u043C\u043E\u0441\u0442\u0438."));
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
    shell.appendLog(logger.info(`Phase 3 foundation: \u0437\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 ${registeredActions.length}`));
    shell.appendLog(logger.info(`Phase 3 foundation: enabled \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 ${enabledActions.length}`));
    shell.appendLog(logger.info(`Phase 3 foundation: read-only enabled \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 ${readonlyEnabledActions.length}`));
    shell.appendLog(logger.info(`Phase 3 foundation: mutating enabled \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 ${actionsRegistry.listMutatingEnabled().length}`));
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
        shell.appendLog(logger.warning("\u041D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u043E \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u0434\u043B\u044F \u0437\u0430\u043F\u0443\u0441\u043A\u0430."));
        return;
      }
      runControlledAction(shell, selectedActionId, buildRuntimePolicy(shell));
    });
    shell.setRunAllActionsRunner(() => {
      const runtimePolicy = buildRuntimePolicy(shell);
      const batchActionIds = getAllowedActionsForPolicy(enabledActions, runtimePolicy).filter((item) => !item.destructive && !item.mutating).map((item) => item.id);
      executeAllControlledActions(shell, batchActionIds);
    });
    const initialTabId = shell.initialTabId || phase2Modules[0].id;
    const bootstrap = async () => {
      let skipInitialTabLoad = false;
      if (!phase3Policy.phase3ActionsEnabled) {
        shell.appendLog(logger.warning("Controlled actions \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E. \u0414\u043B\u044F \u0437\u0430\u043F\u0443\u0441\u043A\u0430 \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435 policy flag phase3ActionsEnabled."));
      } else if (startupActionId) {
        skipInitialTabLoad = await runControlledAction(shell, startupActionId, phase3Policy);
      } else {
        shell.appendLog(logger.warning("\u041D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0445 enabled controlled actions \u0434\u043B\u044F startup pipeline."));
        shell.setActionState("Controlled Actions: \u043D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0445 startup action.", "warning");
      }
      if (!skipInitialTabLoad) {
        await loadModule(shell, initialTabId);
      }
    };
    bootstrap();
    return {
      destroy() {
        shell.appendLog(logger.warning("Destroy \u0432\u044B\u0437\u0432\u0430\u043D, \u0432\u044B\u043F\u043E\u043B\u043D\u044F\u044E cleanup"));
        shell.destroy();
        safeRemoveNode(root);
        safeRemoveNode(style);
        if (window[FBINSPECTOR_INSTANCE_KEY] === this) {
          delete window[FBINSPECTOR_INSTANCE_KEY];
        }
      }
    };
  };
  var launch = () => {
    const existing = window[FBINSPECTOR_INSTANCE_KEY];
    if (existing && typeof existing.destroy === "function") {
      existing.destroy();
    }
    const instance = createInstance();
    window[FBINSPECTOR_INSTANCE_KEY] = instance;
    return instance;
  };
  launch();
})();
