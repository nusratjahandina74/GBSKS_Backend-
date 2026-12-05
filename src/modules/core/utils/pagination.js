// Shared pagination helpers for the Core API. 20 items per page by default
// (owner standard for every table view).
export const DEFAULT_PAGE_SIZE = 20;

export const parsePagination = (query = {}, defaultLimit = DEFAULT_PAGE_SIZE) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
};

export const buildPage = (items, total, page, limit) => ({
  items,
  total,
  page,
  limit,
  pages: Math.ceil(total / limit) || 1,
  hasNext: page * limit < total,
  hasPrev: page > 1,
});
