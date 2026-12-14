import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ServiceChangeSet } from '../../services/serviceChangeSetService';
import ChangeSetAutomation from './ChangeSetAutomation';

vi.mock('../common/OperationGroupsManager', () => ({
  default: () => <p>Groups</p>,
}));
vi.mock('../common/EmailTemplateManager', () => ({
  default: ({
    changeSetId,
    onChanged,
  }: {
    changeSetId: string;
    onChanged: () => void;
  }) => <button onClick={onChanged}>Template {changeSetId}</button>,
}));
vi.mock('../common/WorkflowsList', () => ({
  default: ({ onOpenWorkflow }: { onOpenWorkflow: (id: string) => void }) => (
    <button onClick={() => onOpenWorkflow('workflow')}>Open workflow</button>
  ),
}));
vi.mock('../common/WorkflowDefinitionEditor', () => ({
  default: ({
    canEdit,
    onDirtyChange,
    onBack,
  }: {
    canEdit: boolean;
    onDirtyChange: (dirty: boolean) => void;
    onBack: () => void;
  }) => (
    <>
      <p>{canEdit ? 'Editable' : 'Read only'}</p>
      <button onClick={() => onDirtyChange(true)}>Dirty workflow</button>
      <button onClick={onBack}>Back from workflow</button>
    </>
  ),
}));

describe('ChangeSetAutomation', () => {
  it('delegates disclosure, workflow selection, dirty and readback intents', () => {
    const onToggle = vi.fn();
    const onOpenWorkflow = vi.fn();
    const onWorkflowDirty = vi.fn();
    const onChanged = vi.fn();
    const onBackFromWorkflow = vi.fn();
    const current = {
      serviceChangeSetId: 'set',
      title: 'Test set',
      status: 'DRAFT',
      createdBy: 'test-user',
      tenantId: 'test-tenant',
      needsReview: false,
      permissions: { canEdit: true },
      items: [],
    } as ServiceChangeSet;
    const props = {
      current,
      progress: <p>Stage progress</p>,
      operationGroupsOpen: false,
      templatesOpen: true,
      workflowsOpen: true,
      workflowId: null,
      canEditWorkflow: false,
      onToggle,
      onOpenWorkflow,
      onWorkflowDirty,
      onChanged,
      onBackFromWorkflow,
    };
    const { rerender } = render(<ChangeSetAutomation {...props} />);
    for (const name of [
      'Operation groups',
      'Hide email templates',
      'Hide workflows',
    ])
      fireEvent.click(screen.getByRole('button', { name }));
    expect(onToggle.mock.calls).toEqual([
      ['operation-groups'],
      ['templates'],
      ['workflows'],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Open workflow' }));
    expect(onOpenWorkflow).toHaveBeenCalledWith('workflow');
    fireEvent.click(screen.getByRole('button', { name: 'Template set' }));
    expect(onChanged).toHaveBeenCalledOnce();
    rerender(<ChangeSetAutomation {...props} workflowId="workflow" />);
    expect(screen.getByText('Read only')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dirty workflow' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back from workflow' }));
    expect(onWorkflowDirty).toHaveBeenCalledWith(true);
    expect(onBackFromWorkflow).toHaveBeenCalledOnce();
  });
});
