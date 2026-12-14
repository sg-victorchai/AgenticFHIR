import React, { useState } from 'react';
import { SECTION_ACCENT } from './metadata';

export const StatusPill: React.FC<{ status: string; }> = ({ status }) => {
  const map: Record<string, string> = {
    final: 'bg-green-100 text-green-800',
    active: 'bg-blue-100 text-blue-700',
    'on-hold': 'bg-gray-100 text-gray-600',
    confirmed: 'bg-green-100 text-green-800',
    provisional: 'bg-yellow-100 text-yellow-700',
    'in-progress': 'bg-blue-100 text-blue-700',
    finished: 'bg-gray-100 text-gray-600',
    completed: 'bg-gray-100 text-gray-600',
    cancelled: 'bg-red-100 text-red-700',
    preliminary: 'bg-yellow-100 text-yellow-800',
    stat: 'bg-red-100 text-red-700',
    urgent: 'bg-orange-100 text-orange-700',
    routine: 'bg-gray-100 text-gray-600',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${map[status] || 'bg-gray-100 text-gray-600'}`}
    >
      {status}
    </span>
  );
};

export const SectionDivider: React.FC<{ label: string; }> = ({ label }) => (
  <div className="flex items-center gap-2 my-3">
    <div className="flex-1 border-t border-gray-100" />
    <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
      {label}
    </span>
    <div className="flex-1 border-t border-gray-100" />
  </div>
);

// ─── Section wrapper ──────────────────────────────────────────────────────────

export const Section: React.FC<{
  sectionKey: string;
  icon: string;
  title: string;
  count: number;
  isEditable: boolean;
  addLabel: string;
  children: React.ReactNode;
  addForm: React.ReactNode;
}> = ({
  sectionKey,
  icon,
  title,
  count,
  isEditable,
  addLabel,
  children,
  addForm,
}) => {
    const [open, setOpen] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const accent = SECTION_ACCENT[sectionKey] || 'bg-gray-500';
    return (
      <div className="border border-gray-200 rounded-xl overflow-hidden mb-4 shadow-sm">
        <div
          className="flex items-center justify-between px-4 py-3 bg-gray-50 cursor-pointer"
          onClick={() => setOpen((o) => !o)}
        >
          <div className="flex items-center gap-3">
            <div
              className={`${accent} rounded-lg h-7 w-7 flex items-center justify-center text-white font-bold text-xs flex-shrink-0`}
            >
              {icon}
            </div>
            <span className="font-semibold text-gray-800 text-sm">{title}</span>
            {count > 0 ? (
              <span className="bg-blue-100 text-blue-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                {count} recorded
              </span>
            ) : (
              <span className="text-xs text-gray-400 italic">none recorded</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isEditable && open && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowForm((f) => !f);
                }}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 border border-blue-200 hover:border-blue-400 rounded-md px-2 py-1 transition-colors bg-white"
              >
                {showForm ? '✕ Cancel' : `+ ${addLabel}`}
              </button>
            )}
            <span className="text-gray-400 text-xs">{open ? '▲' : '▼'}</span>
          </div>
        </div>
        {open && (
          <div className="bg-white">
            <div className="px-5 py-4">{children}</div>
            {isEditable && showForm && (
              <div className="border-t border-blue-100 bg-blue-50/40 px-5 py-4">
                <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider mb-3">
                  Add to {title}
                </p>
                {React.cloneElement(addForm as React.ReactElement, {
                  onDone: () => setShowForm(false),
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

export const EmptyNote: React.FC<{ label: string; }> = ({ label }) => (
  <p className="text-sm text-gray-400 italic">{label}</p>
);

export const FilterBar = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) => (
  <div className="mb-4">
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Filter records..."
      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
    />
  </div>
);

// ─── Inline add forms ─────────────────────────────────────────────────────────

