import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CrossResourceCheckFields, {
  CheckItem,
} from './CrossResourceCheckFields';

describe('CrossResourceCheckFields', () => {
  it('renders prerequisite check inputs and emits edits and row intents', () => {
    const checks: CheckItem[] = [
      {
        query: 'Patient?active=true',
        minCount: '1',
        message: 'Must be active',
      },
    ];
    const onCheckChange = vi.fn();
    const onCheckRemove = vi.fn();
    const onCheckAdd = vi.fn();

    render(
      <CrossResourceCheckFields
        checks={checks}
        onCheckChange={onCheckChange}
        onCheckRemove={onCheckRemove}
        onCheckAdd={onCheckAdd}
      />,
    );

    expect(screen.getByLabelText('Search query 1')).toHaveValue(
      'Patient?active=true',
    );
    expect(screen.getByLabelText('Minimum count 1')).toHaveValue(1);
    expect(screen.getByLabelText('Check message 1')).toHaveValue(
      'Must be active',
    );

    fireEvent.change(screen.getByLabelText('Search query 1'), {
      target: { value: 'Patient?active=false' },
    });
    fireEvent.click(screen.getByRole('button', { name: '+ Add check' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove check 1' }));

    expect(onCheckChange).toHaveBeenCalledWith(0, {
      query: 'Patient?active=false',
    });
    expect(onCheckAdd).toHaveBeenCalledOnce();
    expect(onCheckRemove).toHaveBeenCalledWith(0);
  });
});
