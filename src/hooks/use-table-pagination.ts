import { useEffect, useMemo, useState } from "react";

const DEFAULT_PAGE_SIZE = 10;

export function useTablePagination<T>(items: T[]) {
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSizeState] = useState(DEFAULT_PAGE_SIZE);
  const pageCount = Math.ceil(items.length / pageSize);
  const currentPage = Math.min(pageIndex, Math.max(0, pageCount - 1));
  const pageItems = useMemo(
    () => items.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
    [items, currentPage, pageSize],
  );

  useEffect(() => {
    if (pageIndex !== currentPage) setPageIndex(currentPage);
  }, [pageIndex, currentPage]);

  const setPage = (nextPage: number) => {
    setPageIndex(Math.min(Math.max(0, nextPage), Math.max(0, pageCount - 1)));
  };
  const setPageSize = (nextPageSize: number) => {
    setPageSizeState(nextPageSize);
    setPageIndex(0);
  };

  return {
    pageItems,
    pageIndex: currentPage,
    pageSize,
    pageCount,
    totalItems: items.length,
    startItem: items.length === 0 ? 0 : currentPage * pageSize + 1,
    endItem: Math.min((currentPage + 1) * pageSize, items.length),
    setPage,
    setPageSize,
    resetPage: () => setPageIndex(0),
  };
}
