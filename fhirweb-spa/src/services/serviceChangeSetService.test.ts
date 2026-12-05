import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  changeSetAction,
  ChangeSetError,
  getServiceChangeSet,
  seedSandbox,
  createSandboxTest,
  runSandboxTests,
  removeChangeSetItem,
  setChangeSetItemScope,
  markChangeSetStage,
} from './serviceChangeSetService';

vi.mock('./auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers) => headers),
}));
afterEach(() => vi.unstubAllGlobals());

describe('service change set API', () => {
  it('updates item scope with If-Match and stage marks without it', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await setChangeSetItemScope(
      'set-1',
      'BUSINESS_RULE',
      'rule/a',
      '"7"',
      'ALL_TENANTS',
    );
    await markChangeSetStage('set-1', 7, 'SKIPPED', 'No tests required');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      headers: { 'If-Match': '"7"' },
      body: JSON.stringify({ appliesTo: 'ALL_TENANTS' }),
    });
    expect(String(fetchMock.mock.calls[1][0])).toContain('/set-1/stages/7');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ status: 'SKIPPED', summary: 'No tests required' }),
    });
  });
  it('removes items using an encoded query key and current ETag', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await removeChangeSetItem(
      'set-1',
      'CONFORMANCE',
      'http://example.org/a',
      '"7"',
    );
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/items/CONFORMANCE?key=http%3A%2F%2Fexample.org%2Fa',
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'DELETE',
      headers: { 'If-Match': '"7"' },
    });
  });
  it('sends seed and test operations to the chosen sandbox', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await seedSandbox('set/1', {
      resources: [{ resourceType: 'Organization' }],
    });
    await createSandboxTest('set/1', {
      testId: 'receipt',
      request: { method: 'POST', path: '/fhir/r5/PurchaseOrderReceipt' },
      expect: { status: 201 },
    });
    await runSandboxTests('set/1', false);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      expect.stringContaining('/set%2F1/sandbox/$seed'),
      expect.stringContaining('/set%2F1/tests'),
      expect.stringContaining('/set%2F1/$run-tests'),
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      reset: false,
    });
    await runSandboxTests('set/1', true, ['receipt']);
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toEqual({
      reset: true,
      testIds: ['receipt'],
    });
  });
  it('preserves numeric FHIR Quantity values in seed requests', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    const resources = [
      {
        resourceType: 'PurchaseOrder',
        lineItem: [{ quantityOrdered: { value: 100, unit: 'tablet' } }],
      },
      {
        resourceType: 'PurchaseOrderReceipt',
        receiptLine: [{ quantityReceived: { value: 1, unit: 'tablet' } }],
      },
    ];

    await seedSandbox('set-1', { resources });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      resources,
    });
  });
  it('rejects executable markup in seed and sandbox-test JSON before fetching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(() =>
      seedSandbox('set-1', {
        resources: [
          { resourceType: 'Patient', text: '<script>alert(1)</script>' },
        ],
      }),
    ).toThrow('XSS-like executable markup');
    expect(() =>
      createSandboxTest('set-1', {
        testId: 'unsafe-body',
        request: {
          method: 'POST',
          path: '/fhir/r5/Patient',
          body: { photo: '<img src=x onerror=alert(1)>' },
        },
        expect: { status: 201 },
      }),
    ).toThrow('XSS-like executable markup');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('retains the ETag and sends it when submitting', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ status: 'DRAFT' }), {
          headers: { ETag: '"7"' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await getServiceChangeSet('set/1');
    expect(result.etag).toBe('"7"');
    await changeSetAction('set/1', 'submit', result.etag!);
    expect(fetchMock.mock.calls[1][0]).toContain('/set%2F1/$submit');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      headers: { 'If-Match': '"7"' },
    });
  });

  it('sends retract and structured change requests with the current ETag', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await changeSetAction('set/1', 'retract', '"7"');
    await changeSetAction('set/1', 'reject', '"8"', {
      note: 'Rename the field',
      items: ['BUSINESS_RULE:rule-1'],
      elementRef: 'PurchaseOrder.lineItem.medicationCodeableConcept',
    });
    expect(String(fetchMock.mock.calls[0][0])).toContain('/set%2F1/$retract');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      headers: { 'If-Match': '"7"' },
    });
    expect(String(fetchMock.mock.calls[1][0])).toContain('/set%2F1/$reject');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      headers: { 'If-Match': '"8"' },
      body: JSON.stringify({
        note: 'Rename the field',
        items: ['BUSINESS_RULE:rule-1'],
        elementRef: 'PurchaseOrder.lineItem.medicationCodeableConcept',
      }),
    });
  });

  it('exposes conflicts and structured validation problems', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              message: 'Conflict',
              problems: [{ item: 'stage 7', message: 'Tests are stale' }],
            }),
            { status: 412 },
          ),
      ),
    );
    await expect(
      changeSetAction('set-1', 'submit', '"7"'),
    ).rejects.toMatchObject({
      status: 412,
      problems: [{ item: 'stage 7', message: 'Tests are stale' }],
    } satisfies Partial<ChangeSetError>);
  });
});
