import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConfiguredAsset } from '../../services/configuredAssetsService';
import ConfiguredAssetsList from './ConfiguredAssetsList';

afterEach(cleanup);
const asset: ConfiguredAsset = {
  resourceType: 'Claim',
  authoringSource: 'portal',
  enabled: true,
  fhirVersions: ['R5'],
  businessRuleCount: 2,
  workflowName: null,
};
describe('configured asset listing', () => {
  it('delegates selection and disabling using the complete asset', () => {
    const onSelect = vi.fn();
    const onDisable = vi.fn();
    render(
      <ConfiguredAssetsList
        assets={[asset]}
        total={1}
        draftResourcesOnly={false}
        canDeleteAssets
        onSelect={onSelect}
        onDisable={onDisable}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'View Claim configuration' }),
    );
    expect(onSelect).toHaveBeenCalledWith(asset);
    fireEvent.click(screen.getByRole('button', { name: 'Disable asset' }));
    expect(onDisable).toHaveBeenCalledWith(asset);
  });
  it.each([
    { ...asset, authoringSource: 'platform' as const },
    { ...asset, status: 'DRAFT' as const },
    { ...asset, enabled: false },
  ])('never disables protected assets', (protectedAsset) => {
    render(
      <ConfiguredAssetsList
        assets={[protectedAsset]}
        total={1}
        draftResourcesOnly={false}
        canDeleteAssets
        onSelect={vi.fn()}
        onDisable={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Disable asset' })).toBeNull();
  });
  it('does not offer live disabling inside a change set', () => {
    render(
      <ConfiguredAssetsList
        assets={[asset]}
        total={1}
        draftResourcesOnly={false}
        canDeleteAssets
        changeSetId="draft"
        onSelect={vi.fn()}
        onDisable={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Disable asset' })).toBeNull();
  });
});
