import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ServiceChangeSetWorkspace from './ServiceChangeSetWorkspace';
import {
  getOnboardingSession,
  listOnboardingSessions,
} from '../../services/configuredAssetsService';
import {
  createServiceChangeSet,
  changeSetAction,
  getServiceChangeSet,
  listServiceChangeSets,
  markChangeSetStage,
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
    readOnly,
    onBack,
    businessLogicProgress,
    eventsProgress,
  }: {
    asset: { resourceType: string };
    readOnly?: boolean;
    onBack: () => void;
    businessLogicProgress?: React.ReactNode;
    eventsProgress?: React.ReactNode;
  }) => (
    <section aria-label="Selected draft resource">
      <h3>{asset.resourceType} details</h3>
      {readOnly && <p>Read-only review</p>}
      {businessLogicProgress}
      {eventsProgress}
      <button type="button" onClick={onBack}>
        Back to resources
      </button>
    </section>
  ),
}));
vi.mock('../../services/configuredAssetsService', () => ({
  getDataSource: vi.fn().mockResolvedValue({ kind: 'INTERNAL' }),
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
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('service change set workspace', () => {
  it('opens the verified linked AI setup from test data', async () => {
    const onOpenSession = vi.fn();
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      etag: '"1"',
      data: {
        serviceChangeSetId: 'draft-1',
        title: 'Order',
        sessionId: 'session-1',
        status: 'DRAFT',
        tenantId: 'default',
        createdBy: 'author',
        needsReview: false,
        permissions: { canEdit: true },
        stages: [],
        items: [],
      },
    });
    vi.mocked(getOnboardingSession).mockResolvedValueOnce({
      sessionId: 'session-1',
      serviceChangeSetId: 'draft-1',
      status: 'IN_PROGRESS',
      stages: [],
    });
    render(
      <ServiceChangeSetWorkspace
        initialId="draft-1"
        initialSection="test-data"
        onBack={vi.fn()}
        onOpenSession={onOpenSession}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Open AI setup' }),
    );
    expect(onOpenSession).toHaveBeenCalledWith('session-1');
  });

  const pendingSet = {
    serviceChangeSetId: 'draft-1',
    title: 'Order',
    status: 'PENDING_REVIEW',
    tenantId: 'default',
    createdBy: 'author',
    needsReview: true,
    items: [
      {
        type: 'BUSINESS_RULE',
        key: 'rule-1',
        action: 'CREATE',
        appliesToWhenLive: 'TENANT',
      },
    ],
    stages: [],
  };

  it('confirms author retraction and reloads the returned draft', async () => {
    const pending = { ...pendingSet, permissions: { canRetract: true } };
    const draft = {
      ...pendingSet,
      status: 'DRAFT',
      permissions: { canSubmit: true },
    };
    vi.mocked(getServiceChangeSet)
      .mockResolvedValueOnce({ data: pending, etag: '"7"' })
      .mockResolvedValueOnce({ data: draft, etag: '"8"' });
    vi.mocked(changeSetAction).mockResolvedValueOnce({
      data: draft,
      etag: '"8"',
    });
    render(
      <ServiceChangeSetWorkspace
        initialId="draft-1"
        initialSection="review"
        onBack={vi.fn()}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Retract submission' }),
    );
    let dialog = screen.getByRole('alertdialog', {
      name: 'Retract submission?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(changeSetAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retract submission' }));
    dialog = screen.getByRole('alertdialog', { name: 'Retract submission?' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Retract submission' }),
    );
    await waitFor(() =>
      expect(changeSetAction).toHaveBeenCalledWith(
        'draft-1',
        'retract',
        '"7"',
        undefined,
      ),
    );
    expect(
      await screen.findByText(/retracted and returned to draft/),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Submit for review' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Retract submission' }),
    ).toBeNull();
  });

  it('does not offer retract without server permission', async () => {
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      data: { ...pendingSet, permissions: { canReject: true } },
      etag: '"7"',
    });
    render(
      <ServiceChangeSetWorkspace
        initialId="draft-1"
        initialSection="review"
        onBack={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole('button', { name: 'Request changes' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Retract submission' }),
    ).toBeNull();
  });

  it('refreshes after a retract conflict without reporting success', async () => {
    const pending = { ...pendingSet, permissions: { canRetract: true } };
    vi.mocked(getServiceChangeSet)
      .mockResolvedValueOnce({ data: pending, etag: '"7"' })
      .mockResolvedValueOnce({ data: pending, etag: '"7"' });
    vi.mocked(changeSetAction).mockRejectedValueOnce(
      Object.assign(new Error('Conflict'), { status: 412 }),
    );
    render(
      <ServiceChangeSetWorkspace
        initialId="draft-1"
        initialSection="review"
        onBack={vi.fn()}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Retract submission' }),
    );
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Retract submission',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Someone changed this onboarding set',
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(getServiceChangeSet).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/retracted and returned to draft/)).toBeNull();
  });

  it('sends a structured request and displays review history after return to draft', async () => {
    const reviewerSet = { ...pendingSet, permissions: { canReject: true } };
    const draft = {
      ...pendingSet,
      status: 'DRAFT',
      permissions: { canSubmit: true },
      reviewNote: 'Rename the field',
      reviewRounds: [
        {
          roundNumber: 1,
          reviewer: 'reviewer',
          reviewedAt: '2026-12-03T00:00:00Z',
          note: 'Rename the field',
          items: ['BUSINESS_RULE:rule-1'],
          elementRef: 'PurchaseOrder.lineItem.medicationCodeableConcept',
          resolved: false,
        },
      ],
    };
    vi.mocked(getServiceChangeSet)
      .mockResolvedValueOnce({ data: reviewerSet, etag: '"7"' })
      .mockResolvedValueOnce({ data: draft, etag: '"8"' });
    vi.mocked(changeSetAction).mockResolvedValueOnce({
      data: draft,
      etag: '"8"',
    });
    render(
      <ServiceChangeSetWorkspace
        initialId="draft-1"
        initialSection="review"
        onBack={vi.fn()}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Request changes' }),
    );
    const form = screen.getByRole('form', { name: 'Request changes' });
    expect(
      within(form).getByRole('button', { name: 'Send request' }),
    ).toBeDisabled();
    fireEvent.change(within(form).getByLabelText('Requested changes'), {
      target: { value: ' Rename the field ' },
    });
    fireEvent.click(within(form).getByRole('checkbox', { name: /rule 1/ }));
    fireEvent.change(
      within(form).getByLabelText('Element reference (optional)'),
      { target: { value: 'PurchaseOrder.lineItem.medicationCodeableConcept' } },
    );
    fireEvent.click(within(form).getByRole('button', { name: 'Send request' }));
    await waitFor(() =>
      expect(changeSetAction).toHaveBeenCalledWith('draft-1', 'reject', '"7"', {
        note: 'Rename the field',
        items: ['BUSINESS_RULE:rule-1'],
        elementRef: 'PurchaseOrder.lineItem.medicationCodeableConcept',
      }),
    );
    const history = await screen.findByRole('region', {
      name: 'Review history',
    });
    expect(history).toHaveTextContent('Round 1 · reviewer');
    expect(history).toHaveTextContent('Unresolved');
    expect(history).toHaveTextContent('Rename the field');
    expect(history).toHaveTextContent('BUSINESS_RULE:rule-1');
    expect(history).toHaveTextContent(
      'PurchaseOrder.lineItem.medicationCodeableConcept',
    );
  });

  it('shows linked session stages and distinct evidence for each resource', async () => {
    const onOpenSession = vi.fn();
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      etag: '"1"',
      data: {
        serviceChangeSetId: 'draft-1',
        sessionId: 'session-1',
        title: 'Order',
        status: 'DRAFT',
        tenantId: 'default',
        createdBy: 'author',
        needsReview: false,
        permissions: {},
        stages: [],
        items: [
          { type: 'RESOURCE_CONFIG', key: 'PurchaseOrder', action: 'CREATE' },
          {
            type: 'RESOURCE_CONFIG',
            key: 'PurchaseOrderReceipt',
            action: 'CREATE',
          },
          {
            type: 'CONFORMANCE',
            key: 'definition',
            action: 'CREATE',
            proposedContent: {
              resourceType: 'StructureDefinition',
              type: 'PurchaseOrder',
            },
          },
          {
            type: 'CONFORMANCE',
            key: 'search',
            action: 'CREATE',
            proposedContent: {
              resourceType: 'SearchParameter',
              base: ['PurchaseOrderReceipt'],
            },
          },
        ],
      },
    } as never);
    vi.mocked(getOnboardingSession).mockResolvedValueOnce({
      sessionId: 'session-1',
      serviceChangeSetId: 'draft-1',
      status: 'IN_PROGRESS',
      stages: [
        { stage: 1, name: 'Model', status: 'NOT_STARTED' },
        {
          stage: 3,
          name: 'Data source',
          status: 'SKIPPED',
          summary: 'internal PostgreSQL',
        },
      ],
    });
    render(
      <ServiceChangeSetWorkspace
        initialId="draft-1"
        onBack={vi.fn()}
        onOpenSession={onOpenSession}
      />,
    );
    const setup = await screen.findByRole('region', {
      name: 'AI-assisted setup',
    });
    expect(await within(setup).findByText('Not started')).toBeInTheDocument();
    expect(
      within(setup).getByText(/Skipped · internal PostgreSQL/),
    ).toBeInTheDocument();
    fireEvent.click(
      within(setup).getByRole('button', {
        name: 'View/Resume Onboarding Setup',
      }),
    );
    expect(onOpenSession).toHaveBeenCalledWith('session-1');
    const progress = screen.getByRole('region', {
      name: 'Resource setup progress',
    });
    const order = within(progress).getByRole('row', {
      name: /PurchaseOrder Drafted Not found/,
    });
    const receipt = within(progress).getByRole('row', {
      name: /PurchaseOrderReceipt Not found Drafted/,
    });
    expect(
      await within(order).findByText('Internal PostgreSQL'),
    ).toBeInTheDocument();
    expect(
      within(receipt).getByText('Internal PostgreSQL'),
    ).toBeInTheDocument();
  });
  it('shows completed session phases alongside conflicting recorded stages', async () => {
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      etag: '"1"',
      data: {
        serviceChangeSetId: 'draft-1',
        sessionId: 'session-1',
        title: 'Order',
        status: 'DRAFT',
        tenantId: 'default',
        createdBy: 'author',
        needsReview: false,
        permissions: {},
        stages: [],
        items: [],
      },
    } as never);
    vi.mocked(getOnboardingSession).mockResolvedValueOnce({
      sessionId: 'session-1',
      serviceChangeSetId: 'draft-1',
      status: 'IN_PROGRESS',
      phaseStatus: { '1': 'complete', '2': 'completed', '3': 'done' },
      stages: [
        { stage: 1, name: 'Model', status: 'NOT_STARTED' },
        { stage: 2, name: 'APIs', status: 'NOT_STARTED' },
        {
          stage: 3,
          name: 'Data sources',
          status: 'SKIPPED',
          summary: 'internal PostgreSQL',
        },
      ],
    });
    render(<ServiceChangeSetWorkspace initialId="draft-1" onBack={vi.fn()} />);
    const setup = await screen.findByRole('region', {
      name: 'AI-assisted setup',
    });
    expect(
      await within(setup).findAllByText(
        'AI phase: Complete · recorded stage: Not started',
      ),
    ).toHaveLength(2);
    expect(
      within(setup).getByText(
        'AI phase: Complete · recorded stage: Skipped · internal PostgreSQL',
      ),
    ).toBeInTheDocument();
  });
  it.each([
    ['test-data', 'Sandbox test data'],
    ['tests', 'Sandbox tests'],
    ['review', 'Review and onboarding changes'],
  ] as const)(
    'opens the %s section when requested',
    async (section, region) => {
      render(
        <ServiceChangeSetWorkspace
          initialId="draft-1"
          initialSection={section}
          onBack={vi.fn()}
        />,
      );
      expect(
        await screen.findByRole('region', { name: region }),
      ).toBeInTheDocument();
    },
  );
  it('requires the exact displayed name before discarding a set with its latest ETag', async () => {
    const item = {
      serviceChangeSetId: 'draft-delete',
      title: 'Purchase Order Onboarding Set',
      status: 'DRAFT',
      tenantId: 'default',
      createdBy: 'author',
      needsReview: false,
      permissions: { canDiscard: true },
      itemCount: 0,
    };
    vi.mocked(listServiceChangeSets)
      .mockResolvedValueOnce([item] as never)
      .mockResolvedValueOnce([{ ...item, status: 'DISCARDED' }] as never);
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      data: item,
      etag: '"latest"',
    } as never);
    vi.mocked(changeSetAction).mockResolvedValueOnce({
      data: { ...item, status: 'DISCARDED' },
      etag: '"next"',
    } as never);
    render(<ServiceChangeSetWorkspace onBack={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Delete Purchase Order Onboarding Set',
      }),
    );
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Delete onboarding set?',
    });
    expect(dialog).toHaveTextContent('record remains available for history');
    const confirm = within(dialog).getByRole('button', {
      name: 'Delete onboarding set',
    });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Onboarding set name'), {
      target: { value: 'purchase order onboarding set' },
    });
    expect(confirm).toBeDisabled();
    expect(changeSetAction).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Onboarding set name'), {
      target: { value: item.title },
    });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(changeSetAction).toHaveBeenCalledWith(
        'draft-delete',
        'discard',
        '"latest"',
      ),
    );
    expect(
      await screen.findByText(/Onboarding set discarded/),
    ).toBeInTheDocument();
    await waitFor(() => expect(listServiceChangeSets).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('No onboarding sets.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Purchase Order Onboarding Set/ }),
    ).toBeNull();
  });

  it('hides discarded sets but retains other statuses on initial load', async () => {
    const item = {
      serviceChangeSetId: 'draft',
      title: 'Active set',
      status: 'DRAFT',
      tenantId: 'default',
      createdBy: 'author',
      needsReview: false,
      permissions: {},
    };
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([
      item,
      {
        ...item,
        serviceChangeSetId: 'discarded',
        title: 'Discarded set',
        status: 'DISCARDED',
      },
      {
        ...item,
        serviceChangeSetId: 'promoted',
        title: 'Promoted set',
        status: 'PROMOTED',
      },
    ] as never);
    render(<ServiceChangeSetWorkspace onBack={vi.fn()} />);
    expect(
      await screen.findByRole('button', { name: /Active set/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Promoted set/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Discarded set/ })).toBeNull();
  });

  it('cancels without discarding and hides delete when permission is absent', async () => {
    const item = {
      serviceChangeSetId: 'draft-delete',
      title: 'Test set',
      status: 'DRAFT',
      tenantId: 'default',
      createdBy: 'author',
      needsReview: false,
      permissions: { canDiscard: true },
    };
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([
      item,
      {
        ...item,
        serviceChangeSetId: 'other',
        title: 'Other set',
        permissions: { canDiscard: false },
      },
    ] as never);
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      data: item,
      etag: '"1"',
    } as never);
    render(<ServiceChangeSetWorkspace onBack={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete Test set' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(changeSetAction).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: 'Delete Other set' }),
    ).toBeNull();
  });

  it('closes the confirmation and refreshes the list on an ETag conflict', async () => {
    const item = {
      serviceChangeSetId: 'draft-delete',
      title: 'Test set',
      status: 'DRAFT',
      tenantId: 'default',
      createdBy: 'author',
      needsReview: false,
      permissions: { canDiscard: true },
    };
    vi.mocked(listServiceChangeSets)
      .mockResolvedValueOnce([item] as never)
      .mockResolvedValueOnce([item] as never);
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      data: item,
      etag: '"1"',
    } as never);
    vi.mocked(changeSetAction).mockRejectedValueOnce(
      Object.assign(new Error('Conflict'), { status: 412 }),
    );
    render(<ServiceChangeSetWorkspace onBack={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete Test set' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText('Onboarding set name'), {
      target: { value: 'Test set' },
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete onboarding set' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Someone changed this onboarding set',
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(listServiceChangeSets).toHaveBeenCalledTimes(2));
  });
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
    fireEvent.click(await screen.findByRole('button', { name: 'Review' }));
    expect(screen.getByText('Tests failed')).toBeTruthy();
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
  it('shows progress in the corresponding tabs and links HTTP(S) URLs', async () => {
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
    expect(
      await screen.findByRole('heading', { name: 'Promotion impact' }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('list', { name: 'Onboarding set stages' }),
    ).toBeNull();
    expect(screen.queryByText('1. Model')).toBeNull();
    expect(screen.queryByText(/Current stage:/)).toBeNull();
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
    expect(
      screen.getByRole('region', {
        name: 'Business logic onboarding set progress',
      }),
    ).toHaveTextContent('In progress');
    expect(
      screen.getByRole('region', { name: 'Events onboarding set progress' }),
    ).toHaveTextContent('Not started');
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

  it('lets reviewers open resource configuration in read-only mode', async () => {
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      etag: '"2"',
      data: {
        serviceChangeSetId: 'draft-1',
        title: 'Submitted set',
        status: 'IN_REVIEW',
        tenantId: 'default',
        createdBy: 'author',
        permissions: { canEdit: false },
        items: [
          { type: 'RESOURCE_CONFIG', key: 'PurchaseOrder', action: 'CREATE' },
        ],
        stages: [],
      },
    } as never);

    render(<ServiceChangeSetWorkspace initialId="draft-1" onBack={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Resources & Configuration',
      }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /View resource configuration/ }),
    );

    expect(await screen.findByText('Read-only review')).toBeTruthy();
    expect(screen.queryByText('This draft is not editable.')).toBeNull();
  });

  it('keeps set-wide stage actions in their respective tabs', async () => {
    const result = {
      etag: '"1"',
      data: {
        serviceChangeSetId: 'draft-1',
        title: 'Test set',
        status: 'DRAFT',
        tenantId: 'default',
        createdBy: 'author',
        needsReview: false,
        permissions: { canEdit: true },
        items: [{ type: 'RESOURCE_CONFIG', key: 'Patient', action: 'CREATE' }],
        stages: [
          { stage: 4, status: 'IN_PROGRESS' },
          { stage: 5, status: 'NOT_STARTED' },
          { stage: 6, status: 'DONE' },
          { stage: 7, status: 'NOT_STARTED' },
          { stage: 8, status: 'NOT_STARTED', blockers: ['Tests required'] },
        ],
      },
    };
    for (let count = 0; count < 5; count++)
      vi.mocked(getServiceChangeSet).mockResolvedValueOnce(result as never);
    vi.mocked(markChangeSetStage).mockResolvedValue({} as never);
    const prompt = vi
      .spyOn(window, 'prompt')
      .mockReturnValueOnce(' ')
      .mockReturnValueOnce('Not applicable');
    render(<ServiceChangeSetWorkspace initialId="draft-1" onBack={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Resources & Configuration' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /View resource configuration/ }),
    );
    const business = screen.getByRole('region', {
      name: 'Business logic onboarding set progress',
    });
    fireEvent.click(
      within(business).getByRole('button', {
        name: 'Mark business logic complete for onboarding set',
      }),
    );
    await waitFor(() =>
      expect(markChangeSetStage).toHaveBeenCalledWith(
        'draft-1',
        4,
        'DONE',
        undefined,
      ),
    );
    await waitFor(() => expect(getServiceChangeSet).toHaveBeenCalledTimes(2));
    const events = screen.getByRole('region', {
      name: 'Events onboarding set progress',
    });
    fireEvent.click(
      within(events).getByRole('button', {
        name: 'Skip events for onboarding set',
      }),
    );
    await waitFor(() =>
      expect(markChangeSetStage).toHaveBeenCalledWith(
        'draft-1',
        5,
        'SKIPPED',
        undefined,
      ),
    );
    await waitFor(() => expect(getServiceChangeSet).toHaveBeenCalledTimes(3));
    fireEvent.click(screen.getByRole('button', { name: 'Test data' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Reopen test data for onboarding set',
      }),
    );
    await waitFor(() =>
      expect(markChangeSetStage).toHaveBeenCalledWith(
        'draft-1',
        6,
        'IN_PROGRESS',
        undefined,
      ),
    );
    await waitFor(() => expect(getServiceChangeSet).toHaveBeenCalledTimes(4));
    fireEvent.click(screen.getByRole('button', { name: 'Tests' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Skip test for onboarding set' }),
    );
    expect(markChangeSetStage).toHaveBeenCalledTimes(3);
    fireEvent.click(
      screen.getByRole('button', { name: 'Skip test for onboarding set' }),
    );
    await waitFor(() =>
      expect(markChangeSetStage).toHaveBeenCalledWith(
        'draft-1',
        7,
        'SKIPPED',
        'Not applicable',
      ),
    );
    prompt.mockRestore();
  });

  it('shows unavailable progress without stage actions for a read-only set', async () => {
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      etag: '"1"',
      data: {
        serviceChangeSetId: 'draft-1',
        title: 'Read only',
        status: 'DRAFT',
        tenantId: 'default',
        createdBy: 'author',
        needsReview: false,
        permissions: { canEdit: false },
        items: [],
        stages: [{ stage: 7, status: 'NOT_STARTED' }],
      },
    } as never);
    render(<ServiceChangeSetWorkspace initialId="draft-1" onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Test data' }));
    expect(
      screen.getByRole('region', { name: 'Test data onboarding set progress' }),
    ).toHaveTextContent('Progress unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Tests' }));
    expect(
      screen.getByRole('region', { name: 'Test onboarding set progress' }),
    ).toHaveTextContent('Not started');
    expect(
      screen.queryByRole('button', { name: 'Skip test for onboarding set' }),
    ).toBeNull();
  });
});
