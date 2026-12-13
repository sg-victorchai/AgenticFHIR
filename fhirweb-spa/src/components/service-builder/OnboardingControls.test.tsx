import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OnboardingComposer from './OnboardingComposer';
import OnboardingCompletion from './OnboardingCompletion';

describe('onboarding controls', () => {
  it('emits draft, send and bounded resize intents without owning the draft', () => {
    const onDraft = vi.fn();
    const onResize = vi.fn();
    const onSend = vi.fn((event) => event.preventDefault());
    const props = {
      draft: 'Unsaved message',
      height: 480,
      busy: false,
      sending: false,
      onDraft,
      onResize,
      onSend,
    };
    const { rerender } = render(<OnboardingComposer {...props} />);
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Next message' },
    });
    expect(onDraft).toHaveBeenCalledWith('Next message');
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowUp' });
    expect(onResize).toHaveBeenCalledWith(480);
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(onSend).toHaveBeenCalledOnce();
    rerender(<OnboardingComposer {...props} sending />);
    expect(screen.getByRole('textbox')).toHaveValue('Unsaved message');
    expect(screen.getByRole('button')).toBeDisabled();
  });
  it('emits variant-specific completion commands and keeps change summaries', () => {
    const onAction = vi.fn();
    const { rerender } = render(
      <OnboardingCompletion
        resourceType="Encounter"
        variant="reconcile"
        phase={4}
        alreadyCurrent={false}
        changes={['Retained field']}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Retained field')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Start another update' }),
    );
    expect(onAction).toHaveBeenLastCalledWith('start-update');
    rerender(
      <OnboardingCompletion
        resourceType="Encounter"
        variant="storage"
        phase={3}
        alreadyCurrent={false}
        changes={[]}
        onAction={onAction}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back to Encounter' }));
    expect(onAction).toHaveBeenLastCalledWith('back-to-storage');
    rerender(
      <OnboardingCompletion
        resourceType="Encounter"
        variant="new"
        phase={1}
        alreadyCurrent={false}
        changes={[]}
        onAction={onAction}
      />,
    );
    for (const [name, intent] of [
      ['View Encounter', 'view-asset'],
      ['Add Business Rules', 'add-rules'],
      ['My Sessions', 'sessions'],
    ]) {
      fireEvent.click(screen.getByRole('button', { name }));
      expect(onAction).toHaveBeenLastCalledWith(intent);
    }
  });
});
