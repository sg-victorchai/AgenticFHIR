import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ServiceChangeSetWorkspace from './ServiceChangeSetWorkspace';
import {
  getOnboardingSession,
  listOnboardingSessions,
} from '../../services/configuredAssetsService';
import {
  createServiceChangeSet,
  getServiceChangeSet,
  listServiceChangeSets,
} from '../../services/serviceChangeSetService';

vi.mock('./SandboxTestsPanel', () => ({
  default: () => <div>Test evidence</div>,
}));
vi.mock('./SandboxTestCaseManager', () => ({
  default: ({
    changeSetId,
    onChanged,
  }: {
    changeSetId: string;
    onChanged: () => void;
  }) => <button onClick={onChanged}>Change tests for {changeSetId}</button>,
}));
vi.mock('./DraftAssetDetail', () => ({
  default: ({
    asset,
    onBack,
  }: {
    asset: { resourceType: string };
    onBack: () => void;
  }) => (
    <section aria-label="Selected draft resource">
      <h3>{asset.resourceType} details</h3>
      <button type="button" onClick={onBack}>
        Back to resources
      </button>
    </section>
  ),
}));
vi.mock('../../services/configuredAssetsService', () => ({
  listOnboardingSessions: vi.fn().mockResolvedValue([]),
  getOnboardingSession: vi.fn().mockResolvedValue({ stages: [] }),
}));
vi.mock('../../services/serviceChangeSetService', () => ({
  getServiceChangeSet: vi.fn().mockResolvedValue({
    etag: '"1"',
    data: {
      serviceChangeSetId: 'draft-1',
      title: 'Test change set',
      status: 'DRAFT',
      tenantId: 'default',
      createdBy: 'author',
      items: [],
      permissions: { canSubmit: true, canDiscard: true },
      stages: [
        {
          stage: 8,
          name: 'Review',
          status: 'NOT_STARTED',
          blockers: ['Tests failed'],
        },
      ],
    },
  }),
  listServiceChangeSets: vi.fn(),
  createServiceChangeSet: vi.fn(),
  markChangeSetStage: vi.fn(),
  validateServiceChangeSet: vi.fn(),
  changeSetAction: vi.fn(),
  removeChangeSetItem: vi.fn(),
  setChangeSetItemScope: vi.fn(),
  ChangeSetError: Error,
}));
afterEach(cleanup);

