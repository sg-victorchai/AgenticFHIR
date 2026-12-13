import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WorkflowActionFields from './WorkflowActionFields';

describe('WorkflowActionFields', () => {
  it('emits field, role and mutation intents without rewriting retained data', () => {
    const action = {
      actionId: 'approve',
      label: 'Approve',
      toStage: 'done',
      requiredRole: ['reviewer'],
      fhirMutation: [
        {
          sequenceNumber: 7,
          mutationType: 'fhirpath',
          expression: 'old',
          extension: { retained: true },
        },
      ],
      prerequisite: [{ checkQuery: 'keep' }],
      relatedWrites: [{ resourceType: 'Task' }],
    };
    const original = structuredClone(action);
    const onEdit = vi.fn();
    const { rerender } = render(
      <WorkflowActionFields action={action} onEdit={onEdit} />,
    );
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Transition label' }),
      { target: { value: 'Next' } },
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Role 1' }), {
      target: { value: 'author' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Mutation 1' }), {
      target: { value: 'next' },
    });
    for (const name of ['Remove role', 'Add role', 'Add mutation'])
      fireEvent.click(screen.getByRole('button', { name }));
    expect(onEdit.mock.calls).toEqual([
      [{ kind: 'field', field: 'label', value: 'Next' }],
      [{ kind: 'role', index: 0, value: 'author' }],
      [{ kind: 'mutation', index: 0, expression: 'next' }],
      [{ kind: 'remove-role', index: 0 }],
      [{ kind: 'add-role' }],
      [{ kind: 'add-mutation' }],
    ]);
    expect(action).toEqual(original);
    rerender(<WorkflowActionFields action={action} onEdit={onEdit} />);
    expect(
      screen.getByRole('textbox', { name: 'Transition label' }),
    ).toHaveValue('Approve');
  });
  it('keeps unsupported structures read-only', () => {
    render(
      <WorkflowActionFields
        action={{
          label: {},
          requiredRole: [1],
          fhirMutation: [{ mutationType: 'custom', extension: 'retained' }],
        }}
        onEdit={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('textbox', { name: 'Transition label' }),
    ).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Add role' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/"extension": "retained"/)).toBeInTheDocument();
  });
});
