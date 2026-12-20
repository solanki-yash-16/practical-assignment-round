'use client';

import { Search, X } from 'lucide-react';

export interface FilterConfig {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}

interface SearchFilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  placeholder?: string;
  filters?: FilterConfig[];
}

/**
 * Reusable search input (with X clear button) and filter dropdowns.
 */
export function SearchFilterBar({
  searchValue,
  onSearchChange,
  placeholder = 'Search...',
  filters = [],
}: SearchFilterBarProps) {
  return (
    <div className="flex flex-wrap gap-3">
      <div className="relative w-full sm:flex-1 sm:min-w-[220px]">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
        <input
          type="text"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-stone-300 bg-white pl-10 pr-9 py-2 text-sm focus:border-orange-500 focus:outline-none"
        />
        {searchValue && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {filters.map((f) => (
        <select
          key={f.id}
          value={f.value}
          onChange={(e) => f.onChange(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm"
        >
          {f.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}

interface PaginationBarProps {
  page: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}

/**
 * Reusable pagination bar with Prev/Next controls, page indicator, and optional page-size selector.
 */
export function PaginationBar({
  page,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-500">
      <div className="flex items-center gap-3">
        <span>
          Showing <strong>{start}–{end}</strong> of <strong>{totalItems}</strong> · Page{' '}
          {safePage} of {totalPages}
        </span>
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Rows per page"
            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
          >
            {[5, 10, 25].map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
            safePage <= 1
              ? 'border border-stone-200 bg-stone-100 text-slate-400 cursor-not-allowed'
              : 'bg-slate-900 text-white hover:bg-orange-600 shadow-xs'
          }`}
        >
          Prev
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
            safePage >= totalPages
              ? 'border border-stone-200 bg-stone-100 text-slate-400 cursor-not-allowed'
              : 'bg-orange-600 text-white hover:bg-orange-700 shadow-xs'
          }`}
        >
          Next
        </button>
      </div>
    </div>
  );
}
