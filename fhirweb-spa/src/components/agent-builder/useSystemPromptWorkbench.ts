import { useEffect, useState } from 'react';
import { agentBuilderService } from '../../services/agentBuilderService';
import type { SystemPromptWorkbenchProps } from './SystemPromptWorkbench';

const MANUAL_SYSTEM_PROMPT_TEMPLATE = `You are a <clinical-role> agent. Your responses MUST begin with a JSON tool call object (no preamble text). Output EXACTLY ONE tool call JSON per turn.

CLINICAL DECISION RULES:
- <Group A condition>: CREATE <ResourceType>
- <Group B condition>: CREATE <ResourceType>

WORKFLOW (follow in order):
1. Query required FHIR resources with fhir_query and action=search.
2. Apply the clinical decision rules to the returned data.
3. Create one resource at a time with fhir_mutate using the body parameter.
4. Call mission_complete after all work is finished.

RULES:
- Start with the first required query; do not add a prose preamble.
- Use actual IDs returned by FHIR queries.
- Never use fhir_search; use fhir_query.
- Do not create a Bundle; create resources individually.
- Call mission_complete only after all qualifying records are processed.`;

export function useSystemPromptWorkbench({ persona, sessionId, onSaved }: SystemPromptWorkbenchProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(persona.systemPrompt || '');
  const [generationSessionId, setGenerationSessionId] = useState<string | null>(
    null,
  );
  const [generationOutput, setGenerationOutput] = useState('');
  const [generationUnavailable, setGenerationUnavailable] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setDraft(persona.systemPrompt || ''), [persona.systemPrompt]);

  const generate = async () => {
    setGenerating(true);
    setError(null);
    setGenerationOutput('');
    setGenerationUnavailable(false);
    let output = '';
    try {
      let activeSessionId = sessionId || generationSessionId;
      if (!activeSessionId) {
        const session = await agentBuilderService.createSession({
          personaType: 'AGENT',
          authoringMode: 'ADAPT_FROM',
          sourcePersonaId: persona.personaId,
          sourcePersonaVersion: persona.version,
          description: `Generate and refine the system prompt for ${persona.name}.`,
        });
        activeSessionId = session.sessionId;
        setGenerationSessionId(activeSessionId);
      }
      await agentBuilderService.streamMessage(
        activeSessionId,
        'Generate the system prompt for this persona.',
        (token) => {
          output += token;
          setGenerationOutput(output);
        },
      );
      const match = output.match(/"systemPrompt"\s*:\s*("(?:\\.|[^"\\])*")/s);
      if (match) {
        setDraft(JSON.parse(match[1]) as string);
      } else {
        setGenerationUnavailable(true);
      }
    } catch (failure) {
      setGenerationUnavailable(true);
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to generate the system prompt.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const save = async () => {
    if (!draft.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onSaved(draft.trim());
      setEditing(false);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to apply the system prompt.',
      );
    } finally {
      setSaving(false);
    }
  };


  return {
    state: { editing, draft, generationSessionId, generationOutput, generationUnavailable, generating, saving, error },
    generate, save, beginEditing: () => setEditing(true),
    cancelEditing: () => { setDraft(persona.systemPrompt || ''); setEditing(false); },
    changeDraft: (prompt: string) => setDraft(prompt),
    useManualTemplate: () => setDraft(MANUAL_SYSTEM_PROMPT_TEMPLATE),
  };
}
