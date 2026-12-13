import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConversationMessage } from '../../types/agent';
import { AgentConversationTranscript } from './AgentConversationTranscript';

vi.mock('../common/AgentResponseFormatter', () => ({
  default: ({
    response,
    compact,
    resourceActions,
  }: {
    response: { text: string; confidence: number; sources: unknown[] };
    compact: boolean;
    resourceActions: {
      allowEdit?: boolean;
      editableResourceIds?: string[];
      editableSince?: string;
    };
  }) => (
    <div
      data-testid="agent-response"
      data-response-text={response.text}
      data-confidence={response.confidence}
      data-sources-count={response.sources.length}
      data-compact={compact}
      data-allow-edit={resourceActions.allowEdit}
      data-editable-resource-ids={resourceActions.editableResourceIds?.join(
        ',',
      )}
      data-editable-since={resourceActions.editableSince}
    />
  ),
}));

const transcriptProps = {
  mode: 'modal' as const,
  isClinician: true,
  editableSince: '2026-12-13T10:00:00.000Z',
};

describe('AgentConversationTranscript', () => {
  it('shows the existing empty prompt only in modal mode', () => {
    const { rerender } = render(
      <AgentConversationTranscript conversations={[]} {...transcriptProps} />,
    );

    expect(
      screen.getByText(
        "Ask a question about your health. I'll help explain your medical information.",
      ),
    ).toBeTruthy();

    rerender(
      <AgentConversationTranscript
        conversations={[]}
        {...transcriptProps}
        mode="panel"
      />,
    );
    expect(screen.queryByText(/Ask a question about your health/)).toBeNull();
  });

  it('renders user turns and forwards agent response metadata and edit scope', () => {
    const conversations: ConversationMessage[] = [
      {
        role: 'user',
        content: 'Review my recent results',
        timestamp: new Date('2026-12-13T10:00:00.000Z'),
        metadata: { createdResourceIds: ['Observation/obs-1'] },
      },
      {
        role: 'agent',
        content: 'Your recent results are stable.',
        timestamp: new Date('2026-12-13T10:00:01.000Z'),
        metadata: {
          confidence: 0.8,
          createdResourceIds: ['CarePlan/plan-1'],
        },
      },
    ];

    render(
      <AgentConversationTranscript
        conversations={conversations}
        {...transcriptProps}
      />,
    );

    expect(screen.getByText('Review my recent results')).toBeTruthy();
    const response = screen.getByTestId('agent-response');
    expect(response.getAttribute('data-response-text')).toBe(
      'Your recent results are stable.',
    );
    expect(response.getAttribute('data-confidence')).toBe('0.8');
    expect(response.getAttribute('data-sources-count')).toBe('0');
    expect(response.getAttribute('data-compact')).toBe('true');
    expect(response.getAttribute('data-allow-edit')).toBe('true');
    expect(response.getAttribute('data-editable-resource-ids')).toBe(
      'Observation/obs-1,CarePlan/plan-1',
    );
    expect(response.getAttribute('data-editable-since')).toBe(
      transcriptProps.editableSince,
    );
  });
});
