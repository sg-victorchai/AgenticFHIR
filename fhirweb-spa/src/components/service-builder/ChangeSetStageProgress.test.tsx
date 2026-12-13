import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServiceChangeSet } from '../../services/serviceChangeSetService';
import ChangeSetStageProgress from './ChangeSetStageProgress';

afterEach(cleanup);
const current: ServiceChangeSet = {
  serviceChangeSetId: 'one',
  title: 'One',
  status: 'DRAFT',
  tenantId: 'default',
  createdBy: 'author',
  needsReview: false,
  permissions: { canEdit: true },
  stages: [{ stage: 4, name: 'Logic', status: 'NOT_STARTED' }],
};
describe('change set stage progress', () => {
  it('delegates complete and skip intents without owning transport', () => {
    const onMarkStage = vi.fn();
    render(
      <ChangeSetStageProgress
        current={current}
        stageNumber={4}
        busy={false}
        onMarkStage={onMarkStage}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Mark business logic complete for onboarding set',
      }),
    );
    expect(onMarkStage).toHaveBeenCalledWith(4, 'DONE');
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Skip business logic for onboarding set',
      }),
    );
    expect(onMarkStage).toHaveBeenCalledWith(4, 'SKIPPED');
  });
  it('keeps review stage non-editable and does not expose marks for read-only sets', () => {
    const { rerender } = render(
      <ChangeSetStageProgress
        current={current}
        stageNumber={8}
        busy={false}
        onMarkStage={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    rerender(
      <ChangeSetStageProgress
        current={{ ...current, status: 'PENDING_REVIEW' }}
        stageNumber={4}
        busy={false}
        onMarkStage={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
