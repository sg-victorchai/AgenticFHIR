import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorkflowStageFields from './WorkflowStageFields';
import WorkflowRouteFields from './WorkflowRouteFields';

afterEach(cleanup);
describe('workflow stage and route fields', () => {
  it('delegates changes while preserving immutable IDs and unsupported fields', () => {
    const onLabel = vi.fn();
    const onExpression = vi.fn();
    const onTerminal = vi.fn();
    const { rerender } = render(
      <WorkflowStageFields
        stage={{ stageId: 'one', label: 'One' }}
        onLabel={onLabel}
        onExpression={onExpression}
        onTerminal={onTerminal}
      />,
    );
    expect(screen.getByRole('textbox', { name: 'Stage ID' })).toHaveAttribute(
      'readonly',
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Stage label' }), {
      target: { value: 'Updated' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Final stage' }));
    expect(onLabel).toHaveBeenCalledWith('Updated');
    expect(onTerminal).toHaveBeenCalledWith(true);
    rerender(
      <WorkflowStageFields
        stage={{
          label: {},
          stageExpression: [],
          uiHint: { terminal: 'unknown' },
        }}
        onLabel={onLabel}
        onExpression={onExpression}
        onTerminal={onTerminal}
      />,
    );
    expect(screen.getByRole('textbox', { name: 'Stage label' })).toBeDisabled();
    expect(
      screen.getByRole('textbox', { name: 'Recognition expression' }),
    ).toBeDisabled();
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });
  it('retains stage order and delegates route condition/target changes', () => {
    const onCondition = vi.fn();
    const onTarget = vi.fn();
    render(
      <WorkflowRouteFields
        route={{ toStage: 'second', conditionQuery: 'true' }}
        stages={[{ stageId: 'second', label: 'Second' }, { stageId: 'first' }]}
        onCondition={onCondition}
        onTarget={onTarget}
      />,
    );
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['Select stage', 'Second', 'first']);
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'false' },
    });
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'first' },
    });
    expect(onCondition).toHaveBeenCalledWith('false');
    expect(onTarget).toHaveBeenCalledWith('first');
  });
});
