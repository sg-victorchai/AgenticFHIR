import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readWorkflowDefinition,
  saveWorkflowDefinition,
  type WorkflowObject,
} from '../../services/workflowEditorService';
import { useWorkflowDefinitionSave } from './useWorkflowDefinitionSave';

vi.mock('../../services/workflowEditorService', () => ({
  readWorkflowDefinition: vi.fn(),
  saveWorkflowDefinition: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const workflow = (title: string): WorkflowObject => ({
  resourceType: 'WorkflowDefinition',
  id: 'workflow-1',
  title,
  stage: [{ stageId: 'draft', label: 'Draft', stageExpression: '' }],
});

const options = (
  overrides: Partial<Parameters<typeof useWorkflowDefinitionSave>[0]> = {},
) => ({
  changeSetId: 'set-1',
  workflowId: 'workflow-1',
  canEdit: true,
  scope: '["set-1","workflow-1"]',
  ready: true,
  onChanged: vi.fn(),
  onSaved: vi.fn(),
  ...overrides,
});

describe('useWorkflowDefinitionSave', () => {
  it('saves the edited workflow, reads it back, and updates the editor baseline', async () => {
    const original = workflow('Original');
    const edited = workflow('Updated');
    const actual = workflow('Updated');
    vi.mocked(saveWorkflowDefinition).mockResolvedValue({});
    vi.mocked(readWorkflowDefinition).mockResolvedValue(actual);
    const config = options();
    const { result } = renderHook(() => useWorkflowDefinitionSave(config));

    await act(async () => result.current.save(edited, original));

    expect(saveWorkflowDefinition).toHaveBeenCalledWith(
      'set-1',
      'workflow-1',
      true,
      edited,
    );
    expect(readWorkflowDefinition).toHaveBeenCalledOnce();
    expect(config.onChanged).toHaveBeenCalledOnce();
    expect(config.onSaved).toHaveBeenCalledWith(actual);
    expect(result.current.notice).toBe(
      'Workflow definition saved to the change set.',
    );
    expect(result.current.isSaving).toBe(false);
  });

  it('warns and leaves the draft unchanged when the server drops edited fields', async () => {
    const original = workflow('Original');
    const edited = workflow('Updated');
    vi.mocked(saveWorkflowDefinition).mockResolvedValue({});
    vi.mocked(readWorkflowDefinition).mockResolvedValue(original);
    const config = options();
    const { result } = renderHook(() => useWorkflowDefinitionSave(config));

    await act(async () => result.current.save(edited, original));

    expect(result.current.notice).toContain(
      'Warning: the server did not retain all changed fields.',
    );
    expect(config.onSaved).not.toHaveBeenCalled();
  });

  it('warns when read-back fails after the save succeeds', async () => {
    const original = workflow('Original');
    const edited = workflow('Updated');
    vi.mocked(saveWorkflowDefinition).mockResolvedValue({});
    vi.mocked(readWorkflowDefinition).mockRejectedValueOnce(
      new Error('Unavailable'),
    );
    const config = options();
    const { result } = renderHook(() => useWorkflowDefinitionSave(config));

    await act(async () => result.current.save(edited, original));

    expect(result.current.notice).toBe(
      'Warning: the workflow was saved, but read-back failed: Unavailable',
    );
    expect(config.onChanged).toHaveBeenCalledOnce();
    expect(config.onSaved).not.toHaveBeenCalled();
  });

  it('reports save failures and does not attempt read-back', async () => {
    const original = workflow('Original');
    const edited = workflow('Updated');
    vi.mocked(saveWorkflowDefinition).mockRejectedValue(
      new Error('Permission denied'),
    );
    const config = options();
    const { result } = renderHook(() => useWorkflowDefinitionSave(config));

    await act(async () => result.current.save(edited, original));

    expect(result.current.error).toBe('Permission denied');
    expect(readWorkflowDefinition).not.toHaveBeenCalled();
    expect(config.onChanged).not.toHaveBeenCalled();
    expect(result.current.isSaving).toBe(false);
  });

  it('does not save a read-only workflow', async () => {
    const original = workflow('Original');
    const config = options({ canEdit: false });
    const { result } = renderHook(() => useWorkflowDefinitionSave(config));

    await act(async () => result.current.save(workflow('Updated'), original));

    expect(saveWorkflowDefinition).not.toHaveBeenCalled();
    expect(readWorkflowDefinition).not.toHaveBeenCalled();
    expect(result.current.isSaving).toBe(false);
  });
});
