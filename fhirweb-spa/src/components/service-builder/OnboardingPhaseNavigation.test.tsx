import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OnboardingPhaseNavigation from './OnboardingPhaseNavigation';

describe('OnboardingPhaseNavigation', () => {
  it('emits stage intents and retains evidence and availability', () => {
    const onSelectStage = vi.fn();
    render(
      <OnboardingPhaseNavigation
        items={Array.from({ length: 8 }, (_, index) => ({
          label: `Phase ${index + 1}`,
        }))}
        session={{
          sessionId: 'session',
          serviceChangeSetId: 'set',
          status: 'IN_PROGRESS',
          stages: [{ stage: 1, name: 'Intake', status: 'NOT_STARTED' }],
        }}
        draftEvidence={{ model: true, apis: false }}
        updatingPhase={3}
        onSelectStage={onSelectStage}
      />,
    );
    expect(screen.getByText('Drafted · review')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Phase 1/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Phase 3/ }));
    fireEvent.click(screen.getByRole('button', { name: /Phase 7/ }));
    expect(onSelectStage.mock.calls).toEqual([[3], [7]]);
  });
});
