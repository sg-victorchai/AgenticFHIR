import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AuthoringAudienceRoles from './AuthoringAudienceRoles';

describe('AuthoringAudienceRoles', () => {
  it('sends selected roles and primary role as an authoring message', () => {
    const onSend = vi.fn();
    render(<AuthoringAudienceRoles disabled={false} onSend={onSend} />);
    fireEvent.click(screen.getByText('Intended user roles'));
    expect(screen.getByRole('button', { name: 'Send roles' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('CLINICIAN'));
    fireEvent.click(screen.getByLabelText('CARE COORDINATOR'));
    fireEvent.change(screen.getByLabelText('Primary role'), {
      target: { value: 'CARE_COORDINATOR' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send roles' }));
    expect(onSend).toHaveBeenCalledWith(
      expect.stringContaining('CLINICIAN, CARE_COORDINATOR'),
    );
    expect(onSend).toHaveBeenCalledWith(
      expect.stringContaining('primary role is CARE_COORDINATOR'),
    );
  });
});
