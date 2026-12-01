import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OnboardingResourceProgress from './OnboardingResourceProgress';
import { getDataSource } from '../../services/configuredAssetsService';

vi.mock('../../services/configuredAssetsService', () => ({
  getDataSource: vi.fn(),
}));

describe('OnboardingResourceProgress', () => {
  it('displays each resource independently and flags disagreement with session progress', async () => {
    vi.mocked(getDataSource)
      .mockResolvedValueOnce({ kind: 'INTERNAL' } as never)
      .mockRejectedValueOnce(new Error('Unavailable'));
    const items = [
      {
        type: 'RESOURCE_CONFIG',
        key: 'Order',
        action: 'CREATE',
        appliesToWhenLive: 'ALL_TENANTS',
      },
      {
        type: 'RESOURCE_CONFIG',
        key: 'OrderReceipt',
        action: 'CREATE',
        appliesToWhenLive: 'ALL_TENANTS',
      },
      {
        type: 'CONFORMANCE',
        key: 'one',
        action: 'CREATE',
        appliesToWhenLive: 'ALL_TENANTS',
        proposedContent: { resourceType: 'StructureDefinition', type: 'Order' },
      },
      {
        type: 'CONFORMANCE',
        key: 'two',
        action: 'CREATE',
        appliesToWhenLive: 'ALL_TENANTS',
        proposedContent: {
          resourceType: 'StructureDefinition',
          type: 'OrderReceipt',
        },
      },
      {
        type: 'OPERATION',
        key: 'OrderReceipt-submit',
        action: 'CREATE',
        appliesToWhenLive: 'ALL_TENANTS',
        proposedContent: {
          resourceType: 'OperationDefinition',
          resource: ['OrderReceipt'],
        },
      },
    ];
    render(
      <OnboardingResourceProgress
        changeSetId="draft"
        items={items}
        sessionStages={[{ stage: 1, name: 'Model', status: 'NOT_STARTED' }]}
      />,
    );
    expect(
      screen.getByText(/session reports stages as not started/),
    ).toBeInTheDocument();
    const order = screen.getByRole('row', { name: /Order Drafted Not found/ });
    const receipt = screen.getByRole('row', {
      name: /OrderReceipt Drafted Drafted/,
    });
    expect(
      await within(order).findByText('Internal PostgreSQL'),
    ).toBeInTheDocument();
    expect(await within(receipt).findByText('Unavailable')).toBeInTheDocument();
    expect(getDataSource).toHaveBeenCalledWith('OrderReceipt', 'draft');
  });
});
