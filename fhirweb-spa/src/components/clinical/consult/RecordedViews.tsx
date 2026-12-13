import React from 'react';
import type { RecordedItem } from './metadata';

export const ExistingRecords: React.FC<{
  items: RecordedItem[];
  label: string;
  onAddMore: () => void;
}> = ({ items, label, onAddMore }) => (
  <div>
    <div className="flex items-center justify-between mb-3">
      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
        {label} ({items.length})
      </h4>
      <button
        onClick={onAddMore}
        className="text-xs font-semibold text-blue-600 border border-blue-300 px-3 py-1 rounded-md hover:bg-blue-50 transition-colors"
      >
        + Add More
      </button>
    </div>
    <ul className="space-y-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="bg-blue-50 border border-blue-200 rounded-md px-3 py-2 text-sm flex items-center justify-between gap-2"
        >
          <span className="font-medium text-gray-700">{item.display}</span>
          {item.note && (
            <span className="text-gray-500 text-xs flex-shrink-0">
              {item.note}
            </span>
          )}
        </li>
      ))}
    </ul>
  </div>
);

export const RecordedList: React.FC<{ items: RecordedItem[]; emptyLabel: string; }> = ({
  items,
  emptyLabel,
}) => (
  <div className="mt-5 border-t border-gray-100 pt-4">
    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
      Recorded this session ({items.length})
    </h4>
    {items.length === 0 ? (
      <p className="text-sm text-gray-400 italic">{emptyLabel}</p>
    ) : (
      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="bg-green-50 border border-green-200 rounded-md px-3 py-2 text-sm flex items-center justify-between gap-2"
          >
            <span className="font-medium text-gray-700">{item.display}</span>
            {item.note && (
              <span className="text-gray-500 text-xs flex-shrink-0">
                {item.note}
              </span>
            )}
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const ErrorBox: React.FC<{ msg: string; }> = ({ msg }) =>
  msg ? (
    <div className="bg-red-50 border border-red-300 text-red-700 rounded-md p-3 text-sm mt-3">
      {msg}
    </div>
  ) : null;

export const fieldCls =
  'w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm';
export const labelCls = 'block text-sm font-medium text-gray-700 mb-1';

// ─── Main Component ───────────────────────────────────────────────────────────

