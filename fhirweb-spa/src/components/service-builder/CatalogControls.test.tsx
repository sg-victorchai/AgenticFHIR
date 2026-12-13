import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ConfiguredAssetsToolbar from './ConfiguredAssetsToolbar';
import WorkflowAssignmentDialog from './WorkflowAssignmentDialog';

describe('catalog controls', () => {
  it('emits catalog commands and filter changes and respects management access', () => {
    const onCommand = vi.fn();
    const onFilter = vi.fn();
    const props = {
      filter: 'Encounter',
      count: 2,
      draftResourcesOnly: true,
      canManage: true,
      onCommand,
      onFilter,
    };
    const { rerender } = render(<ConfiguredAssetsToolbar {...props} />);
    expect(screen.getByText('2 draft resources')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Task' },
    });
    for (const name of [
      'View Existing Setups',
      'Start New Setup',
      'Manage Onboarding Sets',
    ])
      fireEvent.click(screen.getByRole('button', { name }));
    expect(onFilter).toHaveBeenCalledWith('Task');
    expect(onCommand.mock.calls).toEqual([
      ['sessions'],
      ['new-setup'],
      ['manage-sets'],
    ]);
    rerender(<ConfiguredAssetsToolbar {...props} canManage={false} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Encounter');
  });
  it('retains identifier through suggestions readback and delegates verified assignment', () => {
    const onIdentifier = vi.fn();
    const onCommand = vi.fn();
    const props = {
      resourceType: 'Encounter',
      assigned: true,
      identifier: 'unsaved-id',
      suggestions: [],
      loadingSuggestions: false,
      verified: null,
      error: null,
      saving: false,
      onIdentifier,
      onCommand,
    };
    const { rerender } = render(<WorkflowAssignmentDialog {...props} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'new-id' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    expect(onIdentifier).toHaveBeenCalledWith('new-id');
    expect(onCommand).toHaveBeenCalledWith('verify');
    rerender(
      <WorkflowAssignmentDialog
        {...props}
        verified={{
          resourceType: 'WorkflowDefinition',
          title: 'Verified',
          stage: [],
        }}
        suggestions={[
          {
            resourceType: 'WorkflowDefinition',
            identifier: [{ value: 'suggestion' }],
            stage: [],
          },
        ]}
      />,
    );
    expect(screen.getByRole('combobox')).toHaveValue('unsaved-id');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCommand.mock.calls).toEqual([['verify'], ['save'], ['close']]);
  });
});
