import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DraftWorkflowPanel from './DraftWorkflowPanel';
import {
  assignConfiguredAssetWorkflow,
  listSandboxWorkflowDefinitions,
} from '../../services/configuredAssetsService';
import { getServiceChangeSet } from '../../services/serviceChangeSetService';

vi.mock('../../services/configuredAssetsService', () => ({
  listSandboxWorkflowDefinitions: vi.fn(),
  assignConfiguredAssetWorkflow: vi.fn(),
}));
vi.mock('../../services/serviceChangeSetService', () => ({
  getServiceChangeSet: vi.fn(),
}));

const assignmentItem = (resourceType: string, identifier: string) => ({
  type: 'WORKFLOW_ASSIGNMENT',
  key: 'rule-1',
  action: 'CREATE',
  appliesToWhenLive: 'TENANT',
  proposedContent: {
    targetResourceType: resourceType,
    properties: { 'workflow-definition-identifier': identifier },
  },
});
const setResult = (items: unknown[]) =>
  ({ data: { items }, etag: null }) as never;

beforeEach(() => {
  vi.mocked(getServiceChangeSet).mockResolvedValue(setResult([]));
  vi.mocked(listSandboxWorkflowDefinitions).mockResolvedValue({
    resourceType: 'Bundle',
    entry: [
      {
        resource: {
          resourceType: 'WorkflowDefinition',
          id: 'one',
          title: 'Purchase Order Lifecycle',
          identifier: [{ value: 'order-lifecycle' }],
          stage: [],
        },
      },
    ],
  });
  vi.mocked(assignConfiguredAssetWorkflow).mockResolvedValue({
    resourceType: 'PurchaseOrder',
    workflowDefinitionIdentifier: 'order-lifecycle',
    ruleId: 'rule-1',
    authoringSource: 'portal',
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('draft workflow assignment', () => {
  it('shows the saved assignment and removes the duplicate creation form', async () => {
    vi.mocked(getServiceChangeSet).mockResolvedValue(
      setResult([assignmentItem('PurchaseOrder', 'order-lifecycle')]),
    );
    render(
      <DraftWorkflowPanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    expect(
      await screen.findByText('order-lifecycle', { selector: 'dd' }),
    ).toBeVisible();
    const section = screen.getByText('Current assignment').parentElement!;
    expect(within(section).getByText('Purchase Order Lifecycle')).toBeVisible();
    expect(screen.getByLabelText('Existing workflow')).toHaveValue(
      'order-lifecycle',
    );
    expect(
      screen.getByRole('button', { name: 'Assign to asset' }),
    ).toBeDisabled();
    expect(screen.queryByText('New workflow definition')).toBeNull();
    expect(getServiceChangeSet).toHaveBeenCalledWith('draft-1');
  });

  it('assigns in the selected sandbox and confirms the saved assignment', async () => {
    vi.mocked(getServiceChangeSet)
      .mockResolvedValueOnce(setResult([]))
      .mockResolvedValueOnce(
        setResult([assignmentItem('PurchaseOrder', 'order-lifecycle')]),
      );
    render(
      <DraftWorkflowPanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    expect(
      await screen.findByText(/No workflow assignment in this onboarding set/),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText('Existing workflow'), {
      target: { value: 'order-lifecycle' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Assign to asset' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'saved to the sandbox',
    );
    expect(assignConfiguredAssetWorkflow).toHaveBeenCalledWith(
      'PurchaseOrder',
      'order-lifecycle',
      'draft-1',
    );
    expect(
      screen.getByText('order-lifecycle', { selector: 'dd' }),
    ).toBeVisible();
  });

  it('does not claim success if read-back differs', async () => {
    vi.mocked(getServiceChangeSet).mockResolvedValue(setResult([]));
    render(
      <DraftWorkflowPanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    await screen.findByText(/No workflow assignment in this onboarding set/);
    fireEvent.change(screen.getByLabelText('Existing workflow'), {
      target: { value: 'order-lifecycle' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Assign to asset' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'could not be confirmed',
    );
    expect(
      screen.queryByText('Workflow assignment saved to the sandbox.'),
    ).toBeNull();
  });

  it('marks the assignment unverified if read-back fails after the write', async () => {
    vi.mocked(getServiceChangeSet)
      .mockResolvedValueOnce(setResult([]))
      .mockRejectedValueOnce(new Error('Network failed'));
    render(
      <DraftWorkflowPanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    await screen.findByText(/No workflow assignment in this onboarding set/);
    fireEvent.change(screen.getByLabelText('Existing workflow'), {
      target: { value: 'order-lifecycle' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Assign to asset' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'could not be confirmed',
    );
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Assign to asset' }),
    ).toBeDisabled();
  });

  it('does not silently treat missing assignment details as unassigned', async () => {
    vi.mocked(getServiceChangeSet).mockResolvedValue(
      setResult([
        {
          type: 'WORKFLOW_ASSIGNMENT',
          action: 'UPDATE',
          proposedContent: null,
        },
      ]),
    );
    render(
      <DraftWorkflowPanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'unavailable details',
    );
    expect(
      screen.getByRole('button', { name: 'Assign to asset' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });

  it('ignores a late response from a previous onboarding set', async () => {
    let resolveOld!: (value: never) => void;
    vi.mocked(getServiceChangeSet)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOld = resolve;
          }),
      )
      .mockResolvedValueOnce(setResult([]));
    const { rerender } = render(
      <DraftWorkflowPanel resourceType="PurchaseOrder" changeSetId="old" />,
    );
    rerender(
      <DraftWorkflowPanel resourceType="PurchaseOrder" changeSetId="new" />,
    );
    await screen.findByText(/No workflow assignment in this onboarding set/);
    resolveOld(setResult([assignmentItem('PurchaseOrder', 'order-lifecycle')]));
    await waitFor(() =>
      expect(
        screen.queryByText('order-lifecycle', { selector: 'dd' }),
      ).toBeNull(),
    );
  });
});
