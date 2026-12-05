import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SandboxTestsPanel from './SandboxTestsPanel';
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

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('sandbox testing', () => {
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
        lastDetail: { status: 403 },
      },
    ]);
    render(<SandboxTestsPanel changeSetId="set/1" canEdit />);
    fireEvent.click(
      await screen.findByText('approval', { selector: 'strong' }),
    );
    expect(screen.getByRole('note')).toHaveTextContent(
      'The current caller is not authorized',
    );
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
    expect(screen.getByText('FAILED')).toHaveClass(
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
