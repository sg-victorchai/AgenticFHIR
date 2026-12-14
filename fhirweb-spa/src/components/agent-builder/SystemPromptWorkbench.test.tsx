import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { agentBuilderService } from '../../services/agentBuilderService';
import { SystemPromptWorkbench } from './SystemPromptWorkbench';

vi.mock('../../services/agentBuilderService', () => ({
  agentBuilderService: {
    createSession: vi.fn(),
    streamMessage: vi.fn(),
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('uses the existing session to generate and applies only the reviewed prompt', async () => {
  vi.mocked(agentBuilderService.streamMessage).mockImplementation(
    async (_id, _message, token) => {
      token('{"systemPrompt":"Generated prompt"}');
    },
  );
  const saved = vi.fn(async () => undefined);
  render(
    <SystemPromptWorkbench
      persona={{
        personaId: 'persona-1',
        version: 'v1',
        name: 'Test',
        personaType: 'AGENT',
        lifecycleState: 'DRAFT',
        authoringSource: 'portal',
        systemPrompt: 'Original',
      }}
      sessionId="existing"
      onSaved={saved}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.click(
    screen.getByRole('button', { name: 'Generate with authoring session' }),
  );
  await waitFor(() =>
    expect(
      (screen.getByLabelText('Prompt draft') as HTMLTextAreaElement).value,
    ).toBe('Generated prompt'),
  );
  expect(agentBuilderService.createSession).not.toHaveBeenCalled();
  expect(saved).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Prompt draft'), {
    target: { value: '  Reviewed prompt  ' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Apply prompt' }));
  await waitFor(() => expect(saved).toHaveBeenCalledWith('Reviewed prompt'));
});
