import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OnboardingHistory, { type SessionListItem } from './OnboardingHistory';

describe('OnboardingHistory', () => {
  it('keeps session identity, hydrated title/resources and status-specific intents in both layouts', () => {
    const active: SessionListItem = {
      sessionId: 'active',
      status: 'IN_PROGRESS',
      entityName: 'Encounter',
      serviceChangeSetId: 'set',
      setTitle: 'Visit',
      resourceTypes: ['Encounter', 'Task'],
      currentPhase: 3,
    };
    const complete: SessionListItem = {
      sessionId: 'complete',
      status: 'COMPLETED',
      entityName: 'Patient',
    };
    const onAction = vi.fn();
    render(
      <OnboardingHistory
        sessions={[active, complete]}
        busy={false}
        onAction={onAction}
      />,
    );
    expect(screen.getAllByText(/Encounter, Task/)).toHaveLength(2);
    const mobile = screen.getAllByRole('article')[0];
    const row = screen.getAllByRole('row')[1];
    for (const container of [mobile, row])
      for (const [name, action] of [
        ['Open onboarding set', 'open-set'],
        ['Resume', 'resume'],
        ['Abandon', 'abandon'],
      ]) {
        fireEvent.click(within(container).getByRole('button', { name }));
        expect(onAction).toHaveBeenLastCalledWith({ action, session: active });
      }
    fireEvent.click(screen.getAllByRole('button', { name: 'View asset' })[0]);
    expect(onAction).toHaveBeenLastCalledWith({
      action: 'view-asset',
      session: complete,
    });
  });
});
