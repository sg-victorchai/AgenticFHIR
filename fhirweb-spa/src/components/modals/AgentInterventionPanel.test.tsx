import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AgentInterventionPanel } from './AgentInterventionPanel';

const intervention = {
  id: 'intervention-1',
  missionId: 'mission-1',
  question: 'Approve the proposed care plan?',
  options: ['approve', 'request-changes', 'reject'],
  steps: [{ description: 'Schedule a follow-up', riskClass: 'LOW' }],
};

describe('AgentInterventionPanel', () => {
  it('shows clinician question, proposed steps, notes and decision actions', () => {
    const onNotesChange = vi.fn();
    const onDecision = vi.fn();
    render(
      <AgentInterventionPanel
        isClinician
        intervention={intervention}
        hitlReason={null}
        notes=""
        isBusy={false}
        onNotesChange={onNotesChange}
        onDecision={onDecision}
      />,
    );

    expect(screen.getByText('Approve the proposed care plan?')).toBeTruthy();
    expect(screen.getByText('Schedule a follow-up')).toBeTruthy();
    expect(screen.getByText('LOW')).toBeTruthy();
    const notes = screen.getByPlaceholderText(
      'Notes for the AI (required when requesting changes)',
    );
    fireEvent.change(notes, { target: { value: 'Adjust the follow-up date' } });
    expect(onNotesChange).toHaveBeenCalledWith('Adjust the follow-up date');

    fireEvent.click(screen.getByRole('button', { name: 'Approve & save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onDecision.mock.calls).toEqual([
      ['approve'],
      ['request-changes'],
      ['reject'],
    ]);
  });

  it('disables decision actions while busy', () => {
    render(
      <AgentInterventionPanel
        isClinician
        intervention={intervention}
        hitlReason={null}
        notes=""
        isBusy
        onNotesChange={vi.fn()}
        onDecision={vi.fn()}
      />,
    );

    expect(
      (
        screen.getByRole('button', {
          name: 'Approve & save',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it('shows patient suspension messaging and a specific reason without clinician actions', () => {
    render(
      <AgentInterventionPanel
        isClinician={false}
        intervention={intervention}
        hitlReason="Needs clinician review"
        notes=""
        isBusy={false}
        onNotesChange={vi.fn()}
        onDecision={vi.fn()}
      />,
    );

    expect(screen.getByText('Assessment Under Review')).toBeTruthy();
    expect(
      screen.getByText(
        'Your assessment needs a quick human review before it can be shared.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Reason: Needs clinician review')).toBeTruthy();
    expect(screen.queryByText('Approve the proposed care plan?')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('omits the generic patient reason detail', () => {
    render(
      <AgentInterventionPanel
        isClinician={false}
        intervention={null}
        hitlReason="Assessment under review"
        notes=""
        isBusy={false}
        onNotesChange={vi.fn()}
        onDecision={vi.fn()}
      />,
    );

    expect(screen.getByText('Assessment Under Review')).toBeTruthy();
    expect(screen.queryByText(/Reason:/)).toBeNull();
  });
});
