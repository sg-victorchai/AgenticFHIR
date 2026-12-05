import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WorkflowOverview from './WorkflowOverview';

describe('WorkflowOverview', () => {
  it('marks approval stages distinctly in the overview', () => {
    render(
      <WorkflowOverview
        workflow={{
          stage: [
            { stageId: 'review', label: 'Review', stageType: 'approval' },
          ],
        }}
        selectedStage={0}
      />,
    );
    expect(screen.getByText('⏳ Review')).toBeInTheDocument();
    expect(
      screen.getByText('Approval gate · awaits approval decision'),
    ).toBeInTheDocument();
  });
  it('shows workflow stages and expandable transition evidence', () => {
    const select = vi.fn();
    render(
      <WorkflowOverview
        workflow={{
          title: 'Order lifecycle',
          status: 'active',
          stage: [
            {
              stageId: 'draft',
              label: 'Draft',
              stageExpression: "status = 'draft'",
              action: [
                {
                  actionType: 'transition',
                  actionId: 'submit',
                  toStage: 'done',
                  prerequisite: [{ label: 'Approval' }],
                },
              ],
            },
            { stageId: 'done', label: 'Done', uiHint: { terminal: true } },
          ],
        }}
        selectedStage={0}
        onSelectStage={select}
      />,
    );
    expect(
      screen.getByText('2 stages · 1 transitions · active'),
    ).toBeInTheDocument();
    expect(screen.getByText(/draft → done/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Prerequisites (1)'));
    expect(screen.getByText('Approval', { selector: 'p' })).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Edit stage: Draft' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Editing')).toBeVisible();
    expect(screen.getByText('Edit stage')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Edit stage: Done' }));
    expect(select).toHaveBeenCalledWith(1);
  });
});
