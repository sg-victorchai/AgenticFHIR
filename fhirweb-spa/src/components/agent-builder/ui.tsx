import React from 'react';
import { lifecycleStages, stageLabels, nextStageText } from './helpers';

export const LifecycleProgress: React.FC<{ state: string }> = ({ state }) => (
  <details className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2">
    <summary className="cursor-pointer text-xs font-semibold text-cyan-900">
      Current state:{' '}
      {stageLabels[lifecycleStages.indexOf(state)] || state.replace(/_/g, ' ')}
    </summary>
    <ol className="mt-3 flex flex-wrap gap-2">
      {lifecycleStages.map((stage, index) => (
        <li
          key={stage}
          aria-current={state === stage ? 'step' : undefined}
          className={`rounded px-2 py-1 text-xs ${state === stage ? 'bg-cyan-700 font-semibold text-white' : 'text-slate-600'}`}
        >
          {index + 1}. {stageLabels[index]}
        </li>
      ))}
    </ol>
    <p className="mt-2 text-xs text-slate-700">
      {nextStageText[state] || state.replace(/_/g, ' ')}
    </p>
  </details>
);

export const Icon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = 'h-4 w-4',
}) => {
  const paths: Record<string, React.ReactNode> = {
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    chat: (
      <>
        <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z" />
      </>
    ),
    chart: (
      <>
        <path d="M3 3v18h18" />
        <path d="m19 9-5 5-4-4-5 5" />
      </>
    ),
    settings: (
      <>
        <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
        <path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14M5 12h14" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </>
    ),
    close: (
      <>
        <path d="m18 6-12 12M6 6l12 12" />
      </>
    ),
    sparkle: (
      <>
        <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" />
        <path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m9 5 7 7-7 7" />,
    play: <path d="m8 5 12 7-12 7V5Z" />,
  };
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    tone?: 'dark' | 'light' | 'accent' | 'danger';
  }
> = ({ tone = 'light', className = '', ...props }) => {
  const tones = {
    dark: 'bg-slate-950 text-white hover:bg-slate-800',
    light:
      'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
    accent: 'bg-cyan-600 text-white hover:bg-cyan-700',
    danger: 'border border-rose-200 bg-white text-rose-700 hover:bg-rose-50',
  };
  return (
    <button
      {...props}
      className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${tones[tone]} ${className}`}
    />
  );
};

export const StatusBadge: React.FC<{ value?: string }> = ({ value }) => {
  if (!value) return null;
  const color = [
    'MONITORING',
    'COMPLETE',
    'QUALITY_GATE_APPROVED',
    'COMPLETED',
  ].includes(value)
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    : [
          'AWAITING_REVIEW',
          'QUALITY_REVIEW',
          'QUALITY_GATE_PENDING',
          'PRODUCTION_APPROVED',
        ].includes(value)
      ? 'bg-amber-50 text-amber-700 ring-amber-200'
      : ['UAT_TRAINING', 'SANDBOX_EXPERIMENT'].includes(value)
        ? 'bg-cyan-50 text-cyan-800 ring-cyan-200'
        : 'bg-slate-100 text-slate-600 ring-slate-200';
  return (
    <span
      className={`inline-flex rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ring-1 ${color}`}
    >
      {value.replace(/_/g, ' ')}
    </span>
  );
};

