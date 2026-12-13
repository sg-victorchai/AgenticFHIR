import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ChangeRequestForm from './ChangeRequestForm';

describe('ChangeRequestForm', () => {
  it('emits typed edits and retains note, selected references and element across readback', () => {
    const onEdit = vi.fn();
    const onSend = vi.fn();
    const onCancel = vi.fn();
    const props = {
      note: 'Keep my review',
      element: 'Patient.name',
      selectedItems: ['RESOURCE_CONFIG:Patient'],
      items: [
        { reference: 'RESOURCE_CONFIG:Patient', label: 'Update Patient' },
      ],
      busy: false,
      canSend: true,
      onEdit,
      onSend,
      onCancel,
    };
    const { rerender } = render(<ChangeRequestForm {...props} />);
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Requested changes' }),
      { target: { value: 'Next review' } },
    );
    fireEvent.change(
      screen.getByRole('textbox', { name: /Element reference/ }),
      { target: { value: 'Patient.id' } },
    );
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onEdit.mock.calls).toEqual([
      [{ field: 'note', value: 'Next review' }],
      [{ field: 'element', value: 'Patient.id' }],
      [
        {
          field: 'item',
          reference: 'RESOURCE_CONFIG:Patient',
          selected: false,
        },
      ],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSend).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
    rerender(<ChangeRequestForm {...props} canSend={false} />);
    expect(
      screen.getByRole('textbox', { name: 'Requested changes' }),
    ).toHaveValue(props.note);
    expect(
      screen.getByRole('textbox', { name: /Element reference/ }),
    ).toHaveValue(props.element);
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(screen.getByRole('button', { name: 'Send request' })).toBeDisabled();
  });
});