describe('service change set workspace', () => {
  it('creates a draft and opens its detail', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([]);
    vi.mocked(createServiceChangeSet).mockResolvedValueOnce({
      data: { serviceChangeSetId: 'draft-1' } as never,
      etag: '"1"',
    });
    render(<ServiceChangeSetWorkspace onBack={vi.fn()} />);
    await screen.findByText('No onboarding sets.');
    fireEvent.click(screen.getByRole('button', { name: 'New Onboarding Set' }));
    fireEvent.change(screen.getByLabelText('Onboarding Set title'), {
      target: { value: 'New rules' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Create Onboarding Set' }),
    );
    await waitFor(() =>
      expect(createServiceChangeSet).toHaveBeenCalledWith('New rules'),
    );
    expect(await screen.findByText('Test change set')).toBeTruthy();
  });
  it('uses the onboarding resource name instead of a session UUID', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([
      {
        serviceChangeSetId: 'draft-1',
        title: 'Onboarding session 97450756-f0ef-4279-bfe5-02d808972db6',
        status: 'DRAFT',
        tenantId: 'default',
        createdBy: 'author',
        createdAt: '2026-11-20T09:00:00Z',
        updatedAt: '2026-11-21T10:30:00Z',
        updatedBy: 'reviewer',
        itemCount: 19,
        needsReview: false,
        permissions: { canEdit: true },
      },
    ] as never);
    vi.mocked(listOnboardingSessions).mockResolvedValueOnce([
      {
        sessionId: '97450756-f0ef-4279-bfe5-02d808972db6',
        status: 'IN_PROGRESS',
      },
    ]);
    vi.mocked(getOnboardingSession).mockResolvedValueOnce({
      sessionId: '97450756-f0ef-4279-bfe5-02d808972db6',
      entityName: 'PurchaseOrder',
      status: 'IN_PROGRESS',
    });
    render(<ServiceChangeSetWorkspace onBack={vi.fn()} />);
    const onboardingSet = await screen.findByRole('button', {
      name: /Purchase Order Onboarding Set/,
    });
    expect(onboardingSet).toHaveTextContent(/Updated .+ · Updated by reviewer/);
  });
  it('disables review submission while stage eight has blockers', async () => {
    render(<ServiceChangeSetWorkspace initialId="draft-1" onBack={vi.fn()} />);
    expect(await screen.findByText('Tests failed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(
      screen.getByText(
        /Submit for review becomes available after the Review stage blockers are resolved/,
      ),
    ).toBeTruthy();
    expect(
      (
        screen.getByRole('button', {
          name: 'Submit for review',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole('button', {
          name: 'Discard onboarding set',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
  it('refreshes change-set metadata when sandbox test cases change', async () => {
    vi.mocked(getServiceChangeSet).mockClear();
    render(<ServiceChangeSetWorkspace initialId="draft-1" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tests' }));
    await screen.findByText('Test evidence');
    fireEvent.click(screen.getByRole('button', { name: 'Manage test cases' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Change tests for draft-1' }),
    );
    await waitFor(() => expect(getServiceChangeSet).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Test evidence')).toBeTruthy();
  });
  it('shows the current stage, clarifies unavailable progress, and links HTTP(S) URLs', async () => {
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      etag: '"1"',
      data: {
        serviceChangeSetId: 'draft-1',
        title: 'Onboarding session 97450756-f0ef-4279-bfe5-02d808972db6',
        status: 'DRAFT',
        tenantId: 'default',
        createdBy: 'author',
        updatedAt: '2026-11-27T09:15:00Z',
        items: [
          {
            type: 'CONFORMANCE',
            key: 'http://example.test/StructureDefinition/PurchaseOrder',
            action: 'CREATE',
            appliesToWhenLive: 'TENANT',
            proposedContent: {
              url: 'https://example.test/StructureDefinition/PurchaseOrder',
              unsafe: 'javascript:alert(1)',
            },
          },
          {
            type: 'RESOURCE_CONFIG',
            key: 'PurchaseOrder',
            action: 'CREATE',
            appliesToWhenLive: 'ALL_TENANTS',
          },
          {
            type: 'RESOURCE_CONFIG',
            key: 'PurchaseOrderReceipt',
            action: 'CREATE',
            appliesToWhenLive: 'ALL_TENANTS',
          },
          {
            type: 'CONFORMANCE',
            key: 'http://example.test/StructureDefinition/PurchaseOrderReceipt',
            action: 'CREATE',
            appliesToWhenLive: 'ALL_TENANTS',
            proposedContent: {
              resourceType: 'StructureDefinition',
              type: 'PurchaseOrderReceipt',
            },
          },
          {
            type: 'CONFORMANCE',
            key: 'http://example.test/SearchParameter/PurchaseOrder-identifier',
            action: 'CREATE',
            appliesToWhenLive: 'ALL_TENANTS',
            proposedContent: {
              resourceType: 'SearchParameter',
              base: ['PurchaseOrder'],
            },
          },
          {
            type: 'CONFORMANCE',
            key: 'http://example.test/SearchParameter/PurchaseOrderReceipt-purchase-order',
            action: 'CREATE',
            appliesToWhenLive: 'ALL_TENANTS',
            proposedContent: {
              resourceType: 'SearchParameter',
              base: ['PurchaseOrderReceipt'],
            },
          },
        ],
        permissions: { canEdit: true },
        stages: [
          { stage: 4, name: 'Business logic', status: 'IN_PROGRESS' },
          { stage: 5, name: 'Events', status: 'NOT_STARTED' },
          { stage: 6, name: 'Test data', status: 'DONE' },
          {
            stage: 7,
            name: 'Test',
            status: 'IN_PROGRESS',
            summary: '15 of 18 tests passed; failed: receipt-over-order-50',
            blockers: ['failing tests: receipt-over-order-50'],
          },
          {
            stage: 8,
            name: 'Review & promote',
            status: 'NOT_STARTED',
            blockers: ['failing tests: receipt-over-order-50'],
          },
        ],
      },
    } as never);
    vi.mocked(getOnboardingSession).mockResolvedValueOnce({
      sessionId: '97450756-f0ef-4279-bfe5-02d808972db6',
      status: 'IN_PROGRESS',
      stages: [
        { stage: 1, name: 'Model', status: 'NOT_STARTED' },
        { stage: 2, name: 'APIs', status: 'NOT_STARTED' },
        { stage: 3, name: 'Data sources', status: 'DONE' },
      ],
    });
    render(<ServiceChangeSetWorkspace initialId="draft-1" onBack={vi.fn()} />);
    expect(await screen.findByText('1. Model')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByText('Progress unavailable')).toBeNull(),
    );
    expect(
      screen.queryByText(/Progress for Model, APIs, and Data sources/),
    ).toBeNull();
    for (const stageName of ['1. Model', '2. APIs', '3. Data sources']) {
      const stage = screen.getByText(stageName).closest('li');
      expect(stage).toHaveTextContent('Complete');
    }
    expect(screen.getByRole('status')).toHaveTextContent(
      'Current stage: 7 of 8 · Test',
    );
    expect(
      screen.getByText(
        'Resource configurations and StructureDefinitions are present in this onboarding set.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Search parameters or operations are present for each drafted resource.',
      ),
    ).toBeTruthy();
    const resourceSummary = screen.getByRole('region', {
      name: 'Resources in this onboarding set',
    });
    expect(resourceSummary).toHaveTextContent('Purchase Order');
    expect(resourceSummary).toHaveTextContent('Purchase Order Receipt');
    expect(
      screen.getByRole('heading', { name: 'Promotion impact' }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /would take effect in the live catalog if this onboarding set is promoted/i,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('No promotion impact summary is available yet.'),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'View draft resources' }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Resources & Configuration' }),
    );
    expect(
      screen.getByText(
        'Select a resource to review its definition, APIs, search parameters, rules, workflow, events, and data source.',
      ),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: /Purchase Order Receipt/ }),
    );
    expect(
      await screen.findByRole('heading', {
        name: 'PurchaseOrderReceipt details',
      }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to resources' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(
      screen.getByText(
        /Submit for review becomes available after the Review stage blockers are resolved/,
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Last updated:/)).toBeTruthy();
    expect(screen.getByText(/Created by: author/)).toBeTruthy();
    const changeSummary = screen
      .getAllByText('Add resource definition')
      .map((label) => label.closest('summary'))
      .find((summary) => {
        const text = summary?.textContent || '';
        return (
          text.includes('Purchase Order') &&
          !text.includes('Purchase Order Receipt')
        );
      });
    expect(changeSummary).toBeTruthy();
    expect(changeSummary).toHaveTextContent('Purchase Order');
    fireEvent.click(changeSummary!);
    expect(
      screen.getByRole('link', {
        name: 'http://example.test/StructureDefinition/PurchaseOrder',
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'All onboarding changes' }),
    ).toBeTruthy();
    const url = await screen.findByRole('link', {
      name: 'https://example.test/StructureDefinition/PurchaseOrder',
    });
    expect(url.getAttribute('rel')).toContain('noopener');
    expect(screen.queryByRole('link', { name: /javascript:/ })).toBeNull();
  });
});
