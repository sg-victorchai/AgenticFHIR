import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WorkflowApprovalFields from './WorkflowApprovalFields';

describe('WorkflowApprovalFields', () => {
  it('retains unknown groups and optional payload fields while emitting approval edits', () => {
    const approval = {
      assignedTo: { value: 'user-1' },
      group: 'old-group',
      toStage: 'done',
      rejectStage: 'draft',
      deadlineDuration: 'P7D',
      onDeadline: 'escalate',
      escalateTo: 'old-escalation',
      extension: { keep: true },
    };
    const original = structuredClone(approval);
    const onEdit = vi.fn();
    const onAssigneeMode = vi.fn();
    const props = {
      approval,
      stages: [{ stageId: 'draft' }, { stageId: 'done' }],
      actions: [],
      groups: [],
      groupsError: 'unavailable',
      assigneeMode: 'user' as const,
      onEdit,
      onAssigneeMode,
    };
    const { rerender } = render(<WorkflowApprovalFields {...props} />);
    expect(
      screen.getByRole('option', { name: 'old-group (current)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'old-escalation (current)' }),
    ).toBeInTheDocument();
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Assigned user or FHIRPath' }),
      { target: { value: 'user-2' } },
    );
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Deadline duration' }),
      { target: { value: '' } },
    );
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onEdit.mock.calls).toEqual([
      [{ field: 'assignedTo', value: { value: 'user-2' } }],
      [{ field: 'deadlineDuration', value: undefined }],
      [{ field: 'allowComment', value: false }],
    ]);
    expect(approval).toEqual(original);
    rerender(
      <WorkflowApprovalFields
        {...props}
        assigneeMode="fhirpath"
        approval={{
          ...approval,
          assignedTo: { source: 'old-expression' },
          onDeadline: 'auto-reject',
        }}
        actions={[{ actionId: 'reject', label: 'Reject' }]}
      />,
    );
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Assigned user or FHIRPath' }),
      { target: { value: 'next-expression' } },
    );
    expect(onEdit).toHaveBeenLastCalledWith({
      field: 'assignedTo',
      value: { source: 'next-expression' },
    });
    fireEvent.change(
      screen.getByRole('combobox', { name: 'Action to fire on deadline' }),
      { target: { value: 'reject' } },
    );
    expect(onEdit).toHaveBeenLastCalledWith({
      field: 'onDeadlineActionId',
      value: 'reject',
    });
    expect(
      screen.getByRole('textbox', { name: 'Deadline duration' }),
    ).toHaveValue('P7D');
  });
});
