const fieldStyle = 'background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px;color:#e8fff0;font-size:12px;';
const secondaryBtnStyle = 'background:#121f1b;border:1px solid #2f4a40;border-radius:9px;padding:8px 10px;color:#e8fff0;font-size:12px;cursor:pointer;';

export const createDataToolbar = ({ root, onChange, onExportJson, onExportCsv, onToggleJsonView }) => {
  const wrapper = document.createElement('div');
  wrapper.setAttribute('data-role', 'data-toolbar');
  wrapper.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-bottom:8px;';

  wrapper.innerHTML = `
    <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
      Поиск
      <input data-role="search-input" type="search" placeholder="ID, название, статус..." style="${fieldStyle}" />
    </label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <label style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
        Статус
        <select data-role="status-filter" style="${fieldStyle}"></select>
      </label>
      <label data-role="bm-filter-wrap" style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:#c7e0d2;">
        BM
        <select data-role="bm-filter" style="${fieldStyle}"></select>
      </label>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;">
      <button data-role="export-json-btn" type="button" style="${secondaryBtnStyle}">Экспорт JSON</button>
      <button data-role="export-csv-btn" type="button" style="${secondaryBtnStyle}">Экспорт CSV</button>
      <button data-role="toggle-json-btn" type="button" style="${secondaryBtnStyle}">Показать JSON</button>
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
    if (typeof onChange === 'function') {
      onChange(getFilterState());
    }
  };

  const getFilterState = () => ({
    search: searchInput.value.trim(),
    status: statusSelect.value,
    businessId: bmSelect.value
  });

  const setFilterOptions = ({ statuses = [], businesses = [] } = {}) => {
    statusSelect.innerHTML = '<option value="all">Все статусы</option>';
    statuses.forEach((status) => {
      const option = document.createElement('option');
      option.value = status;
      option.textContent = status;
      statusSelect.appendChild(option);
    });

    bmSelect.innerHTML = '<option value="all">Все BM</option>';
    businesses.forEach((item) => {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.label;
      bmSelect.appendChild(option);
    });

    bmWrap.style.display = businesses.length ? 'flex' : 'none';
  };

  const resetFilters = () => {
    searchInput.value = '';
    statusSelect.value = 'all';
    bmSelect.value = 'all';
    emitChange();
  };

  const setSummary = ({ visible = 0, total = 0 } = {}) => {
    summaryEl.textContent = `Показано: ${visible} из ${total}`;
  };

  const setJsonViewEnabled = (value) => {
    jsonViewEnabled = Boolean(value);
    toggleJsonBtn.textContent = jsonViewEnabled ? 'Скрыть JSON' : 'Показать JSON';
  };

  searchInput.addEventListener('input', emitChange);
  statusSelect.addEventListener('change', emitChange);
  bmSelect.addEventListener('change', emitChange);

  exportJsonBtn.addEventListener('click', () => {
    if (typeof onExportJson === 'function') {
      onExportJson();
    }
  });

  exportCsvBtn.addEventListener('click', () => {
    if (typeof onExportCsv === 'function') {
      onExportCsv();
    }
  });

  toggleJsonBtn.addEventListener('click', () => {
    jsonViewEnabled = !jsonViewEnabled;
    setJsonViewEnabled(jsonViewEnabled);
    if (typeof onToggleJsonView === 'function') {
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
