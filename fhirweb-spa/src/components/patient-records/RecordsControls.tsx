import React from 'react';
import { FilterField } from './RecordsQuery';

export const getPaginationPages = (totalPages: number, page: number): (number | '...')[] => {
  if (totalPages <= 7)
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages: (number | '...')[] = [];
  const delta = 1;
  const left = Math.max(2, page - delta);
  const right = Math.min(totalPages - 1, page + delta);
  pages.push(1);
  if (left > 2) pages.push('...');
  for (let i = left; i <= right; i++) pages.push(i);
  if (right < totalPages - 1) pages.push('...');
  pages.push(totalPages);
  return pages;
};

export const SortHeader: React.FC<{
  label: string;
  sortDir: 'asc' | 'desc';
  onToggle: () => void;
}> = ({ label, sortDir, onToggle }) => (
  <th
    className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer select-none hover:bg-gray-100 whitespace-nowrap"
    onClick={onToggle}
  >
    {label} {sortDir === 'desc' ? '↓' : '↑'}
  </th>
);

export const Pagination: React.FC<{
  total: number | undefined;
  page: number;
  pageSize: number;
  onChange: (page: number) => void;
  links?: Array<{ relation: string; url: string }>;
}> = ({ total, page, pageSize, onChange, links }) => {
  const [jumpInput, setJumpInput] = React.useState('');

  if (total === undefined || total === 0) return null;

  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;

  const hasPrev = links
    ? links.some((l) => l.relation === 'previous')
    : page > 1;
  const hasNext = links
    ? links.some((l) => l.relation === 'next')
    : page < totalPages;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  const handleJump = () => {
    const n = parseInt(jumpInput, 10);
    if (!isNaN(n) && n >= 1 && n <= totalPages) {
      onChange(n);
      setJumpInput('');
    }
  };

  const btnBase =
    'inline-flex items-center justify-center h-8 min-w-[2rem] px-2 rounded-md text-sm font-medium transition-colors focus:outline-none';
  const btnActive = `${btnBase} bg-blue-600 text-white shadow-sm`;
  const btnInactive = `${btnBase} text-gray-600 hover:bg-gray-100 border border-gray-200`;
  const btnDisabled = `${btnBase} text-gray-300 cursor-not-allowed border border-gray-100`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2 px-1">
      <span className="text-xs text-gray-500 whitespace-nowrap">
        Showing{' '}
        <span className="font-medium text-gray-700">
          {from}–{to}
        </span>{' '}
        of <span className="font-medium text-gray-700">{total}</span> records
      </span>

      <div className="flex items-center gap-1">
        <button
          className={hasPrev ? btnInactive : btnDisabled}
          onClick={() => hasPrev && onChange(1)}
          disabled={!hasPrev}
          title="First page"
        >
          «
        </button>
        <button
          className={hasPrev ? btnInactive : btnDisabled}
          onClick={() => hasPrev && onChange(page - 1)}
          disabled={!hasPrev}
          title="Previous page"
        >
          ‹
        </button>

        {getPaginationPages(totalPages, page).map((p, i) =>
          p === '...' ? (
            <span
              key={`ellipsis-${i}`}
              className="px-1 text-gray-400 text-sm select-none"
            >
              …
            </span>
          ) : (
            <button
              key={p}
              className={p === page ? btnActive : btnInactive}
              onClick={() => p !== page && onChange(p as number)}
            >
              {p}
            </button>
          ),
        )}

        <button
          className={hasNext ? btnInactive : btnDisabled}
          onClick={() => hasNext && onChange(page + 1)}
          disabled={!hasNext}
          title="Next page"
        >
          ›
        </button>
        <button
          className={hasNext ? btnInactive : btnDisabled}
          onClick={() => hasNext && onChange(totalPages)}
          disabled={!hasNext}
          title="Last page"
        >
          »
        </button>
      </div>

      {/* Hide "Go to page" input on mobile, show only on desktop */}
      <div className="hidden md:flex items-center gap-1.5">
        <span className="text-xs text-gray-400 whitespace-nowrap">Go to</span>
        <input
          type="number"
          min={1}
          max={totalPages}
          value={jumpInput}
          onChange={(e) => setJumpInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleJump()}
          className="w-14 h-8 text-xs text-center border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
          placeholder={String(page)}
        />
        <button
          onClick={handleJump}
          className="h-8 px-2.5 text-xs bg-blue-50 border border-blue-200 text-blue-600 rounded-md hover:bg-blue-100 font-medium transition-colors"
        >
          Go
        </button>
      </div>
    </div>
  );
};

export const FilterPanel: React.FC<{
  filters: FilterField[];
  values: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}> = ({ filters, values, onChange }) => {
  const set = (key: string, val: string) => onChange({ ...values, [key]: val });
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 mb-3">
      <div className="flex flex-col md:flex-row md:flex-wrap gap-3 items-start md:items-end md:justify-end">
        {filters.map((f) => (
          <div key={f.key} className="flex flex-col gap-1 w-full md:w-auto">
            <label className="text-xs font-medium text-gray-600">
              {f.label}
            </label>
            {f.type === 'date' && (
              <div className="flex gap-1 w-full md:w-auto">
                <select
                  value={values[`${f.key}_op`] || ''}
                  onChange={(e) => set(`${f.key}_op`, e.target.value)}
                  className="text-xs border border-gray-300 rounded px-1.5 py-1 bg-white flex-1 md:flex-none"
                >
                  <option value="">Any</option>
                  <option value="ge">After</option>
                  <option value="le">Before</option>
                  <option value="eq">On</option>
                </select>
                <input
                  type="date"
                  value={values[`${f.key}_val`] || ''}
                  onChange={(e) => set(`${f.key}_val`, e.target.value)}
                  className="text-xs border border-gray-300 rounded px-1.5 py-1 bg-white flex-1 md:flex-none"
                />
              </div>
            )}
            {f.type === 'status' && (
              <select
                value={values[f.key] || ''}
                onChange={(e) => set(f.key, e.target.value)}
                className="text-xs border border-gray-300 rounded px-2 py-1 bg-white"
              >
                <option value="">All</option>
                {f.options?.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            )}
            {f.type === 'text' && (
              <input
                type="text"
                value={values[f.key] || ''}
                onChange={(e) => set(f.key, e.target.value)}
                placeholder="contains…"
                className="text-xs border border-gray-300 rounded px-2 py-1 bg-white w-full md:w-36"
              />
            )}
          </div>
        ))}
        <button
          onClick={() => onChange({})}
          className="text-xs px-2 py-1 border border-red-200 text-red-500 hover:text-red-700 hover:border-red-400 rounded self-end w-full md:w-auto"
        >
          Clear
        </button>
      </div>
    </div>
  );
};

