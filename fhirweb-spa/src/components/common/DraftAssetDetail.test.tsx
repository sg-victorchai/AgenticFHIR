import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DraftAssetDetail from './DraftAssetDetail';
import { getAssetBusinessRules } from '../../services/configuredAssetsService';
import { getServiceChangeSet } from '../../services/serviceChangeSetService';

vi.mock('../../services/configuredAssetsService', () => ({
  getAssetBusinessRules: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../services/serviceChangeSetService', () => ({
  getServiceChangeSet: vi.fn().mockResolvedValue({
    etag: '"1"',
    data: {
      items: [
        {
          type: 'RESOURCE_CONFIG',
          key: 'PurchaseOrderReceipt',
          action: 'CREATE',
          appliesToWhenLive: 'ALL_TENANTS',
          proposedContent: {
            resourceType: 'PurchaseOrderReceipt',
            interactions: {
              read: true,
              create: true,
              update: false,
              delete: false,
            },
            operations: { validate: true },
          },
        },
        {
          type: 'CONFORMANCE',
          key: 'http://fhir4java.org/StructureDefinition/PurchaseOrderReceipt',
          action: 'CREATE',
          appliesToWhenLive: 'ALL_TENANTS',
          proposedContent: {
            resourceType: 'StructureDefinition',
            name: 'PurchaseOrderReceipt',
            differential: {
              element: [{ path: 'PurchaseOrderReceipt.receiptLine' }],
            },
          },
        },
        {
          type: 'CONFORMANCE',
          key: 'http://fhir4java.org/SearchParameter/PurchaseOrderReceipt-purchase-order',
          action: 'CREATE',
          appliesToWhenLive: 'ALL_TENANTS',
          proposedContent: {
            resourceType: 'SearchParameter',
            code: 'purchase-order',
            expression: 'PurchaseOrderReceipt.purchaseOrder',
          },
        },
        {
          type: 'OPERATION',
          key: 'PurchaseOrderReceipt-validate',
          action: 'CREATE',
          appliesToWhenLive: 'ALL_TENANTS',
          proposedContent: {
            resourceType: 'OperationDefinition',
            name: 'validate',
            code: 'validate',
          },
        },
      ],
    },
  }),
}));
vi.mock('./BusinessRuleManager', () => ({
  default: () => <div>Rule editor</div>,
}));
vi.mock('./EventTriggerManager', () => ({
  default: () => <div>Event editor</div>,
}));
vi.mock('./DataSourcePanel', () => ({
  default: () => <div>Data source editor</div>,
}));
vi.mock('./DraftWorkflowPanel', () => ({
  default: ({
    onOpenRules,
    onOpenWorkflows,
  }: {
    onOpenRules: () => void;
    onOpenWorkflows?: () => void;
  }) => (
    <div>
      Workflow editor
      <button type="button" onClick={onOpenRules}>
        Review business rules
      </button>
      <button type="button" onClick={onOpenWorkflows}>
        Open workflows &amp; templates
      </button>
    </div>
  ),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('draft asset detail', () => {
  it('navigates from workflow guidance to the rules and workflow sections', () => {
    const openWorkflows = vi.fn();
    render(
      <DraftAssetDetail
        asset={{
          resourceType: 'PurchaseOrderReceipt',
          authoringSource: 'portal',
          enabled: true,
          fhirVersions: ['R5'],
          businessRuleCount: 0,
          workflowName: null,
          status: 'DRAFT',
        }}
        changeSetId="draft-1"
        onBack={vi.fn()}
        onOpenChangeSet={vi.fn()}
        onOpenWorkflows={openWorkflows}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Workflow' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Open workflows & templates' }),
    );
    expect(openWorkflows).toHaveBeenCalledOnce();
    fireEvent.click(
      screen.getByRole('button', { name: 'Review business rules' }),
    );
    expect(screen.getByText('Rule editor')).toBeVisible();
  });
  it('shows set progress only in the matching configuration tabs', () => {
    render(
      <DraftAssetDetail
        asset={{
          resourceType: 'PurchaseOrderReceipt',
          authoringSource: 'portal',
          enabled: true,
          fhirVersions: ['R5'],
          businessRuleCount: 0,
          workflowName: null,
          status: 'DRAFT',
        }}
        changeSetId="draft-1"
        onBack={vi.fn()}
        onOpenChangeSet={vi.fn()}
        businessLogicProgress={<div>Set business progress</div>}
        eventsProgress={<div>Set event progress</div>}
      />,
    );
    expect(screen.queryByText('Set business progress')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Business Rules' }));
    expect(screen.getByText('Set business progress')).toBeInTheDocument();
    expect(screen.queryByText('Set event progress')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Workflow' }));
    expect(screen.getByText('Set business progress')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Events' }));
    expect(screen.getByText('Set event progress')).toBeInTheDocument();
    expect(screen.queryByText('Set business progress')).toBeNull();
  });
  it('loads draft rules from the selected sandbox', async () => {
    render(
      <DraftAssetDetail
        asset={{
          resourceType: 'PurchaseOrderReceipt',
          authoringSource: 'portal',
          enabled: true,
          fhirVersions: ['R5'],
          businessRuleCount: 0,
          workflowName: null,
          status: 'DRAFT',
        }}
        changeSetId="draft-1"
        onBack={vi.fn()}
        onOpenChangeSet={vi.fn()}
      />,
    );
    expect(
      screen.getByText('Proposed configuration · not live until promotion'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(getAssetBusinessRules).toHaveBeenCalledWith(
        'PurchaseOrderReceipt',
        'draft-1',
      ),
    );
    expect(getServiceChangeSet).toHaveBeenCalledWith('draft-1');
  });

  it('shows the draft definition, API interactions, extended operations, and search parameters', async () => {
    render(
      <DraftAssetDetail
        asset={{
          resourceType: 'PurchaseOrderReceipt',
          authoringSource: 'portal',
          enabled: true,
          fhirVersions: ['R5'],
          businessRuleCount: 0,
          workflowName: null,
          status: 'DRAFT',
        }}
        changeSetId="draft-1"
        onBack={vi.fn()}
        onOpenChangeSet={vi.fn()}
      />,
    );

    const definitionSection = await screen.findByRole('region', {
      name: 'Draft resource definition',
    });
    expect(definitionSection).toHaveTextContent('StructureDefinition');
    expect(definitionSection).toHaveTextContent('PurchaseOrderReceipt');
    expect(
      within(definitionSection).getByRole('columnheader', { name: 'Card.' }),
    ).toBeTruthy();
    expect(
      within(definitionSection).getByRole('columnheader', {
        name: 'Description & Constraints',
      }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Interactions & Operations' }),
    );
    expect(await screen.findByText('READ · Enabled')).toBeTruthy();
    expect(screen.getByText('UPDATE · Disabled')).toBeTruthy();
    expect(screen.getByText('$validate · Enabled')).toBeTruthy();
    fireEvent.click(screen.getByText('PurchaseOrderReceipt-validate'));
    expect(
      screen.getByRole('region', { name: 'Draft interactions and operations' }),
    ).toHaveTextContent('OperationDefinition');

    fireEvent.click(screen.getByRole('button', { name: 'Search Parameters' }));
    expect(
      await screen.findByRole('region', { name: 'Draft search parameters' }),
    ).toHaveTextContent('purchase-order');
    expect(
      screen.getByRole('region', { name: 'Draft search parameters' }),
    ).toHaveTextContent('PurchaseOrderReceipt.purchaseOrder');
    const searchSection = screen.getByRole('region', {
      name: 'Draft search parameters',
    });
    expect(
      within(searchSection).getByRole('columnheader', { name: 'Name' }),
    ).toBeTruthy();
    expect(
      within(searchSection).getByRole('columnheader', { name: 'Type' }),
    ).toBeTruthy();
    expect(
      within(searchSection).getByRole('columnheader', { name: 'Description' }),
    ).toBeTruthy();
  });
});
