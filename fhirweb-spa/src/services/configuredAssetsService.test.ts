import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAuthenticatedHeaders } from './auth/oidc';
import {
  getAssetBusinessRules,
  saveDataSource,
  getConfiguredAsset,
  getConfiguredAssetWorkflow,
  assignConfiguredAssetWorkflow,
  findWorkflowDefinition,
  listConfiguredAssets,
  listTriggerPersonas,
  listWorkflowDefinitions,
  listOnboardingSessions,
  getOnboardingSession,
  removeConfiguredAssetWorkflow,
  sendOnboardingMessage,
  streamOnboardingSession,
  createBusinessRule,
  createEventTrigger,
  listSandboxWorkflowDefinitions,
  createSandboxWorkflow,
  listOperationGroups,
  createOperationGroup,
  listOperationGroupMembers,
  listOperationGroupUserNames,
  addOperationGroupMember,
  removeOperationGroupMember,
  previewEventTrigger,
  listMyPendingWorkflowApprovals,
  decideWorkflowApproval,
  getWorkflowApprovalInstance,
  reassignWorkflowApproval,
  createOnboardingSession,
} from './configuredAssetsService';

vi.mock('./auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers: Record<string, string>) => ({
    ...headers,
    Authorization: 'Bearer test',
  })),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('configured asset API', () => {
  it('sends the requested title when creating an onboarding session', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({ sessionId: 'session-1', status: 'IN_PROGRESS' }),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    await createOnboardingSession({
      title: 'PurchaseOrder schema setup',
      entrySkill: 'fhir4java-model-resource-entity',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/sessions/service-onboarding'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          title: 'PurchaseOrder schema setup',
          entrySkill: 'fhir4java-model-resource-entity',
        }),
      }),
    );
  });
  it('sends the selected schema in the sandbox data-source update', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await saveDataSource('PurchaseOrder', 'draft-1', {
      appliesTo: 'TENANT',
      kind: 'INTERNAL',
      schema: { name: 'operationdata', type: 'shared' },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/api/admin/data-assets/PurchaseOrder/data-source',
      ),
      expect.objectContaining({
        method: 'PUT',
        headers: expect.objectContaining({ 'X-Sandbox-ID': 'draft-1' }),
        body: JSON.stringify({
          appliesTo: 'TENANT',
          kind: 'INTERNAL',
          schema: { name: 'operationdata', type: 'shared' },
        }),
      }),
    );
  });
  it('looks up member usernames across all user-directory pages', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ id: 'one', username: 'po-tech-lead' }],
            last: false,
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ id: 'two', username: 'po-tech-reviewer' }],
            last: true,
          }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    expect(await listOperationGroupUserNames()).toEqual({
      one: 'po-tech-lead',
      two: 'po-tech-reviewer',
    });
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/api/admin/users?page=0&size=100',
    );
    expect(String(fetchMock.mock.calls[1][0])).toContain(
      '/api/admin/users?page=1&size=100',
    );
  });
  it('scopes all sandbox approval requests without scoping identity lookups or live requests', async () => {
    const fetchMock = vi.fn(
      async (url: RequestInfo | URL, _init?: RequestInit) => {
        const path = String(url);
        if (path.includes('/me/capabilities'))
          return new Response(JSON.stringify({ userId: 'user-1' }));
        if (path.includes('/me/operation-groups'))
          return new Response(
            JSON.stringify([{ groupCode: 'review', active: true }]),
          );
        if (path.includes('WorkflowInstance?'))
          return new Response(
            JSON.stringify({ resourceType: 'Bundle', entry: [] }),
          );
        return new Response(
          JSON.stringify({ resourceType: 'WorkflowInstance', id: 'one' }),
        );
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    await listMyPendingWorkflowApprovals('set-1');
    await getWorkflowApprovalInstance('one', 'set-1');
    await decideWorkflowApproval('one', 'approve', undefined, 'set-1');
    await decideWorkflowApproval('one', 'reject', 'reason', 'set-1');
    await reassignWorkflowApproval('one', 'user-2', undefined, 'set-1');
    await getWorkflowApprovalInstance('one');
    const calls = fetchMock.mock.calls;
    for (const [, init] of calls.slice(0, 2))
      expect(init?.headers).not.toHaveProperty('X-Sandbox-ID');
    for (const [, init] of calls.slice(2, -1))
      expect(init?.headers).toMatchObject({
        'X-Sandbox-ID': 'set-1',
        'X-Sandbox-Via': 'PORTAL',
      });
    expect(calls[calls.length - 1]?.[1]?.headers).not.toHaveProperty(
      'X-Sandbox-ID',
    );
  });
  it('adapts saved resourceType to preview targetType without writing', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            targetType: 'Observation',
            operation: 'create',
            body: { resourceType: 'Observation' },
          }),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await previewEventTrigger(
      {
        triggerId: 'draft-trigger',
        topicRef: 'topic',
        resourceType: 'Encounter',
        scopeExtractor: '',
        suppressionWindow: 'PT0S',
        consolidate: 'last',
        enabled: true,
        actionType: 'fhir-write',
        actionConfig: {
          resourceType: 'Observation',
          operation: 'create',
          mapping: [],
        },
      },
      { resourceType: 'Encounter', status: 'finished' },
    );
    expect(result.targetType).toBe('Observation');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/admin/event-triggers/$preview'),
      expect.objectContaining({ method: 'POST' }),
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.trigger.actionConfig).toMatchObject({
      resourceType: 'Observation',
      targetType: 'Observation',
    });
    expect(body.resource).toMatchObject({
      resourceType: 'Encounter',
      status: 'finished',
    });
  });

  it('queries pending approvals only for the authenticated user and operation groups', async () => {
    const responses = [
      { userId: 'approver-1' },
      [{ groupCode: 'finance-approver', displayName: 'Finance', active: true }],
      {
        resourceType: 'Bundle',
        entry: [{ resource: { resourceType: 'WorkflowInstance', id: 'wi-1' } }],
      },
      {
        resourceType: 'Bundle',
        entry: [
          { resource: { resourceType: 'WorkflowInstance', id: 'wi-1' } },
          { resource: { resourceType: 'WorkflowInstance', id: 'wi-2' } },
        ],
      },
    ];
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify(responses.shift())),
    );
    vi.stubGlobal('fetch', fetchMock);
    const pending = await listMyPendingWorkflowApprovals();
    expect(pending.map((item) => item.id)).toEqual(['wi-1', 'wi-2']);
    expect(String(fetchMock.mock.calls[2][0])).toContain(
      'assigned-to=approver-1',
    );
    expect(String(fetchMock.mock.calls[2][0])).toContain(
      'pending-approval=true',
    );
    expect(String(fetchMock.mock.calls[3][0])).toContain(
      'assigned-group=finance-approver',
    );
  });

  it('posts approval comments without a client-supplied identity', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({ resourceType: 'WorkflowInstance', id: 'wi-1' }),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    await decideWorkflowApproval('wi-1', 'approve', 'Looks good');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/fhir/r5/WorkflowInstance/wi-1/$approve'),
      expect.objectContaining({ method: 'POST' }),
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.parameter).toEqual([
      { name: 'comment', valueString: 'Looks good' },
    ]);
    expect(JSON.stringify(body)).not.toContain('performerUserId');
  });

  it('reads one WorkflowInstance for the approval fallback', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            resourceType: 'WorkflowInstance',
            id: 'known-1',
            pendingApproval: { stageId: 'review' },
          }),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const instance = await getWorkflowApprovalInstance('known-1');
    expect(instance.pendingApproval?.stageId).toBe('review');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/fhir/r5/WorkflowInstance/known-1'),
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('reassigns without a client-supplied actor identity', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({ resourceType: 'WorkflowInstance', id: 'wi-1' }),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    await reassignWorkflowApproval('wi-1', 'user-2', 'Delegating');
    const options = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(String(options.body));
    expect(String(fetchMock.mock.calls[0][0])).toContain('/$reassign');
    expect(body.parameter).toEqual([
      { name: 'newAssignee', valueString: 'user-2' },
      { name: 'comment', valueString: 'Delegating' },
    ]);
    expect(JSON.stringify(body)).not.toContain('reassignedBy');
  });
  it('uses the dedicated operation-group and membership endpoints', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('[]'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await listOperationGroups();
    await createOperationGroup({
      groupCode: 'finance-approver',
      displayName: 'Finance Approvers',
    });
    await listOperationGroupMembers('finance-approver');
    await addOperationGroupMember(
      'finance-approver',
      'user-1',
      '2026-12-01T00:00:00.000Z',
    );
    await removeOperationGroupMember('finance-approver', 'user-1');
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      expect.stringContaining('/api/admin/operation-groups?activeOnly=true'),
      expect.stringContaining('/api/admin/operation-groups'),
      expect.stringContaining(
        '/api/admin/operation-groups/finance-approver/members',
      ),
      expect.stringContaining(
        '/api/admin/operation-groups/finance-approver/members',
      ),
      expect.stringContaining(
        '/api/admin/operation-groups/finance-approver/members/user-1',
      ),
    ]);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        groupCode: 'finance-approver',
        displayName: 'Finance Approvers',
      }),
    });
    expect(fetchMock.mock.calls[3][1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        userId: 'user-1',
        effectiveEnd: '2026-12-01T00:00:00.000Z',
      }),
    });
    expect(fetchMock.mock.calls[4][1]).toMatchObject({ method: 'DELETE' });
  });
  it('loads trigger personas from the authenticated tenant catalog', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify([
            { id: 'care-coordinator', name: 'Care Coordinator' },
          ]),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    expect(await listTriggerPersonas()).toEqual([
      { id: 'care-coordinator', name: 'Care Coordinator' },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/admin/personas'),
      expect.objectContaining({
        credentials: 'include',
        headers: expect.objectContaining({
          'X-Tenant-ID': expect.any(String),
          Authorization: 'Bearer test',
        }),
      }),
    );
  });
  it('uses the sandbox for workflow reads and creation', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await listSandboxWorkflowDefinitions('draft-1');
    await createSandboxWorkflow(
      {
        resourceType: 'WorkflowDefinition',
        name: 'purchase-order',
        status: 'active',
        stage: [],
      },
      'draft-1',
    );
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      'X-Sandbox-ID': 'draft-1',
    });
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      headers: { 'X-Sandbox-ID': 'draft-1' },
    });
  });
  it('sends sandbox headers for rule and trigger writes', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await createBusinessRule(
      {
        ruleId: 'check-order',
        targetResourceType: 'PurchaseOrderReceipt',
        triggerOperation: 'create',
        phase: 'before',
        mode: 'sync',
        priority: 50,
        enabled: true,
        pluginId: 'spel-guard',
        properties: {},
        description: '',
      },
      'draft-1',
    );
    await createEventTrigger(
      {
        triggerId: 'receipt-event',
        topicRef: 'receipt',
        resourceType: 'PurchaseOrderReceipt',
        scopeExtractor: '',
        suppressionWindow: '0s',
        consolidate: 'last',
        actionType: 'rest-hook',
        actionConfig: {},
        enabled: true,
      },
      'draft-1',
    );
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      'X-Sandbox-ID': 'draft-1',
    });
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({
      'X-Sandbox-ID': 'draft-1',
    });
  });
  it('uses authenticated admin endpoints and encodes resource names', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL) => new Response(JSON.stringify([])),
    );
    vi.stubGlobal('fetch', fetchMock);
    await listConfiguredAssets();
    await getConfiguredAsset('Custom/Type');
    await getAssetBusinessRules('Encounter');
    await getConfiguredAssetWorkflow('Encounter');
    await listWorkflowDefinitions();
    await findWorkflowDefinition('patient visit');
    expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual([
      expect.stringContaining('/api/admin/data-assets'),
      expect.stringContaining('/api/admin/data-assets/Custom%2FType'),
      expect.stringContaining('/api/admin/data-assets/Encounter/rules'),
      expect.stringContaining('/api/admin/data-assets/Encounter/workflow'),
      expect.stringContaining('/fhir/r5/WorkflowDefinition?_count=50'),
      expect.stringContaining(
        '/fhir/r5/WorkflowDefinition?identifier=patient+visit',
      ),
    ]);
    expect(getAuthenticatedHeaders).toHaveBeenCalledWith(
      expect.objectContaining({ 'X-Tenant-ID': expect.any(String) }),
    );
  });
  it('assigns and removes workflows using the workflow assignment API', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    await assignConfiguredAssetWorkflow('AdverseEvent', 'adverse-event-review');
    await removeConfiguredAssetWorkflow('AdverseEvent');

    expect(
      fetchMock.mock.calls.map(([url, init]) => [String(url), init?.method]),
    ).toEqual([
      [
        expect.stringContaining('/api/admin/data-assets/AdverseEvent/workflow'),
        'PUT',
      ],
      [
        expect.stringContaining('/api/admin/data-assets/AdverseEvent/workflow'),
        'DELETE',
      ],
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      workflowDefinitionIdentifier: 'adverse-event-review',
    });
  });
  it('sends onboarding messages as a per-turn SSE request with the message field', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          'event: token\ndata: Welcome to onboarding\n\nevent: done\ndata:\n\n',
          {
            headers: { 'Content-Type': 'text/event-stream' },
          },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const events: Array<{ type: string; data: string }> = [];

    await sendOnboardingMessage(
      'session-1',
      'Describe a lab result',
      (event) => {
        events.push(event);
      },
    );

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/api/sessions/service-onboarding/session-1/messages',
      ),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer test' }),
        body: JSON.stringify({ message: 'Describe a lab result' }),
      }),
    );
    expect(getAuthenticatedHeaders).toHaveBeenCalledWith(
      expect.objectContaining({ Accept: 'text/event-stream' }),
    );
    expect(events).toEqual([
      { type: 'token', data: 'Welcome to onboarding' },
      { type: 'done', data: '' },
    ]);
  });
  it('preserves numeric JSON examples in onboarding messages', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('event: done\ndata:\n\n'),
    );
    vi.stubGlobal('fetch', fetchMock);
    const message = 'Use {"quantityOrdered":{"value":100,"unit":"tablet"}}';

    await sendOnboardingMessage('session-1', message, () => {});

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      message,
    });
  });
  it('normalizes snake_case onboarding session responses', async () => {
    const session = {
      session_id: 'session-1',
      title: 'Clinical Order Onboarding',
      entity_name: 'LabResult',
      current_phase: 2,
      phase_status: { '1': 'complete', '2': 'in-progress' },
      updated_at: '2026-10-22T01:30:00Z',
      spec_markdown: '# LabResult',
      last_tool_success: 'update_resource',
      last_tool_error: 'Validation failed',
      status: 'IN_PROGRESS',
      conversation: [{ role: 'assistant', content: 'Welcome' }],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify([session]))),
    );
    const [listed] = await listOnboardingSessions();
    expect(listed).toMatchObject({
      sessionId: 'session-1',
      title: 'Clinical Order Onboarding',
      entityName: 'LabResult',
      currentPhase: 2,
      updatedAt: '2026-10-22T01:30:00Z',
      specMarkdown: '# LabResult',
      lastToolSuccess: 'update_resource',
      lastToolError: 'Validation failed',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(session))),
    );
    await expect(getOnboardingSession('session-1')).resolves.toMatchObject({
      sessionId: 'session-1',
      entityName: 'LabResult',
      currentPhase: 2,
      lastToolSuccess: 'update_resource',
      lastToolError: 'Validation failed',
    });
  });
  it('preserves camelCase tool progress in onboarding session responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              sessionId: 'session-1',
              status: 'IN_PROGRESS',
              lastToolSuccess: 'update_resource',
              lastToolError: 'Validation failed',
            }),
          ),
      ),
    );
    await expect(getOnboardingSession('session-1')).resolves.toMatchObject({
      lastToolSuccess: 'update_resource',
      lastToolError: 'Validation failed',
    });
  });
  it.each(['completed', 'timed_out', 'max_turns'])(
    'passes the %s done outcome through the SSE parser',
    async (outcome) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(`event: done\ndata: ${outcome}\n\n`)),
      );
      const events: Array<{ type: string; data: string }> = [];
      await sendOnboardingMessage('session-1', 'Continue', (event) =>
        events.push(event),
      );
      expect(events).toEqual([{ type: 'done', data: outcome }]);
    },
  );
  it('infers missing onboarding entity names from the spec or assistant reply', async () => {
    const sessions = [
      {
        session_id: 'session-spec',
        status: 'IN_PROGRESS',
        spec_markdown: '# BusinessApplication\n\nFields: name, status',
      },
      {
        session_id: 'session-conversation',
        status: 'IN_PROGRESS',
        current_phase: 1,
        conversation: [
          {
            role: 'assistant',
            content:
              'This sounds like a **ClaimRequest** entity representing a claim.',
          },
        ],
      },
      {
        session_id: 'session-user-named',
        status: 'IN_PROGRESS',
        conversation: [
          {
            role: 'user',
            content:
              'I want to draft a custom R5 resource named PurchaseOrder for medication stock.',
          },
        ],
      },
      {
        session_id: 'session-no-name',
        status: 'IN_PROGRESS',
        conversation: [
          { role: 'assistant', content: 'Here is my modeling and API design.' },
        ],
      },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(sessions))),
    );

    await expect(listOnboardingSessions()).resolves.toMatchObject([
      { sessionId: 'session-spec', entityName: 'BusinessApplication' },
      { sessionId: 'session-conversation', entityName: 'ClaimRequest' },
      { sessionId: 'session-user-named', entityName: 'PurchaseOrder' },
      { sessionId: 'session-no-name', entityName: undefined },
    ]);
  });
  it('uses a separate keepalive GET stream and receives connected events', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          'event: connected\ndata: ready\n\nevent: ping\ndata:\n\n',
          {
            headers: { 'Content-Type': 'text/event-stream' },
          },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const events: Array<{ type: string; data: string }> = [];
    await streamOnboardingSession(
      'session-1',
      (event) => events.push(event),
      new AbortController().signal,
    );
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/api/sessions/service-onboarding/session-1/stream',
    );
    expect(events).toEqual([
      { type: 'connected', data: 'ready' },
      { type: 'ping', data: '' },
    ]);
  });
  it('surfaces permission and missing-resource errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 403 })),
    );
    await expect(listConfiguredAssets()).rejects.toThrow('permission');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 })),
    );
    await expect(getConfiguredAsset('Missing')).rejects.toThrow(
      'no longer configured',
    );
    await expect(getConfiguredAssetWorkflow('Encounter')).rejects.toThrow(
      'No workflow definition was found',
    );
  });
});
