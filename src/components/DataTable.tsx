'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, RotateCcw } from 'lucide-react';
import { PaginationBar, SearchFilterBar } from '@/components/SearchFilterBar';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cellClassName?: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export interface DataTableFilter<T> {
  id: string;
  allLabel: string;
  options: Array<{ value: string; label: string }>;
  match: (row: T, selectedValue: string) => boolean;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  emptyMessage?: string;
  searchPlaceholder?: string;
  getSearchText?: (row: T) => string;
  filters?: DataTableFilter<T>[];
  paginated?: boolean;
  defaultPageSize?: number;
}

/**
 * All-in-one reusable responsive DataTable with built-in search (X clear),
 * dropdown filters, column sorting (asc/desc), pagination, and empty-state fallback.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage = 'No data found.',
  searchPlaceholder,
  getSearchText,
  filters = [],
  paginated = false,
  defaultPageSize = 5,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && getSearchText && !getSearchText(row).toLowerCase().includes(q)) {
        return false;
      }
      for (const f of filters) {
        const selected = filterValues[f.id] || 'all';
        if (selected !== 'all' && !f.match(row, selected)) {
          return false;
        }
      }
      return true;
    });
  }, [rows, search, getSearchText, filters, filterValues]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return filteredRows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filteredRows;
    const getter = col.sortValue;
    return [...filteredRows].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      return sortDir === 'asc'
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
  }, [filteredRows, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = paginated
    ? sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize)
    : sortedRows;

  const hasActiveFilters =
    search.trim().length > 0 ||
    Object.values(filterValues).some((v) => v && v !== 'all') ||
    sortKey !== null;

  function handleResetAll() {
    setSearch('');
    setFilterValues({});
    setSortKey(null);
    setSortDir('asc');
    setPage(1);
  }

  function handleSort(key: string) {
    if (sortKey === key) {
      if (sortDir === 'asc') {
        setSortDir('desc');
      } else {
        setSortKey(null);
        setSortDir('asc');
      }
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  }

  return (
    <div className="space-y-4">
      {(getSearchText || filters.length > 0 || hasActiveFilters) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {(getSearchText || filters.length > 0) && (
            <div className="flex-1 min-w-0">
              <SearchFilterBar
                searchValue={search}
                onSearchChange={(val) => {
                  setSearch(val);
                  setPage(1);
                }}
                placeholder={searchPlaceholder || 'Search...'}
                filters={filters.map((f) => ({
                  id: f.id,
                  value: filterValues[f.id] || 'all',
                  onChange: (val) => {
                    setFilterValues((prev) => ({ ...prev, [f.id]: val }));
                    setPage(1);
                  },
                  options: [{ value: 'all', label: f.allLabel }, ...f.options],
                }))}
              />
            </div>
          )}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetAll}
              className="ml-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-orange-400 hover:text-orange-600 transition-colors shrink-0 cursor-pointer self-end sm:self-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className="px-4 py-3">
                  {col.sortValue ? (
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors"
                    >
                      <span>{col.header}</span>
                      {sortKey === col.key ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="h-3.5 w-3.5 text-orange-600" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 text-orange-600" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => (
                <tr key={getRowKey(row)} className="hover:bg-orange-50/60 transition-colors">
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={col.cellClassName || 'px-4 py-3.5'}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {paginated && (
        <PaginationBar
          page={safePage}
          totalItems={sortedRows.length}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}
