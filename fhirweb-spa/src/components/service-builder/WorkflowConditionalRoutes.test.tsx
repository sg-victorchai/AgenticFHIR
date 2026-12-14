import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WorkflowConditionalRoutes from './WorkflowConditionalRoutes';

vi.mock('../common/FhirWriteEditor', () => ({
  default: ({
    value,
    onChange,
  }: {
    value: Record<string, unknown>;
    onChange: (value: Record<string, unknown>) => void;
  }) => (
    <button onClick={() => onChange({ ...value, resourceType: 'Task' })}>
      Edit write
    </button>
  ),
}));

describe('WorkflowConditionalRoutes', () => {
  it('emits nested branch intents and preserves expressions, targets, writes and extensions', () => {
    const value = [
      {
        conditionQuery: 'old',
        toStage: 'done',
        fhirMutation: [
          {
            sequenceNumber: 9,
            mutationType: 'fhirpath',
            expression: 'old-expression',
          },
        ],
        relatedWrites: [
          {
            resourceType: 'Encounter',
            operation: 'create',
            extension: { keep: true },
          },
        ],
        extension: { keep: true },
      },
    ];
    const original = structuredClone(value);
    const onEdit = vi.fn();
    render(
      <WorkflowConditionalRoutes
        value={value}
        stages={[{ stageId: 'done' }, { stageId: 'draft' }]}
        onEdit={onEdit}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Condition query' }), {
      target: { value: 'next' },
    });
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'draft' },
    });
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Branch mutation 1' }),
      { target: { value: 'next-expression' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit write' }));
    for (const name of [
      'Remove branch mutation',
      'Add branch mutation',
      'Remove branch write',
      'Add branch write',
      'Remove conditional route',
      'Add conditional route',
    ])
      fireEvent.click(screen.getByRole('button', { name }));
    expect(onEdit.mock.calls).toEqual([
      [{ kind: 'field', route: 0, field: 'conditionQuery', value: 'next' }],
      [{ kind: 'field', route: 0, field: 'toStage', value: 'draft' }],
      [{ kind: 'mutation', route: 0, index: 0, expression: 'next-expression' }],
      [
        {
          kind: 'write',
          route: 0,
          intent: {
            kind: 'change',
            index: 0,
            value: { ...value[0].relatedWrites[0], resourceType: 'Task' },
          },
        },
      ],
      [{ kind: 'remove-mutation', route: 0, index: 0 }],
      [{ kind: 'add-mutation', route: 0 }],
      [{ kind: 'write', route: 0, intent: { kind: 'remove', index: 0 } }],
      [{ kind: 'write', route: 0, intent: { kind: 'add' } }],
      [{ kind: 'remove-route', route: 0 }],
      [{ kind: 'add-route' }],
    ]);
    expect(value).toEqual(original);
  });
});
