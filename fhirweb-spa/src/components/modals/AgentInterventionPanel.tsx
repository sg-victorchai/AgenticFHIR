import React from 'react';
import type { ProposedPlanStep } from '../../types/agent';

export interface AgentInterventionPanelIntervention {
  id: string;
  missionId: string;
  question?: string;
  options: string[];
  steps: ProposedPlanStep[];
}

interface AgentInterventionPanelProps {
  isClinician: boolean;
  intervention: AgentInterventionPanelIntervention | null;
  hitlReason: string | null;
  notes: string;
  isBusy: boolean;
  onNotesChange: (notes: string) => void;
  onDecision: (decision: string) => void;
}

const DECISION_LABELS: Record<string, string> = {
  approve: 'Approve & save',
  'request-changes': 'Request changes',
  reject: 'Reject',
};

export const AgentInterventionPanel: React.FC<AgentInterventionPanelProps> = ({
  isClinician,
  intervention,
  hitlReason,
  notes,
  isBusy,
  onNotesChange,
  onDecision,
}) => (
  <>
    {hitlReason && (
      <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
        <div className="flex gap-2">
          <div className="text-amber-600 mt-0.5">⏳</div>
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-900">
              Assessment Under Review
            </p>
            <p className="text-sm text-amber-800 mt-1">
              Your assessment needs a quick human review before it can be
              shared.
            </p>
            {hitlReason !== 'Assessment under review' && (
              <p className="text-xs text-amber-700 mt-2 italic">
                Reason: {hitlReason}
              </p>
            )}
          </div>
        </div>
      </div>
    )}

    {isClinician && intervention && (
      <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3">
        <p className="text-sm font-semibold text-amber-900">
          Approval required before saving to the patient record
        </p>
        {intervention.question && (
          <p className="mt-1 whitespace-pre-wrap text-sm text-amber-900">
            {intervention.question}
          </p>
        )}
        {intervention.steps.length > 0 && (
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-800">
            {intervention.steps.map((step, index) => (
              <li key={index}>
                {step.description || 'Proposed action'}
                {step.riskClass && (
                  <span className="ml-2 rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                    {step.riskClass}
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
        <textarea
          value={notes}
          onChange={(event) => onNotesChange(event.target.value)}
          rows={2}
          placeholder="Notes for the AI (required when requesting changes)"
          className="mt-3 w-full rounded-md border border-amber-300 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          {intervention.options.map((option) => (
            <button
              key={option}
              type="button"
              disabled={isBusy}
              onClick={() => onDecision(option)}
              className={`rounded-md px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                option === 'approve'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : option === 'reject' || option === 'cancel'
                    ? 'border border-red-200 bg-white text-red-700 hover:bg-red-50'
                    : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
              }`}
            >
              {DECISION_LABELS[option] ||
                option.charAt(0).toUpperCase() + option.slice(1)}
            </button>
          ))}
        </div>
      </div>
    )}
  </>
);
