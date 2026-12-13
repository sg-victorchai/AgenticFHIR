import { useSystemPromptWorkbench } from './useSystemPromptWorkbench';
import React from 'react';
import type { PersonaDetail } from '../../services/agentBuilderService';
import { Button } from './ui';
import { dateTime } from './helpers';

export interface SystemPromptWorkbenchProps {
  persona: PersonaDetail;
  sessionId?: string;
  onSaved: (systemPrompt: string) => Promise<void>;
}

export const SystemPromptWorkbench: React.FC<SystemPromptWorkbenchProps> = ({
  persona,
  sessionId,
  onSaved,
}) => {
  const workbench = useSystemPromptWorkbench({ persona, sessionId, onSaved });
  const {
    editing,
    draft,
    generationSessionId,
    generationOutput,
    generationUnavailable,
    generating,
    saving,
    error,
  } = workbench.state;
  const { generate, save } = workbench;

  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        System prompt
      </h3>
      <p className="text-xs text-slate-500">
        {persona.systemPrompt?.length ?? 0} characters · Updated{' '}
        {dateTime(persona.updatedAt)}
      </p>
      {editing ? (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={generating || saving}
              onClick={() => void generate()}
            >
              {generating
                ? 'Generating…'
                : sessionId || generationSessionId
                  ? 'Generate with authoring session'
                  : 'Generate system prompt'}
            </Button>
            {generationUnavailable && (
              <Button
                disabled={saving}
                onClick={() => workbench.useManualTemplate()}
              >
                Use manual template fallback
              </Button>
            )}
          </div>
          {generationOutput && !draft.includes(generationOutput) && (
            <details>
              <summary className="cursor-pointer text-xs font-medium text-cyan-800">
                Authoring session response
              </summary>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-white p-2 text-[11px]">
                {generationOutput}
              </pre>
              {!generationOutput.match(
                /"systemPrompt"\s*:\s*("(?:\\.|[^"\\])*")/s,
              ) && (
                <p className="mt-1 text-xs text-amber-800">
                  The response did not contain a structured systemPrompt field.
                  Copy the generated text into the editor for review.
                </p>
              )}
            </details>
          )}
          <label className="block text-xs font-medium text-slate-700">
            Prompt draft
            <textarea
              value={draft}
              onChange={(event) => workbench.changeDraft(event.target.value)}
              rows={12}
              className="mt-1 w-full rounded-md border border-slate-200 bg-white p-3 font-mono text-xs"
            />
          </label>
          {error && (
            <p role="alert" className="text-xs text-rose-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              disabled={saving || generating}
              onClick={() => {
                workbench.cancelEditing();
              }}
            >
              Cancel
            </Button>
            <Button
              tone="accent"
              disabled={saving || generating || !draft.trim()}
              onClick={() => void save()}
            >
              {saving ? 'Applying…' : 'Apply prompt'}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black p-4 font-mono text-xs leading-relaxed text-white">
            {persona.systemPrompt || 'No system prompt available.'}
          </pre>
          <div className="flex justify-end">
            <Button
              disabled={persona.authoringSource === 'platform'}
              onClick={() => workbench.beginEditing()}
            >
              Edit
            </Button>
          </div>
        </>
      )}
    </section>
  );
};
