import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assignConfiguredAssetWorkflow,
  findWorkflowDefinition,
  listWorkflowDefinitions,
  removeConfiguredAssetWorkflow,
  type WorkflowDefinition,
  type WorkflowDefinitionBundle,
} from '../../services/configuredAssetsService';
import { useWorkflowAssignment } from './useWorkflowAssignment';

vi.mock('../../services/configuredAssetsService', () => ({
  assignConfiguredAssetWorkflow: vi.fn(),
  findWorkflowDefinition: vi.fn(),
  listWorkflowDefinitions: vi.fn(),
  removeConfiguredAssetWorkflow: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const workflow: WorkflowDefinition = {
  resourceType: 'WorkflowDefinition',
  identifier: [{ value: 'patient-visit' }],
  title: 'Patient Visit Workflow',
  stage: [{ stageId: 'registration' }],
};

const bundle: WorkflowDefinitionBundle = {
  resourceType: 'Bundle',
  entry: [{ resource: workflow }],
};

const options = (
  overrides: Partial<Parameters<typeof useWorkflowAssignment>[0]> = {},
) => ({
  resourceType: 'Encounter',
  workflowName: 'patient-visit',
  changeSetId: 'set-1',
  platformAssigned: false,
  onClose: vi.fn(),
  onRefresh: vi.fn(),
  ...overrides,
});

describe('useWorkflowAssignment', () => {
  it('loads suggestions when opened and tracks the loading state', async () => {
    let resolveList!: (value: WorkflowDefinitionBundle) => void;
    vi.mocked(listWorkflowDefinitions).mockImplementation(
      () => new Promise((resolve) => (resolveList = resolve)),
    );
    const { result } = renderHook(() => useWorkflowAssignment(options()));

    act(() => result.current.open('patient-visit'));

    expect(result.current.loadingSuggestions).toBe(true);
    await act(async () => resolveList(bundle));
    expect(result.current.loadingSuggestions).toBe(false);
    expect(result.current.suggestions).toEqual([workflow]);
  });

  it('verifies a matching identifier by reading back the resource', async () => {
    vi.mocked(findWorkflowDefinition).mockResolvedValue(bundle);
    const { result } = renderHook(() => useWorkflowAssignment(options()));
    act(() => result.current.setIdentifier(' patient-visit '));

    await act(async () => result.current.verify());

    expect(findWorkflowDefinition).toHaveBeenCalledWith('patient-visit');
    expect(result.current.verified).toEqual(workflow);
    expect(result.current.dialogError).toBeNull();
  });

  it('reports when the search result does not read back the requested identifier', async () => {
    vi.mocked(findWorkflowDefinition).mockResolvedValue({
      resourceType: 'Bundle',
      entry: [{ resource: { ...workflow, identifier: [{ value: 'other' }] } }],
    });
    const { result } = renderHook(() => useWorkflowAssignment(options()));
    act(() => result.current.setIdentifier('patient-visit'));

    await act(async () => result.current.verify());

    expect(result.current.verified).toBeNull();
    expect(result.current.dialogError).toBe(
      'No WorkflowDefinition was found for identifier “patient-visit”.',
    );
  });

  it('saves a verified assignment and closes and refreshes the catalog', async () => {
    vi.mocked(findWorkflowDefinition).mockResolvedValue(bundle);
    vi.mocked(assignConfiguredAssetWorkflow).mockResolvedValue({
      resourceType: 'Encounter',
      workflowDefinitionIdentifier: 'patient-visit',
      ruleId: 'workflow-bootstrap',
      authoringSource: 'portal',
    });
    const config = options();
    const { result } = renderHook(() => useWorkflowAssignment(config));
    act(() => result.current.setIdentifier('patient-visit'));
    await act(async () => result.current.verify());

    await act(async () => result.current.save());

    expect(assignConfiguredAssetWorkflow).toHaveBeenCalledWith(
      'Encounter',
      'patient-visit',
      'set-1',
    );
    expect(config.onClose).toHaveBeenCalledOnce();
    expect(config.onRefresh).toHaveBeenCalledOnce();
    expect(result.current.saving).toBe(false);
  });

  it('removes an assignment after confirmation and refreshes the catalog', async () => {
    vi.mocked(removeConfiguredAssetWorkflow).mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const config = options();
    const { result } = renderHook(() => useWorkflowAssignment(config));

    await act(async () => result.current.remove());

    expect(window.confirm).toHaveBeenCalledWith(
      'Remove the workflow assignment for Encounter? The WorkflowDefinition itself will not be deleted.',
    );
    expect(removeConfiguredAssetWorkflow).toHaveBeenCalledWith(
      'Encounter',
      'set-1',
    );
    expect(config.onRefresh).toHaveBeenCalledOnce();
    expect(config.onClose).not.toHaveBeenCalled();
  });

  it('keeps verification and mutation failures in their existing error states', async () => {
    vi.mocked(findWorkflowDefinition).mockRejectedValueOnce(
      new Error('Lookup failed'),
    );
    const config = options();
    const { result } = renderHook(() => useWorkflowAssignment(config));
    act(() => result.current.setIdentifier('patient-visit'));

    await act(async () => result.current.verify());
    expect(result.current.dialogError).toBe('Lookup failed');

    vi.mocked(findWorkflowDefinition).mockResolvedValue(bundle);
    await act(async () => result.current.verify());
    vi.mocked(assignConfiguredAssetWorkflow).mockRejectedValue(
      new Error('Assignment failed'),
    );
    await act(async () => result.current.save());
    expect(result.current.dialogError).toBe('Assignment failed');

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(removeConfiguredAssetWorkflow).mockRejectedValue(
      new Error('Removal failed'),
    );
    await act(async () => result.current.remove());
    expect(result.current.actionError).toBe('Removal failed');
    expect(config.onRefresh).not.toHaveBeenCalled();
  });
});
