import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  disableConfiguredAsset,
  getAssetBusinessRules,
  getConfiguredAsset,
  getConfiguredAssetWorkflow,
  listConfiguredAssets,
} from '../services/configuredAssetsService';
import { useConfiguredAssetCatalogData } from './useConfiguredAssetCatalogData';

vi.mock('../services/configuredAssetsService', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('../services/configuredAssetsService')
    >();
  return {
    ...actual,
    disableConfiguredAsset: vi.fn(),
    getAssetBusinessRules: vi.fn(),
    getConfiguredAsset: vi.fn(),
    getConfiguredAssetWorkflow: vi.fn(),
    listConfiguredAssets: vi.fn(),
  };
});

afterEach(() => vi.clearAllMocks());

describe('useConfiguredAssetCatalogData', () => {
  it('loads the asset list in the selected sandbox and disables an asset in place', async () => {
    vi.mocked(listConfiguredAssets).mockResolvedValue([
      { resourceType: 'Patient', enabled: true },
    ] as any);
    vi.mocked(disableConfiguredAsset).mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useConfiguredAssetCatalogData(null, 'draft-1', 0),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(listConfiguredAssets).toHaveBeenCalledWith('draft-1');
    expect(result.current.assets).toEqual([
      { resourceType: 'Patient', enabled: true },
    ]);
    await act(async () => result.current.disableAsset('Patient'));
    expect(disableConfiguredAsset).toHaveBeenCalledWith('Patient');
    expect(result.current.assets[0].enabled).toBe(false);
    expect(result.current.assetActionError).toBeNull();
  });

  it('loads asset, rules, and optional workflow while keeping rule failure local', async () => {
    const selectedAsset = {
      resourceType: 'Observation',
      workflowName: 'checks',
    };
    const workflow = { resourceType: 'WorkflowDefinition', stage: [] };
    vi.mocked(getConfiguredAsset).mockResolvedValue(selectedAsset as any);
    vi.mocked(getAssetBusinessRules).mockRejectedValue(
      new Error('rules unavailable'),
    );
    vi.mocked(getConfiguredAssetWorkflow).mockResolvedValue(workflow as any);

    const { result } = renderHook(() =>
      useConfiguredAssetCatalogData('Observation', undefined, 0),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.detail).toEqual(selectedAsset);
    expect(result.current.loadedDetailKey).toBe('Observation:');
    expect(result.current.rulesError).toBe('rules unavailable');
    expect(result.current.workflow).toEqual(workflow);
    expect(result.current.error).toBeNull();
  });

  it('reports the primary asset failure and disable mutation failure', async () => {
    vi.mocked(getConfiguredAsset).mockRejectedValue(
      new Error('asset unavailable'),
    );
    vi.mocked(disableConfiguredAsset).mockRejectedValue(
      new Error('disable denied'),
    );
    const { result } = renderHook(() =>
      useConfiguredAssetCatalogData('Patient', undefined, 0),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('asset unavailable');

    await act(async () => {
      await expect(result.current.disableAsset('Patient')).rejects.toThrow(
        'disable denied',
      );
    });
    expect(result.current.assetActionError).toBe('disable denied');
  });
});
