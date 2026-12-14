import React from 'react';
import { getOperationOutcomeMessage } from '../../utils/fhirError';

export const fmt = (dt?: string) => {
  if (!dt) return '—';
  return new Date(dt).toLocaleString('en-SG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

export const StatusBadge: React.FC<{ status?: string }> = ({ status }) => {
  if (!status) return <span className="text-gray-400">—</span>;
  const cls =
    status === 'active' ||
    status === 'final' ||
    status === 'completed' ||
    status === 'finished'
      ? 'bg-green-100 text-green-800'
      : status === 'in-progress' || status === 'preliminary'
        ? 'bg-blue-100 text-blue-800'
        : status === 'cancelled' || status === 'entered-in-error'
          ? 'bg-red-100 text-red-800'
          : status === 'draft' || status === 'planned'
            ? 'bg-yellow-100 text-yellow-800'
            : 'bg-gray-100 text-gray-700';
  return (
    <span
      className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}
    >
      {status}
    </span>
  );
};

export const ExpandToggle: React.FC<{ open: boolean }> = ({ open }) => (
  <svg
    className="w-5 h-5 text-gray-400 transition-transform"
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={2}
    stroke="currentColor"
  >
    {open ? (
      // Chevron Down - expanded
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19 14l-7 7m0 0l-7-7"
      />
    ) : (
      // Chevron Right - collapsed
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 5l7 7m0 0l-7 7"
      />
    )}
  </svg>
);

export const TH: React.FC<{ children?: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <th
    className={`px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${className ?? ''}`}
  >
    {children}
  </th>
);

export const TD: React.FC<{ children?: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <td className={`px-4 py-3 text-sm text-gray-800 ${className ?? ''}`}>
    {children ?? '—'}
  </td>
);

export const Loading = () => (
  <div className="flex justify-center py-12">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
  </div>
);

export const Empty = () => (
  <div className="text-center py-12 text-gray-400">No records found.</div>
);

// Shown in place of a tab's table/list when its query fails (e.g. a 403 from
// PatientScopeEnforcementFilter) instead of silently rendering an empty list.
export const ErrorState: React.FC<{ error: unknown }> = ({ error }) => (
  <div className="text-center py-12">
    <div className="inline-block bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
      {getOperationOutcomeMessage(error) ||
        'Failed to load records. Please try again.'}
    </div>
  </div>
);

export const parseReference = (
  reference?: string,
): { type: string; id: string } | null => {
  if (!reference) return null;
  const normalized = reference.split('?')[0].replace(/\/$/, '');
  const parts = normalized.split('/');
  if (parts.length < 2) return null;
  const id = parts[parts.length - 1];
  const type = parts[parts.length - 2];
  if (!id || !type) return null;
  return { type, id };
};

export const getObservationSummaryValue = (obs: any): string => {
  if (obs.valueQuantity) {
    return `${obs.valueQuantity.value} ${obs.valueQuantity.unit ?? ''}`.trim();
  }
  return (
    obs.valueString ||
    obs.valueCodeableConcept?.text ||
    (obs.component?.length ? `${obs.component.length} components` : '—')
  );
};

export const getInterpretationBadge = (obs: any) => {
  const interpretation =
    obs.interpretation?.[0]?.coding?.[0]?.display ||
    obs.interpretation?.[0]?.coding?.[0]?.code ||
    obs.interpretation?.[0]?.text;

  if (!interpretation) return null;

  let bgColor = 'bg-gray-100 text-gray-800';
  if (
    interpretation.toLowerCase().includes('critical') ||
    interpretation.toLowerCase().includes('abnormal high') ||
    interpretation.toLowerCase().includes('abnormal low')
  ) {
    bgColor = 'bg-red-100 text-red-800';
  } else if (interpretation.toLowerCase().includes('high')) {
    bgColor = 'bg-yellow-100 text-yellow-800';
  } else if (interpretation.toLowerCase().includes('low')) {
    bgColor = 'bg-yellow-100 text-yellow-800';
  } else if (interpretation.toLowerCase().includes('normal')) {
    bgColor = 'bg-green-100 text-green-800';
  }

  return { text: interpretation, bgColor };
};

