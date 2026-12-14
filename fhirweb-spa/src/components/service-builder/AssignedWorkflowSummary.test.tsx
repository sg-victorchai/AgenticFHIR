import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AssignedWorkflowSummary from './AssignedWorkflowSummary';

describe('AssignedWorkflowSummary', () => {
  it('preserves supplied path order, mappings, provenance and detail intents', () => {
    const onCommand = vi.fn();
    const props = {
      name: 'visit',
      resourceType: 'Encounter',
      resourceArticle: 'an',
      workflow: {
        resourceType: 'WorkflowDefinition' as const,
        title: 'Visit',
        stage: [],
      },
      authoringSource: 'portal',
      loading: false,
      error: null,
      stages: 3,
      primaryPath: ['planned', 'active', 'done'],
      conditionalRoutes: [
        { from: 'planned', to: 'done', condition: 'cancelled' },
      ],
      terminalRoutes: ['cancelled'],
      mappings: [{ condition: 'status=planned', stage: 'planned' }],
      rulesError: null,
      detailsOpen: false,
      canManage: true,
      canRemove: true,
      onCommand,
    };
    const { rerender } = render(<AssignedWorkflowSummary {...props} />);
    expect(screen.getByText('planned → active → done')).toBeInTheDocument();
    expect(screen.getByText('status=planned')).toBeInTheDocument();
    expect(screen.getByText('Portal workflow')).toBeInTheDocument();
    for (const name of ['View workflow definition', 'Change', 'Remove'])
      fireEvent.click(screen.getByRole('button', { name }));
    expect(onCommand.mock.calls).toEqual([
      ['toggle-definition'],
      ['change'],
      ['remove'],
    ]);
    rerender(
      <AssignedWorkflowSummary
        {...props}
        authoringSource="platform"
        canRemove={false}
        detailsOpen
      />,
    );
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Hide definition' }),
    ).toHaveAttribute('aria-expanded', 'true');
  });
});
