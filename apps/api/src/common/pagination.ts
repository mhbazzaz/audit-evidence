export function parsePage(query: { page?: string; pageSize?: string }) {
  const requested = Number(query.page);
  const size = Number(query.pageSize);
  const pageSize = Number.isSafeInteger(size) && size > 0 ? Math.min(100, size) : 25;
  const page = Number.isSafeInteger(requested) && requested > 0 && requested * pageSize <= 2147483647 ? requested : 1;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function pageResult<T>(items: T[], total: number, page: number, pageSize: number) {
  return {
    items,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize) || 1),
  };
}
