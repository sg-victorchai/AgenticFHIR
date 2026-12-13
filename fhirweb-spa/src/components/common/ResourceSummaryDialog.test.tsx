import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ResourceSummaryDialog } from './ResourceSummaryDialog';

const baseProps = {
  resourceType: 'Patient',
  resourceId: 'patient-1',
  isLoading: false,
  hasError: false,
  onClose: vi.fn(),
};

describe('ResourceSummaryDialog', () => {
  it('shows loading and error states', () => {
    const { rerender } = render(
      <ResourceSummaryDialog {...baseProps} isLoading />,
    );
    expect(screen.getByText('Loading resource summary…')).toBeVisible();

    rerender(<ResourceSummaryDialog {...baseProps} hasError />);
    expect(
      screen.getByText('Unable to load this resource summary.'),
    ).toBeVisible();
  });

  it('renders resource summary fields and closes on request', () => {
    const onClose = vi.fn();
    render(
      <ResourceSummaryDialog
        {...baseProps}
        onClose={onClose}
        resource={{ resourceType: 'Patient', id: 'patient-1', name: 'Ada' }}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Patient/patient-1')).toBeVisible();
    expect(screen.getByText('Ada')).toBeVisible();
    fireEvent.click(
      screen.getByRole('button', { name: 'Close resource summary' }),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });
});
