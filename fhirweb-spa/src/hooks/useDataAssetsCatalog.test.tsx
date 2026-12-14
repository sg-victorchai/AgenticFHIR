import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getDataAssetDefinitionUrls,
  getDataAssetDetails,
  listDataAssets,
} from '../services/fhir/dataAssetsService';
import { useDataAssetsCatalog } from './useDataAssetsCatalog';

vi.mock('../services/fhir/dataAssetsService', () => ({
  listDataAssets: vi.fn(),
  getDataAssetDetails: vi.fn(),
  getDataAssetDefinitionUrls: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

describe('useDataAssetsCatalog', () => {
  it('loads capability resources and definition URLs', async () => {
    vi.mocked(listDataAssets).mockResolvedValue([
      { type: 'Patient' },
      { type: 'StructureDefinition' },
    ]);
    vi.mocked(getDataAssetDefinitionUrls).mockResolvedValue({
      Patient: 'http://example.test/StructureDefinition/Patient',
    });
    const { result } = renderHook(() => useDataAssetsCatalog(null));

    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() =>
      expect(result.current.definitionUrls).toEqual({
        Patient: 'http://example.test/StructureDefinition/Patient',
      }),
    );
    expect(result.current.resources).toEqual([
      { type: 'Patient' },
      { type: 'StructureDefinition' },
    ]);
    expect(getDataAssetDefinitionUrls).toHaveBeenCalledWith(['Patient']);
    expect(result.current.loadError).toBeNull();
  });

  it('loads details for the selected resource and clears them on deselection', async () => {
    const details = {
      structureDefinition: {
        resourceType: 'StructureDefinition',
        id: 'Patient',
      },
      operations: [],
    };
    vi.mocked(listDataAssets).mockResolvedValue([]);
    vi.mocked(getDataAssetDetails).mockResolvedValue(details);
    const patient = { type: 'Patient' };
    const { result, rerender } = renderHook(
      ({ selected }: { selected: { type: string } | null }) =>
        useDataAssetsCatalog(selected as any),
      { initialProps: { selected: null as { type: string } | null } },
    );
    rerender({ selected: patient });
    await waitFor(() => expect(result.current.details).toEqual(details));
    expect(getDataAssetDetails).toHaveBeenCalledWith(patient);
    rerender({ selected: null });
    await waitFor(() => expect(result.current.details).toBeNull());
  });

  it('reports metadata list failures', async () => {
    vi.mocked(listDataAssets).mockRejectedValue(
      new Error('metadata unavailable'),
    );
    const { result } = renderHook(() => useDataAssetsCatalog(null));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe('metadata unavailable');
  });

  it('degrades definition lookup failures to empty results', async () => {
    vi.mocked(listDataAssets).mockResolvedValue([{ type: 'Patient' }]);
    vi.mocked(getDataAssetDefinitionUrls).mockRejectedValue(
      new Error('definition service unavailable'),
    );
    const { result } = renderHook(() => useDataAssetsCatalog(null));
    await waitFor(() => expect(result.current.resources.length).toBe(1));
    await waitFor(() => expect(result.current.definitionUrls).toEqual({}));
  });
});
