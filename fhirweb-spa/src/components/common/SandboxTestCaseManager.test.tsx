import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SandboxTestCaseManager from './SandboxTestCaseManager';
import {
  copySandboxTestCases,
  deleteSandboxTestCase,
  getSandboxTestCase,
  listSandboxTestCases,
  updateSandboxTestCase,
} from '../../services/sandboxTestCaseService';

vi.mock('../../services/auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers: Record<string, string>) => ({
    ...headers,
    Authorization: 'Bearer test-token',
  })),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const testCase = {
  testId: 'test/1',
  description: 'Original',
  request: {
    method: 'POST',
    path: '/fhir/r5/Patient',
    body: { resourceType: 'Patient', name: [{ text: 'Example' }] },
    custom: { flag: true },
  },
  expect: {
    status: 201,
    diagnosticsContains: 'done',
    fields: { 'subject.reference': 'Patient/1' },
    captures: [{ channel: 'rest-hook', target: 'here' }],
  },
  custom: { untouched: ['value'] },
};

describe('sandbox test case service', () => {
  it('uses authenticated change-set test endpoints and preserves full payloads', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(init?.method === 'DELETE' ? null : '{}', {
          status: init?.method === 'DELETE' ? 204 : 200,
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const test = {
      testId: 'test/1 ?',
      request: {
        method: 'POST',
        path: '/fhir/r5/Patient',
        body: { nested: true },
        headers: { custom: 'value' },
      },
      expect: { fields: { 'a.b': null }, captures: [{ channel: 'rest-hook' }] },
      extra: { keep: true },
    };
    await listSandboxTestCases('set/1 ?');
    await getSandboxTestCase('set/1 ?', test.testId);
    await updateSandboxTestCase('set/1 ?', test.testId, test);
    await deleteSandboxTestCase('set/1 ?', test.testId);
    await copySandboxTestCases('set/1 ?', 'source/2', 'Patient');
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      expect.stringContaining('/set%2F1%20%3F/tests'),
      expect.stringContaining('/set%2F1%20%3F/tests/test%2F1%20%3F'),
      expect.stringContaining('/set%2F1%20%3F/tests/test%2F1%20%3F'),
      expect.stringContaining('/set%2F1%20%3F/tests/test%2F1%20%3F'),
      expect.stringContaining('/set%2F1%20%3F/tests/$copy'),
    ]);
    expect(fetchMock.mock.calls[2][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify(test),
    });
    expect(fetchMock.mock.calls[4][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        fromServiceChangeSetId: 'source/2',
        resourceType: 'Patient',
      }),
    });
    for (const [, options] of fetchMock.mock.calls)
      expect(options).toMatchObject({
        credentials: 'include',
        headers: {
          'X-Tenant-ID': expect.any(String),
          Authorization: 'Bearer test-token',
        },
      });
  });

  it('rejects empty change sets and mismatched IDs without fetching, and omits an empty copy filter', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(listSandboxTestCases(' ')).rejects.toThrow(
      'service change set',
    );
    expect(() =>
      updateSandboxTestCase('draft', 'expected', { testId: 'other' }),
    ).toThrow('Test ID must match');
    expect(fetchMock).not.toHaveBeenCalled();
    await copySandboxTestCases('draft', 'source', ' ');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      body: JSON.stringify({ fromServiceChangeSetId: 'source' }),
    });
  });
});

