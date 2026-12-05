import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OnboardingResourceProgress, {
  draftStageEvidence,
} from './OnboardingResourceProgress';
import { getDataSource } from '../../services/configuredAssetsService';

vi.mock('../../services/configuredAssetsService', () => ({
  getDataSource: vi.fn(),
}));

describe('OnboardingResourceProgress', () => {
  it('requires active model and API evidence for every draft resource', () => {
    const item = (
      type: string,
      key: string,
      action: string,
      proposedContent?: unknown,
    ) => ({
      type,
      key,
      action,
      proposedContent,
      appliesToWhenLive: 'TENANT',
    });
    const resources = [
      item('RESOURCE_CONFIG', 'Order', 'CREATE'),
      item('RESOURCE_CONFIG', 'Receipt', 'CREATE'),
    ];
    const model = [
      item('CONFORMANCE', 'order-model', 'CREATE', {
        resourceType: 'StructureDefinition',
        type: 'Order',
      }),
      item('CONFORMANCE', 'receipt-model', 'CREATE', {
        resourceType: 'StructureDefinition',
        type: 'Receipt',
      }),
    ];
    const apis = [
      item('CONFORMANCE', 'order-search', 'CREATE', {
        resourceType: 'SearchParameter',
        base: ['Order'],
      }),
      item('OPERATION', 'receipt-op', 'CREATE', { resource: ['Receipt'] }),
    ];
    expect(draftStageEvidence([])).toEqual({ model: false, apis: false });
    expect(draftStageEvidence([...resources, ...model, ...apis])).toEqual({
      model: true,
      apis: true,
    });
    expect(draftStageEvidence([...resources, model[0], ...apis])).toEqual({
      model: false,
      apis: true,
    });
    expect(
      draftStageEvidence([
        ...resources,
        ...model,
        apis[0],
        { ...apis[1], action: 'DELETE' },
      ]),
    ).toEqual({ model: true, apis: false });
  });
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
