import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConfiguredAssetDetail } from '../../services/configuredAssetsService';
import ServiceDetailSummary from './ServiceDetailSummary';

afterEach(cleanup);
describe('service detail summary', () => {
  it('keeps disclosure identifiers and parent navigation intent', () => {
    const detail: ConfiguredAssetDetail = {
      resourceType: 'Claim',
      authoringSource: 'platform',
      enabled: true,
      fhirVersions: ['R5'],
      businessRuleCount: 2,
      eventTriggerCount: 1,
      workflowName: null,
      interactions: { read: true, create: false },
      profileUrls: [],
      nlSearchSynonyms: [],
      embeddingEnabled: false,
    };
    const onSection = vi.fn();
    render(<ServiceDetailSummary detail={detail} onSection={onSection} />);
    expect(
      screen.getByText(/Platform configuration is read-only/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Search Parameters' }));
    expect(onSection).toHaveBeenCalledWith('configured-Search-Parameters');
    expect(
      screen.getByRole('button', { name: '1 Interactions' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '2 Business Rules' }),
    ).toBeInTheDocument();
  });
});