describe('SandboxTestCaseManager', () => {
  it('emphasizes failed cases in red and bold', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (_url: RequestInfo | URL) =>
          new Response(JSON.stringify([{ ...testCase, lastResult: 'FAILED' }])),
      ),
    );
    render(<SandboxTestCaseManager changeSetId="draft" canEdit />);
    const result = await screen.findByText('FAILED');
    expect(result).toHaveClass('font-bold', 'text-rose-700');
  });

  it('shows case details and returns focus when the editor is dismissed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (_url: RequestInfo | URL) =>
          new Response(
            JSON.stringify(
              String(_url).endsWith('/test%2F1') ? testCase : [testCase],
            ),
          ),
      ),
    );
    render(<SandboxTestCaseManager changeSetId="draft" canEdit />);
    const summary = await screen.findByText('test/1', { selector: 'strong' });
    expect(screen.getByText('Original')).not.toBeVisible();
    fireEvent.click(summary);
    expect(screen.getByText('Original')).toBeVisible();
    expect(screen.getByText('Expected output')).toBeInTheDocument();
    expect(screen.getByText('Actual output')).toBeInTheDocument();
    const edit = screen.getByRole('button', { name: 'Edit' });
    edit.focus();
    fireEvent.click(edit);
    expect(
      await screen.findByLabelText('Request body (JSON, optional)'),
    ).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(edit).toHaveFocus();
  });

  it('updates purpose while preserving the complete test payload', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(
          JSON.stringify(
            init?.method === 'PUT'
              ? {}
              : String(_url).endsWith('/test%2F1')
                ? testCase
                : [testCase],
          ),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<SandboxTestCaseManager changeSetId="draft" canEdit />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const input = await screen.findByLabelText('Purpose');
    expect(input).toHaveValue('Original');
    fireEvent.change(input, { target: { value: 'Verify patient creation' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save test' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/draft/tests/test%2F1'),
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('Verify patient creation'),
        }),
      ),
    );
  });

  it('edits pre-condition, request input, and expected output as separate fields', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(
          JSON.stringify(
            init?.method === 'PUT'
              ? {}
              : String(_url).endsWith('/test%2F1')
                ? testCase
                : [testCase],
          ),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<SandboxTestCaseManager changeSetId="draft" canEdit />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    fireEvent.change(await screen.findByLabelText('Purpose'), {
      target: { value: 'Reject an over-order receipt' },
    });
    fireEvent.change(screen.getByLabelText('Pre-condition (manual setup)'), {
      target: {
        value: 'PurchaseOrder/po-submitted has 100 tablets on line-1.',
      },
    });
    fireEvent.change(screen.getByLabelText('FHIR path'), {
      target: { value: '/fhir/r5/PurchaseOrderReceipt' },
    });
    fireEvent.change(screen.getByLabelText('Request body (JSON, optional)'), {
      target: {
        value: JSON.stringify(
          {
            resourceType: 'PurchaseOrderReceipt',
            receiptLine: [{ quantityReceived: { value: 150 } }],
          },
          null,
          2,
        ),
      },
    });
    fireEvent.change(screen.getByLabelText('HTTP status'), {
      target: { value: '422' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save test' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/draft/tests/test%2F1'),
        expect.objectContaining({ method: 'PUT' }),
      ),
    );
    const saved = JSON.parse(
      String(
        fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')?.[1]
          ?.body,
      ),
    );
    expect(saved.description).toBe(
      'Reject an over-order receipt\n\nPre-condition (manual; not executed):\nPurchaseOrder/po-submitted has 100 tablets on line-1.',
    );
    expect(saved.request).toMatchObject({
      method: 'POST',
      path: '/fhir/r5/PurchaseOrderReceipt',
      body: {
        resourceType: 'PurchaseOrderReceipt',
        receiptLine: [{ quantityReceived: { value: 150 } }],
      },
      custom: { flag: true },
    });
    expect(saved.expect).toMatchObject({
      status: 422,
      diagnosticsContains: 'done',
      fields: { 'subject.reference': 'Patient/1' },
      captures: [{ channel: 'rest-hook', target: 'here' }],
    });
  });

  it('fetches the full test before editing, validates JSON and ID, and saves all fields', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(
          JSON.stringify(
            init?.method === 'PUT'
              ? {}
              : String(_url).endsWith('/test%2F1')
                ? testCase
                : [testCase],
          ),
        ),
    );
    const onChanged = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <SandboxTestCaseManager
        changeSetId="draft/1"
        canEdit
        onChanged={onChanged}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(
      await screen.findByRole('dialog', { name: 'Edit test case test/1' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Advanced test payload (JSON)'));
    const editor = await screen.findByLabelText(
      'Advanced test payload for test/1 (JSON)',
    );
    expect(JSON.parse((editor as HTMLTextAreaElement).value)).toEqual(testCase);
    fireEvent.change(editor, { target: { value: '{' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save test' }));
    expect(screen.getByRole('alert')).toHaveTextContent('valid JSON');
    fireEvent.change(editor, {
      target: { value: JSON.stringify({ ...testCase, testId: 'another' }) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save test' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'matching the selected test',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fireEvent.change(editor, {
      target: {
        value: JSON.stringify({
          ...testCase,
          request: {
            ...testCase.request,
            body: { text: '<img src=x onerror=alert(1)>' },
          },
        }),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save test' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'XSS-like executable markup is not allowed',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const updated = { ...testCase, description: 'Updated' };
    fireEvent.change(editor, { target: { value: JSON.stringify(updated) } });
    fireEvent.click(screen.getByRole('button', { name: 'Save test' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(fetchMock.mock.calls[2][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify(updated),
    });
    expect(
      screen.queryByLabelText('Advanced test payload for test/1 (JSON)'),
    ).toBeNull();
  });

  it('confirms deletion before sending the request', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(
          init?.method === 'DELETE' ? null : JSON.stringify([testCase]),
          { status: init?.method === 'DELETE' ? 204 : 200 },
        ),
    );
    const confirm = vi
      .fn()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const onChanged = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('confirm', confirm);
    render(
      <SandboxTestCaseManager
        changeSetId="draft"
        canEdit
        onChanged={onChanged}
      />,
    );
    const button = await screen.findByRole('button', { name: 'Delete' });
    fireEvent.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(button);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]).toEqual([
      expect.stringContaining('/draft/tests/test%2F1'),
      expect.objectContaining({ method: 'DELETE' }),
    ]);
  });

  it('copies tests with the optional resource filter and displays the result without copying seeds', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(
          JSON.stringify(
            init?.method === 'POST' ? { copied: 2, skipped: 1 } : [],
          ),
        ),
    );
    const onChanged = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <SandboxTestCaseManager
        changeSetId="draft"
        canEdit
        onChanged={onChanged}
      />,
    );
    await screen.findByText('No test cases.');
    fireEvent.change(screen.getByLabelText('Source Onboarding Set ID'), {
      target: { value: ' source ' },
    });
    fireEvent.change(screen.getByLabelText('Resource type (optional)'), {
      target: { value: ' Patient ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy tests' }));
    expect(
      await screen.findByText(/Test copy result:.*"copied":2/),
    ).toBeTruthy();
    expect(
      screen.getByText('Test data seeds are not copied with test cases.'),
    ).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        fromServiceChangeSetId: 'source',
        resourceType: 'Patient',
      }),
    });
    expect(
      fetchMock.mock.calls.every(([url]) => !String(url).includes('/sandbox/')),
    ).toBe(true);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('prevents mutations without permission and guards an empty change set', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify([testCase])),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(
      <SandboxTestCaseManager changeSetId=" " canEdit />,
    );
    expect(screen.getByText('An onboarding set is required.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy tests' })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
    rerender(<SandboxTestCaseManager changeSetId="draft" canEdit={false} />);
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    expect(screen.getByLabelText('Source Onboarding Set ID')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy tests' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows backend read and write errors including validation details', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (String(_url).includes('/blocked/'))
          return new Response(
            JSON.stringify({ issue: [{ diagnostics: 'Access denied' }] }),
            { status: 403 },
          );
        if (init?.method === 'POST')
          return new Response(
            JSON.stringify({
              message: 'Validation failed',
              problems: [{ path: 'request.path', message: 'Invalid path' }],
            }),
            { status: 422 },
          );
        return new Response(JSON.stringify([]));
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(
      <SandboxTestCaseManager changeSetId="blocked" canEdit />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    expect(screen.getByRole('button', { name: 'Copy tests' })).toBeDisabled();
    rerender(<SandboxTestCaseManager changeSetId="draft" canEdit />);
    await screen.findByText('No test cases.');
    fireEvent.change(screen.getByLabelText('Source Onboarding Set ID'), {
      target: { value: 'source' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy tests' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Validation failed',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid path');
  });

  it('ignores a mutation completion after changing the change set', async () => {
    let resolveDelete!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      resolveDelete = resolve;
    });
    const onChanged = vi.fn();
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'DELETE'
          ? pending
          : new Response(JSON.stringify([testCase])),
      ),
    );
    const { rerender } = render(
      <SandboxTestCaseManager
        changeSetId="first"
        canEdit
        onChanged={onChanged}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    rerender(
      <SandboxTestCaseManager
        changeSetId="second"
        canEdit
        onChanged={onChanged}
      />,
    );
    await screen.findByRole('button', { name: 'Delete' });
    await act(async () => {
      resolveDelete(new Response(null, { status: 204 }));
      await pending;
    });
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('disables stale actions when refreshing after a successful mutation fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([testCase])))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Access denied' }), {
          status: 403,
        }),
      );
    const onChanged = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    render(
      <SandboxTestCaseManager
        changeSetId="draft"
        canEdit
        onChanged={onChanged}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy tests' })).toBeDisabled();
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
});
