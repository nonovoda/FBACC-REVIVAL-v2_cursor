import { getModuleView } from './module-views.js';
import { applyDataFilters, collectFilterOptions } from './data-filters.js';
import { createDataToolbar } from './data-toolbar.js';
import { downloadTextFile, rowsToCsv, rowsToJson } from '../core/export.js';
import { copyToClipboard } from '../core/utils.js';

const blockTag = 'd' + 'iv';

export const createDataView = ({ root, onLog }) => {
  const container = document.createElement(blockTag);
  container.setAttribute('data-role', 'data-view');
  root.appendChild(container);

  const toolbarRoot = document.createElement(blockTag);
  const tableRoot = document.createElement(blockTag);
  const jsonRoot = document.createElement('pre');
  jsonRoot.hidden = true;
  jsonRoot.style.cssText = [
    'margin-top:8px',
    'background:#0b1210',
    'border:1px solid #22372f',
    'border-radius:10px',
    'padding:8px',
    'min-height:80px',
    'max-height:200px',
    'overflow:auto',
    'font-size:12px',
    'color:#e8fff0',
    'font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace'
  ].join(';');

  container.appendChild(toolbarRoot);
  container.appendChild(tableRoot);
  container.appendChild(jsonRoot);

  let allRows = [];
  let filteredRows = [];
  let moduleId = 'default';
  let context = {};

  const tableWrap = document.createElement(blockTag);
  tableWrap.style.cssText = 'overflow:auto;max-height:260px;border:1px solid #22372f;border-radius:10px;background:#0b1210;';
  const tableEl = document.createElement('table');
  tableEl.style.cssText = 'width:100%;border-collapse:collapse;font-size:12px;color:#e8fff0;';
  tableWrap.appendChild(tableEl);
  tableRoot.appendChild(tableWrap);

  const emptyEl = document.createElement(blockTag);
  emptyEl.style.cssText = 'padding:10px;font-size:12px;color:#99b3a6;';
  emptyEl.textContent = 'Нет данных для отображения';
  tableRoot.appendChild(emptyEl);

  const log = (level, message) => {
    if (typeof onLog === 'function') {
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
        log('warning', 'Экспорт JSON: нет данных после фильтрации.');
        return;
      }
      downloadTextFile({
        filename: `fbinspector-${moduleId}.json`,
        content: rowsToJson(filteredRows),
        mimeType: 'application/json;charset=utf-8'
      });
      log('success', `Экспорт JSON: ${filteredRows.length} записей.`);
    },
    onExportCsv: () => {
      const view = getView();
      if (!filteredRows.length) {
        log('warning', 'Экспорт CSV: нет данных после фильтрации.');
        return;
      }
      downloadTextFile({
        filename: `fbinspector-${moduleId}.csv`,
        content: rowsToCsv(filteredRows, view.columns),
        mimeType: 'text/csv;charset=utf-8'
      });
      log('success', `Экспорт CSV: ${filteredRows.length} записей.`);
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
    const td = document.createElement('td');
    td.style.cssText = 'padding:6px;border-bottom:1px solid #22372f;vertical-align:top;';
    const actionsWrap = document.createElement(blockTag);
    actionsWrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';

    view.rowActions.forEach((action) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = action.label;
      btn.style.cssText = 'background:#121f1b;border:1px solid #2f4a40;border-radius:6px;padding:3px 6px;color:#c7e0d2;font-size:11px;cursor:pointer;';
      btn.addEventListener('click', async () => {
        if (action.type === 'copy') {
          const value = action.getValue(row, context);
          const ok = await copyToClipboard(value);
          log(ok ? 'success' : 'warning', ok ? `Скопировано: ${value}` : 'Не удалось скопировать значение.');
          return;
        }

        if (action.type === 'link') {
          const url = action.getUrl(row, context);
          if (!url) {
            log('warning', 'Ссылка недоступна для этой записи.');
            return;
          }
          window.open(url, '_blank', 'noopener');
          log('info', `Открыта ссылка: ${url}`);
        }
      });
      actionsWrap.appendChild(btn);
    });

    td.appendChild(actionsWrap);
    return td;
  };

  const renderTable = () => {
    tableEl.innerHTML = '';
    const view = getView();
    const hasRows = filteredRows.length > 0;
    tableWrap.hidden = !hasRows;
    emptyEl.hidden = hasRows;
    emptyEl.textContent = allRows.length
      ? 'Нет записей по текущим фильтрам'
      : 'Нет данных для отображения';

    if (!hasRows) {
      return;
    }

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    view.columns.forEach((column) => {
      const th = document.createElement('th');
      th.textContent = column.label;
      th.style.cssText = 'text-align:left;padding:6px;border-bottom:1px solid #2f4a40;color:#c7e0d2;font-weight:600;position:sticky;top:0;background:#0b1210;';
      headRow.appendChild(th);
    });
    if (view.rowActions?.length) {
      const th = document.createElement('th');
      th.textContent = 'Действия';
      th.style.cssText = 'text-align:left;padding:6px;border-bottom:1px solid #2f4a40;color:#c7e0d2;font-weight:600;position:sticky;top:0;background:#0b1210;';
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    tableEl.appendChild(thead);

    const tbody = document.createElement('tbody');
    filteredRows.forEach((row, index) => {
      const tr = document.createElement('tr');
      view.columns.forEach((column) => {
        const td = document.createElement('td');
        td.textContent = column.format ? column.format(row, context) : (row[column.key] ?? '—');
        td.style.cssText = 'padding:6px;border-bottom:1px solid #22372f;vertical-align:top;';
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
    setData(rows = [], nextModuleId = 'default', nextContext = {}) {
      allRows = Array.isArray(rows) ? rows : [];
      moduleId = nextModuleId || 'default';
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
