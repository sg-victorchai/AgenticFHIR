import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorkflowApprovalsPage from './WorkflowApprovalsPage';
import { listServiceChangeSets } from '../services/serviceChangeSetService';
import {
  decideWorkflowApproval,
  getServiceCapabilities,
  getWorkflowApprovalInstance,
  listMyOperationGroups,
  listMyPendingWorkflowApprovals,
  reassignWorkflowApproval,
} from '../services/configuredAssetsService';

vi.mock('../services/configuredAssetsService', () => ({
  decideWorkflowApproval: vi.fn(),
  getWorkflowApprovalInstance: vi.fn(),
  getServiceCapabilities: vi
    .fn()
    .mockResolvedValue({ userId: 'user-1', roles: [] }),
  listMyOperationGroups: vi
    .fn()
    .mockResolvedValue([
      { groupCode: 'finance-approver', displayName: 'Finance', active: true },
    ]),
  listMyPendingWorkflowApprovals: vi.fn(),
  reassignWorkflowApproval: vi.fn(),
}));
vi.mock('../services/serviceChangeSetService', () => ({
  listServiceChangeSets: vi.fn().mockResolvedValue([]),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/');
});

describe('WorkflowApprovalsPage', () => {
  it('shows the next approval and prevents the previous approver from deciding it', async () => {
    vi.mocked(getServiceCapabilities).mockResolvedValueOnce({
      userId: 'po-platform-admin',
      roles: [],
    } as never);
    vi.mocked(listMyOperationGroups).mockResolvedValueOnce([]);
    vi.mocked(listMyPendingWorkflowApprovals)
      .mockResolvedValueOnce([
        {
          resourceType: 'WorkflowInstance',
          id: 'order',
          pendingApproval: {
            stageId: 'stage-1',
            assignedTo: 'po-platform-admin',
          },
        },
      ])
      .mockResolvedValue([]);
    const next = {
      resourceType: 'WorkflowInstance' as const,
      id: 'order',
      currentStage: 'stage-2',
      pendingApproval: { stageId: 'stage-2', group: 'PO_BIZ_APPROVAL' },
    };
    vi.mocked(decideWorkflowApproval).mockResolvedValueOnce(next);
    vi.mocked(getWorkflowApprovalInstance).mockResolvedValueOnce(next);
    render(<WorkflowApprovalsPage />);
    const approve = await screen.findByRole('button', { name: 'Approve' });
    await waitFor(() => expect(approve).toBeEnabled());
    fireEvent.click(approve);
    fireEvent.click(
      within(screen.getByRole('form', { name: 'approve approval' })).getByRole(
        'button',
        { name: 'Confirm approval' },
      ),
    );
    expect(await screen.findByText(/Next approval: stage-2/)).toHaveTextContent(
      'PO_BIZ_APPROVAL',
    );
    expect(
      screen.queryByRole('button', { name: 'Confirm approval' }),
    ).toBeNull();
    fireEvent.change(screen.getByLabelText('WorkflowInstance ID'), {
      target: { value: 'order' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open instance' }));
    expect(
      await screen.findByText('Operation group: PO_BIZ_APPROVAL'),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();
    expect(
      screen.getByText(
        'This approval is assigned to another user or operation group.',
      ),
    ).toBeVisible();
    expect(decideWorkflowApproval).toHaveBeenCalledTimes(1);
  });
  it('allows an active group member to decide a manually opened approval', async () => {
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([]);
    vi.mocked(getWorkflowApprovalInstance).mockResolvedValueOnce({
      resourceType: 'WorkflowInstance',
      id: 'order',
      pendingApproval: { group: 'finance-approver' },
    });
    render(<WorkflowApprovalsPage />);
    fireEvent.change(screen.getByLabelText('WorkflowInstance ID'), {
      target: { value: 'order' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open instance' }));
    const approve = await screen.findByRole('button', { name: 'Approve' });
    await waitFor(() => expect(approve).toBeEnabled());
    fireEvent.click(approve);
    expect(
      screen.getByRole('button', { name: 'Confirm approval' }),
    ).toBeEnabled();
  });
  it('opens a linked sandbox and prefills the instance without making a decision', async () => {
    window.history.replaceState(
      {},
      '',
      '/my-approvals?sandbox=set%2F1&instance=po%2Fone',
    );
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([]);
    vi.mocked(getWorkflowApprovalInstance).mockResolvedValue({
      resourceType: 'WorkflowInstance',
      id: 'po/one',
      pendingApproval: {},
    });
    vi.mocked(decideWorkflowApproval).mockResolvedValue({
      resourceType: 'WorkflowInstance',
      id: 'po/one',
    });
    render(<WorkflowApprovalsPage />);
    expect(screen.getByText('Sandbox: set/1')).toBeVisible();
    expect(screen.getByLabelText('WorkflowInstance ID')).toHaveValue('po/one');
    await waitFor(() =>
      expect(listMyPendingWorkflowApprovals).toHaveBeenCalledWith('set/1'),
    );
    expect(listMyPendingWorkflowApprovals).not.toHaveBeenCalledWith(undefined);
    expect(getWorkflowApprovalInstance).not.toHaveBeenCalled();
    expect(decideWorkflowApproval).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open instance' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    const form = screen.getByRole('form', { name: 'reject approval' });
    fireEvent.change(within(form).getByLabelText(/Comment/), {
      target: { value: 'Not approved' },
    });
    fireEvent.click(
      within(form).getByRole('button', { name: 'Confirm rejection' }),
    );
    await waitFor(() =>
      expect(decideWorkflowApproval).toHaveBeenCalledWith(
        'po/one',
        'reject',
        'Not approved',
        'set/1',
      ),
    );
    expect(getWorkflowApprovalInstance).toHaveBeenCalledWith('po/one', 'set/1');
  });
  it('lets users select an available onboarding set', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([
      {
        serviceChangeSetId: 'set-1',
        title: 'Purchase Orders',
        status: 'DRAFT',
      } as never,
    ]);
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([]);
    render(<WorkflowApprovalsPage />);
    fireEvent.change(
      await screen.findByLabelText('Available onboarding sets'),
      { target: { value: 'set-1' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open sandbox' }));
    expect(await screen.findByText('Sandbox: set-1')).toBeVisible();
    expect(listMyPendingWorkflowApprovals).toHaveBeenCalledWith('set-1');
  });
  it('switches environments without keeping live approvals or open decision forms', async () => {
    let resolveLive!: (
      instances: Awaited<ReturnType<typeof listMyPendingWorkflowApprovals>>,
    ) => void;
    vi.mocked(listMyPendingWorkflowApprovals)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveLive = resolve;
          }),
      )
      .mockResolvedValue([
        {
          resourceType: 'WorkflowInstance',
          id: 'sandbox-1',
          subjectReference: { reference: 'PurchaseOrder/po-draft' },
          pendingApproval: {},
        },
      ]);
    render(<WorkflowApprovalsPage />);
    expect(screen.getByText('Live approvals')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Onboarding set ID'), {
      target: { value: 'set-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open sandbox' }));
    expect(await screen.findByText('PurchaseOrder/po-draft')).toBeVisible();
    expect(screen.getByText('Sandbox: set-1')).toBeVisible();
    expect(listMyPendingWorkflowApprovals).toHaveBeenCalledWith('set-1');
    resolveLive([
      {
        resourceType: 'WorkflowInstance',
        id: 'stale-live',
        pendingApproval: {},
      },
    ]);
    await waitFor(() =>
      expect(
        screen.queryByText('WorkflowInstance/stale-live'),
      ).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(
      screen.getByRole('form', { name: 'approve approval' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Return to live' }));
    expect(
      screen.queryByRole('form', { name: 'approve approval' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Live approvals')).toBeVisible();
  });

  it('uses the selected sandbox for manual lookup and approval', async () => {
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([]);
    vi.mocked(getWorkflowApprovalInstance).mockResolvedValue({
      resourceType: 'WorkflowInstance',
      id: 'known',
      pendingApproval: {},
    });
    vi.mocked(decideWorkflowApproval).mockResolvedValue({
      resourceType: 'WorkflowInstance',
      id: 'known',
    });
    render(<WorkflowApprovalsPage />);
    fireEvent.change(screen.getByLabelText('Onboarding set ID'), {
      target: { value: ' set-1 ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open sandbox' }));
    fireEvent.change(screen.getByLabelText('WorkflowInstance ID'), {
      target: { value: 'known' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open instance' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    fireEvent.click(
      within(screen.getByRole('form', { name: 'approve approval' })).getByRole(
        'button',
        { name: 'Confirm approval' },
      ),
    );
    await waitFor(() =>
      expect(decideWorkflowApproval).toHaveBeenCalledWith(
        'known',
        'approve',
        undefined,
        'set-1',
      ),
    );
    expect(getWorkflowApprovalInstance).toHaveBeenCalledWith('known', 'set-1');
  });

  it('shows the user assigned to a pending approval', async () => {
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValueOnce([
      {
        resourceType: 'WorkflowInstance',
        id: 'assigned',
        pendingApproval: { assignedTo: 'po-platform-admin' },
      },
    ]);
    render(<WorkflowApprovalsPage />);
    expect(
      await screen.findByText('Assigned to: po-platform-admin'),
    ).toBeVisible();
  });

  it('keeps sandbox selected and displays access errors without falling back to live', async () => {
    vi.mocked(listMyPendingWorkflowApprovals).mockImplementation(
      async (sandboxId) => {
        if (sandboxId) throw new Error('Sandbox access denied');
        return [];
      },
    );
    render(<WorkflowApprovalsPage />);
    fireEvent.change(screen.getByLabelText('Onboarding set ID'), {
      target: { value: 'set-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open sandbox' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sandbox access denied',
    );
    expect(screen.getByText('Sandbox: set-1')).toBeVisible();
    expect(listMyPendingWorkflowApprovals).toHaveBeenCalledTimes(2);
  });

  it('prevents environment changes while a decision is in flight', async () => {
    let finish!: (
      value: Awaited<ReturnType<typeof decideWorkflowApproval>>,
    ) => void;
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([
      { resourceType: 'WorkflowInstance', id: 'one', pendingApproval: {} },
    ]);
    vi.mocked(decideWorkflowApproval).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<WorkflowApprovalsPage />);
    fireEvent.change(screen.getByLabelText('Onboarding set ID'), {
      target: { value: 'set-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open sandbox' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    fireEvent.click(
      within(screen.getByRole('form', { name: 'approve approval' })).getByRole(
        'button',
        { name: 'Confirm approval' },
      ),
    );
    expect(
      screen.getByRole('button', { name: 'Return to live' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Open sandbox' })).toBeDisabled();
    finish({ resourceType: 'WorkflowInstance', id: 'one' });
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Return to live' }),
      ).toBeEnabled(),
    );
  });
  it('loads approvals and requires a reason before rejection', async () => {
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([
      {
        resourceType: 'WorkflowInstance',
        id: 'wi-1',
        currentStage: 'finance-review',
        subject: {
          reference: 'PurchaseOrder/po-1',
          display: 'Purchase Order PO-1',
        },
        pendingApproval: {
          stageId: 'finance-review',
          group: 'finance-approver',
          requestedBy: 'buyer-1',
          requestedAt: '2026-11-30T10:00:00Z',
        },
      },
    ]);
    render(<WorkflowApprovalsPage />);
    const card = await screen.findByText('Purchase Order PO-1');
    const row = card.closest('li')!;
    expect(within(row).getByText(/finance-approver/)).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'Reject' }));
    const form = screen.getByRole('form', { name: 'reject approval' });
    expect(
      within(form).getByRole('button', { name: 'Confirm rejection' }),
    ).toBeDisabled();
    fireEvent.change(within(form).getByLabelText(/Comment/), {
      target: { value: 'Insufficient documentation' },
    });
    expect(
      within(form).getByRole('button', { name: 'Confirm rejection' }),
    ).toBeEnabled();
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }));
    expect(decideWorkflowApproval).not.toHaveBeenCalled();
  });

  it('approves with an optional comment and refreshes the inbox', async () => {
    vi.mocked(listMyPendingWorkflowApprovals)
      .mockResolvedValueOnce([
        {
          resourceType: 'WorkflowInstance',
          id: 'wi-2',
          pendingApproval: { stageId: 'review' },
        },
      ])
      .mockResolvedValueOnce([]);
    vi.mocked(decideWorkflowApproval).mockResolvedValue({
      resourceType: 'WorkflowInstance',
      id: 'wi-2',
    });
    render(<WorkflowApprovalsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    const form = screen.getByRole('form', { name: 'approve approval' });
    fireEvent.change(within(form).getByLabelText(/Comment/), {
      target: { value: 'Approved' },
    });
    fireEvent.click(
      within(form).getByRole('button', { name: 'Confirm approval' }),
    );
    await waitFor(() =>
      expect(decideWorkflowApproval).toHaveBeenCalledWith(
        'wi-2',
        'approve',
        'Approved',
        undefined,
      ),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Approval approved',
    );
    await waitFor(() =>
      expect(listMyPendingWorkflowApprovals).toHaveBeenCalledTimes(2),
    );
  });

  it('opens a known pending instance when the inbox search is unavailable', async () => {
    vi.mocked(listMyPendingWorkflowApprovals).mockRejectedValue(
      new Error("Search parameter 'assigned-to' is not allowed"),
    );
    vi.mocked(getWorkflowApprovalInstance).mockResolvedValue({
      resourceType: 'WorkflowInstance',
      id: 'known-1',
      currentStage: 'review',
      pendingApproval: { stageId: 'review' },
    });
    render(<WorkflowApprovalsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('assigned-to');
    fireEvent.change(screen.getByLabelText('WorkflowInstance ID'), {
      target: { value: 'known-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open instance' }));
    expect(
      await screen.findByText('WorkflowInstance/known-1'),
    ).toBeInTheDocument();
    expect(getWorkflowApprovalInstance).toHaveBeenCalledWith(
      'known-1',
      undefined,
    );
  });

  it('offers reassign only to the assigned user or an active operation-group member', async () => {
    vi.mocked(getServiceCapabilities).mockResolvedValue({
      userId: 'user-1',
      roles: [],
      canWriteAllTenants: false,
    });
    vi.mocked(listMyOperationGroups).mockResolvedValue([
      { groupCode: 'finance-approver', displayName: 'Finance', active: true },
    ]);
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([
      {
        resourceType: 'WorkflowInstance',
        id: 'assigned',
        pendingApproval: { assignedTo: 'user-1' },
      },
      {
        resourceType: 'WorkflowInstance',
        id: 'pool',
        pendingApproval: { group: 'finance-approver' },
      },
      {
        resourceType: 'WorkflowInstance',
        id: 'other',
        pendingApproval: { assignedTo: 'user-2', group: 'other-group' },
      },
    ]);
    render(<WorkflowApprovalsPage />);
    expect(
      (await screen.findAllByRole('button', { name: 'Reassign' })).length,
    ).toBe(2);
    fireEvent.click(screen.getAllByRole('button', { name: 'Reassign' })[0]);
    const form = screen.getByRole('form', { name: 'Reassign approval' });
    fireEvent.change(
      within(form).getByLabelText('New user ID or operation group'),
      { target: { value: 'user-3' } },
    );
    fireEvent.change(within(form).getByLabelText(/Comment/), {
      target: { value: 'Coverage' },
    });
    fireEvent.click(
      within(form).getByRole('button', { name: 'Confirm reassignment' }),
    );
    await waitFor(() =>
      expect(reassignWorkflowApproval).toHaveBeenCalledWith(
        'assigned',
        'user-3',
        'Coverage',
        undefined,
      ),
    );
  });

  it('allows open assignments but does not grant admins a reassignment bypass', async () => {
    vi.mocked(getServiceCapabilities).mockResolvedValue({
      userId: 'admin-1',
      roles: ['admin'],
      canWriteAllTenants: true,
    });
    vi.mocked(listMyOperationGroups).mockResolvedValue([]);
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([
      { resourceType: 'WorkflowInstance', id: 'open', pendingApproval: {} },
      {
        resourceType: 'WorkflowInstance',
        id: 'restricted',
        pendingApproval: { assignedTo: 'someone-else' },
      },
    ]);
    render(<WorkflowApprovalsPage />);
    const open = (await screen.findByText('WorkflowInstance/open')).closest(
      'li',
    )!;
    const restricted = screen
      .getByText('WorkflowInstance/restricted')
      .closest('li')!;
    await waitFor(() => expect(getServiceCapabilities).toHaveBeenCalled());
    expect(
      within(open).getByRole('button', { name: 'Reassign' }),
    ).toBeInTheDocument();
    expect(
      within(restricted).queryByRole('button', { name: 'Reassign' }),
    ).not.toBeInTheDocument();
  });

  it('displays a server authorization error when reassignment is denied', async () => {
    vi.mocked(listMyPendingWorkflowApprovals).mockResolvedValue([
      { resourceType: 'WorkflowInstance', id: 'open', pendingApproval: {} },
    ]);
    vi.mocked(reassignWorkflowApproval).mockRejectedValueOnce(
      new Error('Caller is not authorised to reassign.'),
    );
    render(<WorkflowApprovalsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reassign' }));
    const form = screen.getByRole('form', { name: 'Reassign approval' });
    fireEvent.change(
      within(form).getByLabelText('New user ID or operation group'),
      { target: { value: 'user-3' } },
    );
    fireEvent.click(
      within(form).getByRole('button', { name: 'Confirm reassignment' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Caller is not authorised to reassign.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('search');
    expect(
      screen.getByRole('form', { name: 'Reassign approval' }),
    ).toBeInTheDocument();
  });
});
