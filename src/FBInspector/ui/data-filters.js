export const collectFilterOptions = (rows = [], view) => {
  const statuses = new Set();
  const businesses = new Map();

  rows.forEach((row) => {
    const status = view.getStatus?.(row);
    if (status !== null && status !== undefined && status !== '') {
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

export const applyDataFilters = (rows = [], view, filterState = {}, context = {}) => {
  const query = String(filterState.search || '').trim().toLowerCase();
  const status = filterState.status || 'all';
  const businessId = filterState.businessId || 'all';

  return rows.filter((row) => {
    if (query && !view.getSearchText(row, context).includes(query)) {
      return false;
    }

    if (status !== 'all') {
      const rowStatus = view.getStatus?.(row);
      if (String(rowStatus ?? '') !== status) {
        return false;
      }
    }

    if (businessId !== 'all') {
      const rowBusinessId = view.getBusinessId?.(row);
      if (String(rowBusinessId ?? '') !== businessId) {
        return false;
      }
    }

    return true;
  });
};
