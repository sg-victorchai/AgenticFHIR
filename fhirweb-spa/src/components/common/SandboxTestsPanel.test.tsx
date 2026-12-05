import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SandboxTestsPanel from './SandboxTestsPanel';
import { oidcUserManager } from '../../services/auth/oidc';
import { getEmailTemplateExample } from '../../services/emailTemplateService';
import { getWorkflowApprovalInstance } from '../../services/configuredAssetsService';
import {
  createSandboxTest,
  getSandboxRun,
  listSandboxTests,
  runSandboxTests,
} from '../../services/serviceChangeSetService';

vi.mock('../../services/serviceChangeSetService', () => ({
  listSandboxSeeds: vi.fn().mockResolvedValue([]),
  listSandboxTests: vi.fn().mockResolvedValue([]),
  listSandboxCaptures: vi.fn().mockResolvedValue([]),
  getSandboxRun: vi.fn().mockResolvedValue({}),
  seedSandbox: vi.fn().mockResolvedValue({}),
  createSandboxTest: vi.fn().mockResolvedValue({}),
  runSandboxTests: vi
    .fn()
    .mockResolvedValue({ results: [], passed: 0, failed: 0, errors: 0 }),
}));
vi.mock('../../services/auth/oidc', () => ({
  oidcUserManager: { signinRedirect: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../../services/emailTemplateService', () => ({
  getEmailTemplateExample: vi.fn(),
}));
vi.mock('../../services/configuredAssetsService', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../services/configuredAssetsService')
  >()),
  getWorkflowApprovalInstance: vi
    .fn()
    .mockRejectedValue(new Error('Unavailable')),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('sandbox testing', () => {
  it('runs only explicitly selected test cases', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'first',
        request: { method: 'GET', path: '/fhir/r5/Patient' },
        expect: { status: 200 },
      },
      {
        testId: 'second',
        request: { method: 'GET', path: '/fhir/r5/Observation' },
        expect: { status: 200 },
      },
      {
        testId: 'third',
        request: { method: 'GET', path: '/fhir/r5/Encounter' },
        expect: { status: 200 },
      },
    ]);
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'Select test first' }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Select test third' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run selected tests' }));
    await waitFor(() =>
      expect(runSandboxTests).toHaveBeenCalledWith('draft-1', true, [
        'first',
        'third',
      ]),
    );
  });
  it('requires approval preflight for a selected subset containing an approval case', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'ordinary',
        request: { method: 'GET', path: '/fhir/r5/Patient' },
        expect: { status: 200 },
      },
      {
        testId: 'approval',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/one/$approve',
        },
        expect: { status: 200 },
      },
    ]);
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'Select test approval' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run selected tests' }));
    expect(
      screen.getByRole('region', { name: 'Approval test options' }),
    ).toBeVisible();
    expect(runSandboxTests).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Run as signed-in user' }),
    );
    await waitFor(() =>
      expect(runSandboxTests).toHaveBeenCalledWith('draft-1', true, [
        'approval',
      ]),
    );
  });
  it('fills an empty creation request with a sandbox-scoped sample', async () => {
    vi.mocked(getEmailTemplateExample).mockResolvedValueOnce({
      example: { resourceType: 'PurchaseOrder', quantity: { value: 100 } },
    });
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const path = screen.getByLabelText('Request path');
    fireEvent.change(path, { target: { value: '/fhir/r5/PurchaseOrder' } });
    fireEvent.blur(path);
    await waitFor(() =>
      expect(screen.getByLabelText('Request body (JSON)')).toHaveValue(
        JSON.stringify(
          { resourceType: 'PurchaseOrder', quantity: { value: 100 } },
          null,
          2,
        ),
      ),
    );
    expect(getEmailTemplateExample).toHaveBeenCalledWith(
      'draft-1',
      'PurchaseOrder',
    );
    expect(
      screen.getByText(/Replace placeholder values and validate/),
    ).toBeInTheDocument();
  });
  it('does not overwrite typed JSON when a sample arrives late', async () => {
    let resolve!: (value: { example: Record<string, unknown> }) => void;
    vi.mocked(getEmailTemplateExample).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const path = screen.getByLabelText('Request path');
    fireEvent.change(path, { target: { value: '/fhir/r5/PurchaseOrder' } });
    fireEvent.blur(path);
    expect(screen.getByRole('button', { name: 'Add test' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Request body (JSON)'), {
      target: { value: '{"resourceType":"PurchaseOrder","id":"mine"}' },
    });
    resolve({ example: { resourceType: 'PurchaseOrder', id: 'sample' } });
    await waitFor(() =>
      expect(screen.getByLabelText('Request body (JSON)')).toHaveValue(
        '{"resourceType":"PurchaseOrder","id":"mine"}',
      ),
    );
    expect(screen.queryByText(/Sample loaded/)).toBeNull();
  });
  it('reports an unavailable sample without filling the body and allows retry', async () => {
    vi.mocked(getEmailTemplateExample)
      .mockRejectedValueOnce(new Error('Not found'))
      .mockResolvedValueOnce({ example: { resourceType: 'PurchaseOrder' } });
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const path = screen.getByLabelText('Request path');
    fireEvent.change(path, { target: { value: '/fhir/r5/PurchaseOrder' } });
    fireEvent.blur(path);
    expect(
      await screen.findByText('Unable to load sample: Not found'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Request body (JSON)')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Load sample JSON' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Request body (JSON)')).toHaveValue(
        '{\n  "resourceType": "PurchaseOrder"\n}',
      ),
    );
  });
  it('does not load examples for operations or non-POST requests', () => {
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const path = screen.getByLabelText('Request path');
    fireEvent.change(path, {
      target: { value: '/fhir/r5/WorkflowInstance/one/$approve' },
    });
    fireEvent.blur(path);
    fireEvent.change(screen.getByLabelText('Method'), {
      target: { value: 'GET' },
    });
    fireEvent.change(path, { target: { value: '/fhir/r5/Patient' } });
    fireEvent.blur(path);
    expect(getEmailTemplateExample).not.toHaveBeenCalled();
  });
  it('shows current approval history and next group separately from a past failure', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'approval',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/one/$approve',
        },
        expect: { status: 200 },
        lastResult: 'FAILED',
        lastDetail: { status: 403, failures: ['Prior caller not authorised'] },
      },
    ]);
    vi.mocked(getWorkflowApprovalInstance)
      .mockResolvedValueOnce({
        resourceType: 'WorkflowInstance',
        id: 'one',
        currentStage: 'stage-2',
        approvalHistory: [
          {
            stageId: 'stage-1',
            decision: 'approved',
            decidedBy: 'po-platform-admin',
          },
        ],
        pendingApproval: { stageId: 'stage-2', group: 'PO_BIZ_APPROVAL' },
      })
      .mockResolvedValueOnce({
        resourceType: 'WorkflowInstance',
        id: 'one',
        currentStage: 'complete',
        approvalHistory: [
          {
            stageId: 'stage-1',
            decision: 'approved',
            decidedBy: 'po-platform-admin',
          },
          {
            stageId: 'stage-2',
            decision: 'approved',
            decidedBy: 'po-biz-owner',
          },
        ],
      });
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    fireEvent.click(
      await screen.findByText('approval', { selector: 'strong' }),
    );
    const progress = await screen.findByRole('region', {
      name: 'Current sandbox approval progress',
    });
    expect(
      await within(progress).findByText(
        'stage-1: approved by po-platform-admin',
      ),
    ).toBeVisible();
    expect(progress).toHaveTextContent('Next approval: stage-2');
    expect(progress).toHaveTextContent('PO_BIZ_APPROVAL');
    expect(getWorkflowApprovalInstance).toHaveBeenCalledWith('one', 'draft-1');
    expect(
      screen.getByText(/Approval progress: 1 decision recorded/),
    ).toBeVisible();
    expect(screen.getByText('Last automated result: FAILED')).toBeVisible();
    expect(
      screen.getByText(
        /Review readiness uses the recorded automated test result/,
      ),
    ).toBeVisible();
    expect(screen.queryByRole('note')).toBeNull();
    for (const element of screen.getAllByText(/Prior caller not authorised/)) {
      expect(element).not.toBeVisible();
    }
    fireEvent.click(
      within(progress).getByRole('button', {
        name: 'Sign in for next approval',
      }),
    );
    expect(oidcUserManager.signinRedirect).toHaveBeenCalledWith({
      prompt: 'login',
      state: {
        approvalReturn: '/smartapp/my-approvals?sandbox=draft-1&instance=one',
      },
    });
    fireEvent.click(
      within(progress).getByRole('button', { name: 'Refresh progress' }),
    );
    expect(
      await within(progress).findByText('stage-2: approved by po-biz-owner'),
    ).toBeVisible();
    expect(progress).toHaveTextContent('No approval is currently pending');
    expect(
      screen.getByText('Approval decisions recorded · no approval pending'),
    ).toBeVisible();
    expect(screen.getByText('Last automated result: FAILED')).toBeVisible();
    fireEvent.click(screen.getByText('approval', { selector: 'strong' }));
    expect(
      screen.getByText('Approval decisions recorded · no approval pending'),
    ).toBeVisible();
    expect(screen.getByText('Last automated result: FAILED')).toBeVisible();
    expect(
      within(progress).queryByRole('button', {
        name: 'Sign in for next approval',
      }),
    ).toBeNull();
    expect(runSandboxTests).not.toHaveBeenCalled();
  });
  it('reports an unavailable workflow without claiming approval progress', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'approval',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/missing/$reject',
        },
        expect: { status: 200 },
      },
    ]);
    vi.mocked(getWorkflowApprovalInstance).mockRejectedValueOnce(
      new Error('Not found'),
    );
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    fireEvent.click(
      await screen.findByText('approval', { selector: 'strong' }),
    );
    expect(
      await screen.findByText(
        'Unable to load current sandbox approval progress.',
      ),
    ).toBeVisible();
    expect(screen.queryByText(/Next approval:/)).toBeNull();
  });
  it('outlines the expected approver, decision, and separate next group', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'technical-approval',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/one/$approve',
        },
        expect: {
          status: 200,
          fields: {
            'approvalHistory.0.decidedBy': 'po-platform-admin',
            'pendingApproval.group': 'PO_BIZ_APPROVAL',
          },
        },
      },
    ]);
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const item = (
      await screen.findByText('technical-approval', { selector: 'strong' })
    ).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Run' }));
    const steps = within(item).getByRole('list', {
      name: 'Approval test steps',
    });
    const entries = within(steps).getAllByRole('listitem');
    expect(entries).toHaveLength(4);
    expect(entries[0]).toHaveTextContent('preconditions');
    expect(entries[1]).toHaveTextContent('Sign in as po-platform-admin');
    expect(entries[2]).toHaveTextContent('approve the specified request');
    expect(entries[3]).toHaveTextContent('PO_BIZ_APPROVAL');
    expect(entries[3]).toHaveTextContent('separate from this test');
    expect(runSandboxTests).not.toHaveBeenCalled();
  });
  it('describes an unauthorized rejection test without inventing a next approver', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'unauthorized-reject',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/one/$reject',
        },
        expect: { status: 403 },
      },
    ]);
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const item = (
      await screen.findByText('unauthorized-reject', { selector: 'strong' })
    ).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Run' }));
    const steps = within(item).getByRole('list', {
      name: 'Approval test steps',
    });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    expect(steps).toHaveTextContent('user who is not authorized');
    expect(steps).toHaveTextContent('reject the specified request');
    expect(steps).toHaveTextContent('expected response is HTTP 403');
    expect(steps).not.toHaveTextContent('expected next approval');
  });
  it('offers sign-in before an approval run and does not execute it automatically', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'approve',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/one/$approve',
        },
        expect: { status: 200 },
      },
    ]);
    render(<SandboxTestsPanel changeSetId="draft/1" canEdit />);
    const item = (
      await screen.findByText('approve', { selector: 'strong' })
    ).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Run' }));
    const options = screen.getByRole('region', {
      name: 'Approval test options',
    });
    expect(runSandboxTests).not.toHaveBeenCalled();
    expect(options).toHaveTextContent(
      'manual decision does not record an automated test result',
    );
    expect(options).toHaveTextContent('resets sandbox data');
    expect(options).toHaveTextContent('select the switch-account icon');
    fireEvent.click(
      within(options).getByRole('button', { name: 'Sign in as approver' }),
    );
    expect(oidcUserManager.signinRedirect).toHaveBeenCalledWith({
      prompt: 'login',
      state: {
        approvalReturn: '/smartapp/my-approvals?sandbox=draft%2F1&instance=one',
      },
    });
    expect(runSandboxTests).not.toHaveBeenCalled();
  });
  it('runs an approval test only after confirmation and shows its failures in that case', async () => {
    const test = {
      testId: 'approve',
      request: {
        method: 'POST',
        path: '/fhir/r5/WorkflowInstance/one/$approve',
      },
      expect: { status: 200 },
    };
    vi.mocked(listSandboxTests).mockResolvedValue([test]);
    vi.mocked(runSandboxTests).mockResolvedValueOnce({
      results: [
        {
          testId: 'approve',
          result: 'FAILED',
          status: 403,
          failures: ['Caller is not authorised'],
        },
      ],
      passed: 0,
      failed: 1,
      errors: 0,
    });
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const item = (
      await screen.findByText('approve', { selector: 'strong' })
    ).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Run' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Run as signed-in user' }),
    );
    await waitFor(() =>
      expect(runSandboxTests).toHaveBeenCalledWith('draft-1', true, [
        'approve',
      ]),
    );
    expect(await within(item).findByRole('alert')).toHaveTextContent(
      'Caller is not authorised',
    );
    expect(item.querySelector('details')).toHaveAttribute('open');
    expect(within(item).getByRole('note')).toHaveTextContent(
      'received HTTP 403',
    );
    expect(
      screen.getByText('0 passed · 1 failed · 0 errors'),
    ).not.toHaveTextContent('Caller is not authorised');
  });
  it('opens the selected test and displays request errors inside it', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'read',
        request: { method: 'GET', path: '/fhir/r5/Patient' },
        expect: { status: 200 },
      },
    ]);
    vi.mocked(runSandboxTests).mockRejectedValueOnce(
      new Error('Sandbox unavailable'),
    );
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const item = (
      await screen.findByText('read', { selector: 'strong' })
    ).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: 'Run' }));
    expect(await within(item).findByRole('alert')).toHaveTextContent(
      'Sandbox unavailable',
    );
    expect(item.querySelector('details')).toHaveAttribute('open');
  });
  it('requires a choice before running a suite with approval actions', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'reject',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/one/$reject',
        },
        expect: { status: 403 },
      },
    ]);
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    await screen.findByText('reject', { selector: 'strong' });
    fireEvent.click(screen.getByRole('button', { name: 'Run tests' }));
    expect(
      screen.getByRole('region', { name: 'Approval test options' }),
    ).toBeVisible();
    expect(runSandboxTests).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(runSandboxTests).not.toHaveBeenCalled();
  });
  it('runs only the selected test case', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'first',
        request: { method: 'GET', path: '/fhir/r5/Patient' },
        expect: { status: 200 },
      },
      {
        testId: 'second',
        request: { method: 'GET', path: '/fhir/r5/Observation' },
        expect: { status: 200 },
      },
    ]);
    vi.mocked(runSandboxTests).mockResolvedValueOnce({
      results: [{ testId: 'second', result: 'PASSED', runId: 'run-second' }],
      passed: 1,
      failed: 0,
      errors: 0,
    });
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const second = await screen.findByText('second', { selector: 'strong' });
    fireEvent.click(second.closest('li')!.querySelector('button')!);
    await waitFor(() =>
      expect(runSandboxTests).toHaveBeenCalledWith('draft-1', true, ['second']),
    );
    expect(await screen.findByText(/1 passed/)).toBeInTheDocument();
  });
  it('places the run action before the test list and explains read-only access', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'example',
        request: { method: 'GET', path: '/fhir/r5/Patient' },
        expect: { status: 200 },
      },
    ]);
    const { rerender } = render(
      <SandboxTestsPanel changeSetId="draft-1" canEdit />,
    );
    const test = await screen.findByText('example', { selector: 'strong' });
    const runButton = screen.getByRole('button', { name: 'Run tests' });
    expect(runButton).toBeEnabled();
    expect(
      runButton.compareDocumentPosition(test) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByText(/resets sandbox data and replays enabled seeds/i),
    ).toBeVisible();
    rerender(<SandboxTestsPanel changeSetId="draft-1" canEdit={false} />);
    expect(screen.queryByRole('button', { name: 'Run tests' })).toBeNull();
    expect(
      screen.getByText(/permission to edit this onboarding set/i),
    ).toBeVisible();
  });
  it('identifies explicit approval requests and shows recorded run times', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'approval',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/one/$approve',
        },
        expect: {},
        lastResult: 'PASSED',
        lastRunId: 'one',
        lastRunAt: '2026-12-01T14:00:00Z',
      },
      {
        testId: 'creation',
        request: { method: 'POST', path: '/fhir/r5/PurchaseOrder' },
        expect: {},
      },
      {
        testId: 'transition',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/two/$transition',
          body: {
            resourceType: 'Parameters',
            parameter: [{ name: 'actionId', valueString: '$reject' }],
          },
        },
        expect: {},
        lastRunAt: '2026-12-01T15:00:00Z',
      },
    ]);
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const approval = (
      await screen.findByText('approval', { selector: 'strong' })
    ).closest('summary')!;
    expect(approval).toHaveTextContent('Approval action');
    expect(approval).toHaveTextContent(
      `Last run: ${new Date('2026-12-01T14:00:00Z').toLocaleString()}`,
    );
    const creation = screen
      .getByText('creation', { selector: 'strong' })
      .closest('summary')!;
    expect(creation).not.toHaveTextContent('Approval action');
    expect(creation).toHaveTextContent('Not run yet');
    const transition = screen
      .getByText('transition', { selector: 'strong' })
      .closest('summary')!;
    expect(transition).toHaveTextContent('Approval action');
    expect(transition).toHaveTextContent('Previous run:');
  });
  it('links approval tests to the sandbox inbox and explains authorization failures', async () => {
    vi.mocked(listSandboxTests).mockResolvedValueOnce([
      {
        testId: 'approval',
        request: {
          method: 'POST',
          path: '/fhir/r5/WorkflowInstance/po%2Fone/$approve',
        },
        expect: { status: 200 },
        lastResult: 'FAILED',
        lastDetail: { status: 403, failures: ['Unauthorized'] },
      },
    ]);
    render(<SandboxTestsPanel changeSetId="set/1" canEdit />);
    fireEvent.click(
      await screen.findByText('approval', { selector: 'strong' }),
    );
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByText('Previous automated test failures')).toBeVisible();
    expect(
      screen.getByText(/Manual decisions do not record a test result/),
    ).toBeVisible();
    const link = screen.getByRole('link', { name: 'Open sandbox approvals' });
    expect(link).toHaveAttribute(
      'href',
      '/smartapp/my-approvals?sandbox=set%2F1&instance=po%2Fone',
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(runSandboxTests).not.toHaveBeenCalled();
  });
  it('shows purpose, input, expectations and actual run output', async () => {
    const savedTests = [
      {
        testId: 'receipt',
        description: 'Reject excessive receipts',
        request: {
          method: 'POST',
          path: '/fhir/r5/Receipt',
          body: { quantity: 50 },
        },
        expect: { status: 422 },
        lastResult: 'FAILED',
        lastDetail: { status: 201, failures: ['status 201, expected 422'] },
      },
    ];
    vi.mocked(listSandboxTests)
      .mockResolvedValueOnce(savedTests)
      .mockResolvedValueOnce(savedTests);
    vi.mocked(runSandboxTests).mockResolvedValueOnce({
      passed: 0,
      failed: 1,
      errors: 0,
      results: [
        {
          testId: 'receipt',
          result: 'FAILED',
          status: 201,
          runId: 'run-1',
          failures: ['status 201, expected 422'],
        },
      ],
    });
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    const summary = await screen.findByText('receipt', { selector: 'strong' });
    expect(screen.getByText('Reject excessive receipts')).not.toBeVisible();
    fireEvent.click(summary);
    expect(screen.getByText('Reject excessive receipts')).toBeVisible();
    expect(screen.getByText('Last automated result: FAILED')).toHaveClass(
      'font-bold',
      'text-rose-700',
    );
    expect(await screen.findByRole('note')).toHaveTextContent(
      'Expected HTTP 422, but received HTTP 201',
    );
    expect(screen.getByText('Input', { selector: 'dt' })).toBeInTheDocument();
    expect(
      screen.getByText('Expected output', { selector: 'dt' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Actual output')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load test data' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Run tests' }));
    expect(await screen.findByText(/"status": 201/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'View run details' }),
    ).toBeInTheDocument();
    vi.mocked(getSandboxRun).mockResolvedValueOnce({
      status: 201,
      steps: ['processed'],
    });
    const viewRun = screen.getByRole('button', { name: 'View run details' });
    viewRun.focus();
    fireEvent.click(viewRun);
    const dialog = await screen.findByRole('dialog', { name: 'Run details' });
    expect(dialog).toHaveTextContent('processed');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(screen.getByText('Full run JSON')).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Run details' })).toBeNull();
    expect(viewRun).toHaveFocus();
    expect(screen.getByText(/recorded instead of sent/)).toBeInTheDocument();
  });
  it('saves response-field and capture expectations', async () => {
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    fireEvent.change(screen.getByLabelText('Test ID'), {
      target: { value: 'receipt-capture' },
    });
    fireEvent.change(screen.getByLabelText('Request path'), {
      target: { value: '/fhir/r5/PurchaseOrderReceipt' },
    });
    fireEvent.change(
      screen.getByLabelText('Expected response fields (JSON object)'),
      { target: { value: '{"status":"completed"}' } },
    );
    fireEvent.change(screen.getByLabelText('Expected captures (JSON array)'), {
      target: { value: '[{"channel":"rest-hook","outcome":"CAPTURED"}]' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add test' }));
    await waitFor(() =>
      expect(createSandboxTest).toHaveBeenCalledWith(
        'draft-1',
        expect.objectContaining({
          expect: {
            status: 201,
            fields: { status: 'completed' },
            captures: [{ channel: 'rest-hook', outcome: 'CAPTURED' }],
          },
        }),
      ),
    );
  });

  it('rejects capture expectations without a channel', async () => {
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    fireEvent.change(screen.getByLabelText('Test ID'), {
      target: { value: 'invalid' },
    });
    fireEvent.change(screen.getByLabelText('Expected captures (JSON array)'), {
      target: { value: '[{}]' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add test' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('channel');
    expect(createSandboxTest).not.toHaveBeenCalled();
  });
  it('saves an invalid receipt test with its expected error', async () => {
    render(<SandboxTestsPanel changeSetId="draft-1" canEdit />);
    fireEvent.change(screen.getByLabelText('Test ID'), {
      target: { value: 'receipt-missing-order' },
    });
    fireEvent.change(screen.getByLabelText('Request path'), {
      target: { value: '/fhir/r5/PurchaseOrderReceipt' },
    });
    fireEvent.change(screen.getByLabelText('Expected status'), {
      target: { value: '422' },
    });
    fireEvent.change(screen.getByLabelText('Request body (JSON)'), {
      target: { value: '{"resourceType":"PurchaseOrderReceipt"}' },
    });
    fireEvent.change(
      screen.getByLabelText('Expected diagnostic text (optional)'),
      { target: { value: 'order' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add test' }));
    await waitFor(() =>
      expect(createSandboxTest).toHaveBeenCalledWith('draft-1', {
        testId: 'receipt-missing-order',
        request: {
          method: 'POST',
          path: '/fhir/r5/PurchaseOrderReceipt',
          body: { resourceType: 'PurchaseOrderReceipt' },
        },
        expect: { status: 422, diagnosticsContains: 'order' },
      }),
    );
  });
});
