import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServiceChangeSet } from '../../services/serviceChangeSetService';
import ChangeSetReviewActions from './ChangeSetReviewActions';

afterEach(cleanup);
const current: ServiceChangeSet = {
  serviceChangeSetId: 'one',
  title: 'One',
  status: 'DRAFT',
  tenantId: 'default',
  createdBy: 'author',
  needsReview: false,
  permissions: {
    canSubmit: true,
    canPromote: true,
    canApprove: true,
    canReject: true,
    canRetract: true,
    canDiscard: true,
  },
  stages: [],
};
describe('change set review action view', () => {
  it('keeps toolbar ordering and delegates action intents', () => {
    const onAction = vi.fn();
    render(
      <ChangeSetReviewActions
        current={current}
        busy={false}
        etag={'"1"'}
        onValidate={vi.fn()}
        onAction={onAction}
      />,
    );
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual([
      'Check readiness',
      'Promote to live',
      'Submit for review',
      'Approve',
      'Request changes',
      'Retract submission',
      'Discard onboarding set',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Promote to live' }));
    expect(onAction).toHaveBeenCalledWith('promote');
  });
  it('blocks readiness-dependent actions without blocking change requests', () => {
    const { rerender } = render(
      <ChangeSetReviewActions
        current={{
          ...current,
          stages: [
            {
              stage: 8,
              name: 'Review',
              status: 'NOT_STARTED',
              blockers: ['Tests failed'],
            },
          ],
        }}
        busy={false}
        etag={'"1"'}
        onValidate={vi.fn()}
        onAction={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Promote to live' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Submit for review' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Request changes' }),
    ).toBeEnabled();
    rerender(
      <ChangeSetReviewActions
        current={current}
        busy={false}
        etag={null}
        onValidate={vi.fn()}
        onAction={vi.fn()}
      />,
    );
    expect(
      screen
        .getAllByRole('button')
        .slice(1)
        .every((button) => button.hasAttribute('disabled')),
    ).toBe(true);
  });
});
