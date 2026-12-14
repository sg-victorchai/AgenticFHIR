import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ServiceChangeSet } from '../../services/serviceChangeSetService';
import ChangeSetList from './ChangeSetList';

describe('ChangeSetList', () => {
  it('preserves supplied order and summaries and emits selection, queue and discard intents', () => {
    const onQueue = vi.fn();
    const onSelect = vi.fn();
    const onDiscard = vi.fn();
    const set = {
      serviceChangeSetId: 'set',
      itemCount: 2,
      permissions: { canDiscard: true },
    } as ServiceChangeSet;
    render(
      <ChangeSetList
        rows={[
          {
            set,
            title: 'Visit',
            updated: 'Today',
            status: 'Draft',
            summary: 'Update: Encounter · Create: Task',
          },
        ]}
        busy={false}
        reviewQueue={false}
        onQueue={onQueue}
        onSelect={onSelect}
        onDiscard={onDiscard}
      />,
    );
    expect(
      screen.getByText('Update: Encounter · Create: Task'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Visit Updated/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Visit' }));
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'End' });
    expect(onSelect).toHaveBeenCalledWith('set');
    expect(onDiscard).toHaveBeenCalledWith(set);
    expect(onQueue).toHaveBeenCalledWith('pending-review');
    expect(screen.getByRole('tab', { name: 'Pending review' })).toHaveFocus();
  });
});
